import assert from "node:assert/strict";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { DatabaseSync } from "node:sqlite";
import test from "node:test";
import {
  calcCacheHitRate,
  calcOutputSpeed,
  estimateCostUsd,
  parseCustomPricing
} from "../runtime/pricing.mjs";
import {
  parseErrorDetails,
  parseGenMetadata,
  parseStepMetadata
} from "../runtime/protobuf.mjs";
import {
  AgySessionScanner,
  buildQueryResponse,
  buildStatusBarReading,
  resolveOrcaAgySessionsDir,
  rowsToCsv
} from "../runtime/scanner.mjs";
import {
  MESSAGES,
  getCsvHeaders,
  getSourceLabel,
  normalizeLanguageSetting,
  resolveLocale,
  t
} from "../runtime/i18n.js";

const CJK_RE = /[\u3400-\u9fff\uf900-\ufaff]/;

// Minimal protobuf encoder helpers for deterministic synthetic tests
function encodeVarint(value) {
  let v = BigInt(value);
  const out = [];
  do {
    let b = Number(v & 0x7fn);
    v >>= 7n;
    if (v > 0n) b |= 0x80;
    out.push(b);
  } while (v > 0n);
  return Buffer.from(out);
}

function pbVarint(field, val) {
  return Buffer.concat([encodeVarint((field << 3) | 0), encodeVarint(val)]);
}

function pbBytes(field, buf) {
  const b = Buffer.isBuffer(buf) ? buf : Buffer.from(buf, "utf8");
  return Buffer.concat([encodeVarint((field << 3) | 2), encodeVarint(b.length), b]);
}

function pbDuration(sec, nanos) {
  return Buffer.concat([
    sec ? pbVarint(1, sec) : Buffer.alloc(0),
    nanos ? pbVarint(2, nanos) : Buffer.alloc(0)
  ]);
}

function pbKv(k, v) {
  return Buffer.concat([pbBytes(1, k), pbBytes(2, v)]);
}

test("resolveOrcaAgySessionsDir resolves macOS, Windows, and Linux paths", () => {
  const mac = resolveOrcaAgySessionsDir("darwin", {}, "/Users/alice");
  assert.equal(mac, path.join("/Users/alice", "Library", "Application Support", "orca", "agy-sessions"));

  const win = resolveOrcaAgySessionsDir("win32", { APPDATA: "C:\\Users\\Admin\\AppData\\Roaming" }, "C:\\Users\\Admin");
  assert.equal(win, path.join("C:\\Users\\Admin\\AppData\\Roaming", "orca", "agy-sessions"));

  const linux = resolveOrcaAgySessionsDir("linux", { XDG_CONFIG_HOME: "/home/bob/.cfg" }, "/home/bob");
  assert.equal(linux, path.join("/home/bob/.cfg", "orca", "agy-sessions"));
});

test("protobuf parser decodes gen_metadata, step timestamps, and error_details", () => {
  const usageMsg = Buffer.concat([
    pbVarint(1, 1532),
    pbVarint(2, 2500),   // uncached input
    pbVarint(3, 600),    // output
    pbVarint(5, 7500),   // cache read
    pbVarint(6, 24),     // Google provider
    pbBytes(7, "resp-123"),
    pbVarint(9, 400),    // thinking
    pbVarint(10, 200)    // text
  ]);
  const inner = Buffer.concat([
    pbVarint(3, 1532),
    pbBytes(4, usageMsg),
    pbBytes(11, pbDuration(3, 500_000_000)), // 3.5s TTFT
    pbBytes(12, pbDuration(4, 0)),           // 4.0s stream
    pbBytes(19, "gemini-4-neon"),
    pbBytes(20, pbKv("request_id", "req-001")),
    pbBytes(21, "Gemini 4 Neon (High)")
  ]);
  const genBlob = Buffer.concat([
    pbBytes(2, Buffer.concat([encodeVarint(1), encodeVarint(2)])),
    pbBytes(1, inner)
  ]);

  const parsed = parseGenMetadata(genBlob);
  assert.deepEqual(parsed.stepIndices, [1, 2]);
  assert.equal(parsed.requestedModel, "Gemini 4 Neon (High)");
  assert.equal(parsed.actualModel, "gemini-4-neon");
  assert.equal(parsed.ttftMs, 3500);
  assert.equal(parsed.streamMs, 4000);
  assert.equal(parsed.usage.inputTokens, 2500);
  assert.equal(parsed.usage.cacheReadTokens, 7500);
  assert.equal(parsed.usage.outputTokens, 600);
  assert.equal(parsed.usage.thinkingTokens, 400);
  assert.equal(parsed.attrs.request_id, "req-001");

  const stepBlob = Buffer.concat([
    pbBytes(1, pbDuration(1796872000, 123_000_000)),
    pbBytes(6, pbDuration(1796872003, 623_000_000)),
    pbBytes(7, pbDuration(1796872007, 623_000_000))
  ]);
  const stepMeta = parseStepMetadata(stepBlob);
  assert.equal(stepMeta.createdAtMs, 1796872000123);
  assert.equal(stepMeta.firstTokenAtMs, 1796872003623);
  assert.equal(stepMeta.completedAtMs, 1796872007623);

  const errBlob = pbBytes(2, "stream reading error: tls: bad record MAC");
  assert.equal(parseErrorDetails(errBlob), "stream reading error: tls: bad record MAC");
});

test("pricing, cache hit rate, and output speed calculations", () => {
  const custom = parseCustomPricing('{"gemini-4-neon": {"input": 2.0, "output": 10.0, "cacheRead": 0.5}}');
  const row = {
    requestedModel: "Gemini 4 Neon (High)",
    actualModel: "gemini-4-neon",
    input: 100_000,
    cacheRead: 900_000,
    cacheWrite: 0,
    output: 10_000,
    ttftMs: 2000,
    streamMs: 5000,
    durationMs: 7000,
    status: "succeeded"
  };

  assert.equal(calcCacheHitRate(row), 90);
  const { cost, priced } = estimateCostUsd(row, custom);
  assert.equal(priced, true);
  // 0.1*2.0 + 0.9*0.5 + 0.01*10.0 = 0.2 + 0.45 + 0.1 = 0.75
  assert.ok(Math.abs(cost - 0.75) < 1e-9);

  const spd = calcOutputSpeed(row);
  assert.equal(spd.speed, 2000);
  assert.equal(spd.estimatedFloor, false);

  // Guard against tiny single-chunk burst spike
  const spikeRow = { ...row, output: 200, ttftMs: 18000, streamMs: 50, durationMs: 18050 };
  const spikeSpd = calcOutputSpeed(spikeRow);
  assert.equal(spikeSpd.estimatedFloor, true);
  assert.ok(spikeSpd.speed < 20);
});

test("AgySessionScanner scans Orca agy-sessions slots, deduplicates, and exports CSV", () => {
  const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "agy-plugin-test-"));
  try {
    const geminiDir = path.join(tmp, ".gemini");
    const orcaSlotDir = path.join(tmp, "orca-sessions", "deadbeef1234");
    const orcaSlotConv = path.join(orcaSlotDir, "conversations");
    const orcaSlotLog = path.join(orcaSlotDir, "log");
    const cliDir = path.join(geminiDir, "antigravity-cli");
    const cliConv = path.join(cliDir, "conversations");
    fs.mkdirSync(orcaSlotConv, { recursive: true });
    fs.mkdirSync(orcaSlotLog, { recursive: true });
    fs.mkdirSync(cliConv, { recursive: true });

    // Gemini CLI's google_accounts.json has a DIFFERENT email and MUST NOT be used for Antigravity
    fs.writeFileSync(path.join(geminiDir, "google_accounts.json"), JSON.stringify({ active: "wrong-gemini-cli@example.com" }));
    // Actual Antigravity slot account in acp-server log + CLI log
    fs.writeFileSync(
      path.join(orcaSlotLog, "acp-server-20261210_160000-1234.log"),
      "I1210 16:00:00.100 1 server_oauth.go:251] applyAuthResult: email=slot-user@example.com, authMethod=consumer, quotaProject=\n"
    );
    fs.writeFileSync(
      path.join(cliDir, "cli.log"),
      "I1210 16:01:00.100 1 server_oauth.go:251] applyAuthResult: email=cli-user@example.com, authMethod=consumer, quotaProject=\n"
    );

    const nowSec = Math.floor(Date.now() / 1000) - 60;
    const makeDb = (filePath, reqId, status, errText = "") => {
      const db = new DatabaseSync(filePath);
      db.exec(`
        CREATE TABLE trajectory_meta (trajectory_id text, cascade_id text, trajectory_type integer, source integer);
        CREATE TABLE steps (idx integer, step_type integer, status integer, metadata blob, error_details blob);
        CREATE TABLE gen_metadata (idx integer, data blob, size integer);
      `);
      db.prepare("INSERT INTO trajectory_meta VALUES (?, ?, 4, 17)").run("traj-1", "cascade-1");
      const stepMeta = pbBytes(1, pbDuration(nowSec, 0));
      const errBuf = errText ? pbBytes(2, errText) : null;
      db.prepare("INSERT INTO steps VALUES (1, 15, ?, ?, ?)").run(status, stepMeta, errBuf);

      const usageMsg = Buffer.concat([
        pbVarint(1, 1532),
        pbVarint(2, 2000),
        pbVarint(3, 500),
        pbVarint(5, 8000),
        pbVarint(6, 24),
        pbBytes(7, "resp-" + reqId)
      ]);
      const inner = Buffer.concat([
        pbVarint(3, 1532),
        pbBytes(4, usageMsg),
        pbBytes(11, pbDuration(2, 0)),
        pbBytes(12, pbDuration(5, 0)),
        pbBytes(19, "gemini-4-neon"),
        pbBytes(20, pbKv("request_id", reqId)),
        pbBytes(21, "Gemini 4 Neon (High)")
      ]);
      const genBlob = Buffer.concat([pbBytes(2, encodeVarint(1)), pbBytes(1, inner)]);
      db.prepare("INSERT INTO gen_metadata VALUES (0, ?, 0)").run(genBlob);
      db.close();
    };

    // Orca slot DB (succeeded) + duplicate in CLI + unique failed request in CLI
    makeDb(path.join(orcaSlotConv, "cascade-1.db"), "req-dup", 3);
    makeDb(path.join(cliConv, "cascade-1-copy.db"), "req-dup", 3);
    makeDb(path.join(cliConv, "cascade-2.db"), "req-fail", 7, "tls handshake timeout");

    const scanner = new AgySessionScanner();
    const res = scanner.query(
      {
        scanOrcaSessions: false,
        scanDefaultCli: true,
        scanDesktopApp: false,
        extraScanDirs: path.join(tmp, "orca-sessions"),
        env: { GEMINI_DIR: geminiDir },
        home: tmp
      },
      { period: "today", force: true }
    );

    assert.equal(res.summary.calls, 2); // Deduplicated!
    assert.equal(res.summary.succeeded, 1);
    assert.equal(res.summary.failed, 1);
    assert.equal(res.summary.avgCacheHitRate, 80);
    assert.notEqual(res.diagnostics.accountEmail, "wrong-gemini-cli@example.com");

    const failRow = res.rows.find((r) => r.status === "failed");
    assert.equal(failRow.error, "tls handshake timeout");
    assert.equal(failRow.providerAccount, "Antigravity · cli-user@example.com");

    const okRow = res.rows.find((r) => r.status === "succeeded");
    assert.ok(okRow.providerAccount.includes("Antigravity · "));
    assert.ok(!okRow.providerAccount.includes("wrong-gemini-cli@example.com"));

    const barEn = buildStatusBarReading(res, { statusShowCost: true });
    assert.match(barEn.text, /AGY/);
    assert.match(barEn.text, /Cache 80%/);
    assert.match(barEn.tooltip, /Model:/);
    assert.match(barEn.tooltip, /Cache hit: 80%/);
    assert.ok(!CJK_RE.test(barEn.text), `Unexpected Chinese chars in EN status bar: ${barEn.text}`);
    assert.ok(!CJK_RE.test(barEn.tooltip), `Unexpected Chinese chars in EN tooltip: ${barEn.tooltip}`);

    const barZh = buildStatusBarReading(res, { statusShowCost: true, language: "zh-CN" });
    assert.match(barZh.text, /AGY/);
    assert.match(barZh.text, /缓存 80%/);
    assert.match(barZh.tooltip, /缓存命中率: 80%/);

    // Source labels in facets respect locale
    const resZh = scanner.query(
      {
        scanOrcaSessions: false,
        scanDefaultCli: true,
        scanDesktopApp: false,
        extraScanDirs: path.join(tmp, "orca-sessions"),
        env: { GEMINI_DIR: geminiDir },
        home: tmp
      },
      { period: "today", locale: "zh-CN" }
    );
    assert.ok(res.facets.sources.length >= 1);
    assert.equal(res.facets.sources[0].label, "Antigravity CLI");
    assert.equal(resZh.facets.sources[0].label, "Antigravity CLI");

    const csvEn = rowsToCsv(res.rows);
    assert.ok(csvEn.includes("Time,Agent,Slot,Requested Model,Provider · Account,Actual Model"));
    assert.ok(csvEn.includes("tls handshake timeout"));
    assert.ok(!CJK_RE.test(csvEn.split("\r\n")[0]), "EN CSV header must not contain Chinese characters");

    const csvZh = rowsToCsv(res.rows, "zh-CN");
    assert.ok(csvZh.includes("时间,AGENT,槽位,请求模型,供应商·账号,实际模型"));
    assert.ok(csvZh.includes("tls handshake timeout"));
  } finally {
    fs.rmSync(tmp, { recursive: true, force: true });
  }
});

test("i18n locale resolution handles en, zh-CN, auto, and unknown fallbacks", () => {
  assert.equal(resolveLocale("en"), "en");
  assert.equal(resolveLocale("en-US"), "en");
  assert.equal(resolveLocale("zh-CN"), "zh-CN");
  assert.equal(resolveLocale("zh"), "zh-CN");
  assert.equal(resolveLocale("zh-Hans-CN"), "zh-CN");

  // Auto resolves from system/browser locale with en fallback
  assert.equal(resolveLocale("auto", "zh-CN"), "zh-CN");
  assert.equal(resolveLocale("auto", "zh_CN.UTF-8"), "zh-CN");
  assert.equal(resolveLocale("auto", "zh-SG"), "zh-CN");
  assert.equal(resolveLocale("auto", "en-GB"), "en");
  assert.equal(resolveLocale("auto", "fr-FR"), "en");
  assert.equal(resolveLocale("auto", "C.UTF-8"), "en");

  // Unknown or empty values fall back to en
  assert.equal(resolveLocale("fr"), "en");
  assert.equal(resolveLocale("ja-JP"), "en");
  assert.equal(resolveLocale(""), "en");
  assert.equal(resolveLocale(undefined), "en");
  assert.equal(resolveLocale(null), "en");

  assert.equal(normalizeLanguageSetting("en"), "en");
  assert.equal(normalizeLanguageSetting("zh-CN"), "zh-CN");
  assert.equal(normalizeLanguageSetting("auto"), "auto");
  assert.equal(normalizeLanguageSetting("unknown"), "en");
});

test("i18n en and zh-CN catalogs have key parity, placeholder parity, and clean English text", () => {
  const enKeys = Object.keys(MESSAGES.en).sort();
  const zhKeys = Object.keys(MESSAGES["zh-CN"]).sort();
  assert.deepEqual(enKeys, zhKeys, "en and zh-CN translation keys must match 1:1");

  const extractPlaceholders = (str) =>
    [...str.matchAll(/\{([a-zA-Z0-9_]+)\}/g)].map((m) => m[1]).sort();

  for (const key of enKeys) {
    const enVal = MESSAGES.en[key];
    const zhVal = MESSAGES["zh-CN"][key];
    assert.equal(typeof enVal, "string");
    assert.equal(typeof zhVal, "string");
    assert.ok(enVal.length > 0, `Empty en translation for ${key}`);
    assert.ok(zhVal.length > 0, `Empty zh-CN translation for ${key}`);
    assert.ok(!CJK_RE.test(enVal), `English translation for "${key}" contains Chinese characters: ${enVal}`);
    assert.deepEqual(
      extractPlaceholders(enVal),
      extractPlaceholders(zhVal),
      `Placeholder mismatch for key "${key}"`
    );
  }

  // Verify panel.html data-i18n attributes all reference valid keys
  const htmlPath = path.resolve(import.meta.dirname, "../runtime/panel.html");
  const html = fs.readFileSync(htmlPath, "utf8");
  const htmlKeys = [...html.matchAll(/data-i18n(?:-[a-z]+)*="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(htmlKeys.length > 20);
  for (const key of htmlKeys) {
    assert.ok(Object.prototype.hasOwnProperty.call(MESSAGES.en, key), `Missing i18n key referenced in panel.html: ${key}`);
  }
  assert.ok(!CJK_RE.test(html), "panel.html should not contain hardcoded Chinese characters");

  // Verify orca-plugin.json has no leftover Chinese characters and declares language setting
  const manifestPath = path.resolve(import.meta.dirname, "../orca-plugin.json");
  const manifestRaw = fs.readFileSync(manifestPath, "utf8");
  assert.ok(!CJK_RE.test(manifestRaw), "orca-plugin.json should not contain Chinese characters");
  const manifest = JSON.parse(manifestRaw);
  const langSetting = manifest.contributes.settings.find((s) => s.key === "language");
  assert.ok(langSetting, "orca-plugin.json must define language setting");
  assert.equal(langSetting.type, "string");
  assert.deepEqual(langSetting.enum, ["en", "zh-CN", "auto"]);
  assert.equal(langSetting.default, "en");
});

test("localized status bar empty state, source labels, and CSV headers work in en and zh-CN", () => {
  const emptyData = { rows: [], summary: { calls: 0, totalTokens: 0 }, diagnostics: { orcaSlotCount: 3 } };

  const emptyEn = buildStatusBarReading(emptyData, { language: "en" });
  assert.equal(emptyEn.text, "AGY · No requests today");
  assert.match(emptyEn.tooltip, /Monitoring 3 Orca slots/);
  assert.ok(!CJK_RE.test(emptyEn.text));
  assert.ok(!CJK_RE.test(emptyEn.tooltip));

  const emptySingleEn = buildStatusBarReading(
    { rows: [], summary: { calls: 0, totalTokens: 0 }, diagnostics: { orcaSlotCount: 1 } },
    { language: "en" }
  );
  assert.match(emptySingleEn.tooltip, /Monitoring 1 Orca slot\b/);

  const emptyZh = buildStatusBarReading(emptyData, { language: "zh-CN" });
  assert.equal(emptyZh.text, "AGY · 今日暂无请求");
  assert.match(emptyZh.tooltip, /已监控 3 个 Orca 槽位/);

  // Source labels via getSourceLabel & buildQueryResponse facets
  assert.equal(getSourceLabel("orca", "en"), "Orca Sessions (agy-sessions)");
  assert.equal(getSourceLabel("custom", "en"), "Custom Directory");
  assert.equal(getSourceLabel("orca", "zh-CN"), "Orca 隔离槽 (agy-sessions)");
  assert.equal(getSourceLabel("custom", "zh-CN"), "自定义目录");

  const nowMs = Date.now();
  const syntheticScan = {
    updatedAt: nowMs,
    scanDurationMs: 1,
    diagnostics: { orcaSlotCount: 1 },
    rows: ["orca", "cli", "desktop", "custom"].map((sourceKind, idx) => ({
      id: `req-${idx}`,
      timeMs: nowMs - idx * 1000,
      agent: sourceKind,
      sourceKind,
      slotId: sourceKind === "orca" ? "abcdef123456" : "",
      requestedModel: "Gemini 4 Neon (High)",
      actualModel: "gemini-4-neon",
      providerAccount: "Antigravity",
      sessionTitle: "",
      input: 100,
      cacheRead: 400,
      cacheWrite: 0,
      totalInput: 500,
      output: 50,
      thinking: 0,
      totalTokens: 550,
      cost: 0.001,
      priced: true,
      cacheHitRate: 80,
      ttftMs: 500,
      streamMs: 1000,
      durationMs: 1500,
      speed: 50,
      speedIsFloor: false,
      status: "succeeded",
      error: ""
    }))
  };
  const qEn = buildQueryResponse(syntheticScan, { period: "today", locale: "en", nowMs });
  const qZh = buildQueryResponse(syntheticScan, { period: "today", locale: "zh-CN", nowMs });
  assert.deepEqual(
    Object.fromEntries(qEn.facets.sources.map((s) => [s.id, s.label])),
    {
      orca: "Orca Sessions (agy-sessions)",
      cli: "Antigravity CLI",
      desktop: "Antigravity IDE",
      custom: "Custom Directory"
    }
  );
  assert.deepEqual(
    Object.fromEntries(qZh.facets.sources.map((s) => [s.id, s.label])),
    {
      orca: "Orca 隔离槽 (agy-sessions)",
      cli: "Antigravity CLI",
      desktop: "Antigravity IDE",
      custom: "自定义目录"
    }
  );
  for (const s of qEn.facets.sources) {
    assert.ok(!CJK_RE.test(s.label), `EN source label contains Chinese: ${s.label}`);
  }

  // CSV headers
  const headersEn = getCsvHeaders("en");
  const headersZh = getCsvHeaders("zh-CN");
  assert.equal(headersEn.length, 21);
  assert.equal(headersZh.length, 21);
  assert.ok(headersEn.every((h) => !CJK_RE.test(h)), "EN CSV headers must not contain Chinese characters");
  assert.equal(headersEn[0], "Time");
  assert.equal(headersZh[0], "时间");

  // Error message translations
  assert.match(t("en", "error.customPricingInvalid", { message: "bad json" }), /Invalid custom pricing JSON: bad json/);
  assert.match(t("zh-CN", "error.customPricingInvalid", { message: "bad json" }), /自定义价格 JSON 格式错误: bad json/);
});
