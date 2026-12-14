(() => {
  const I18N = window.AgyI18n || {
    DEFAULT_LOCALE: "en",
    normalizeLanguageSetting: () => "en",
    resolveLocale: () => "en",
    t: (_locale, key) => key,
    unit: (_locale, kind) => kind,
    getSourceLabel: (kind) => kind
  };

  const PALETTE = [
    "#60a5fa",
    "#34d399",
    "#f59e0b",
    "#a78bfa",
    "#f472b6",
    "#2dd4bf",
    "#fb7185",
    "#94a3b8"
  ];

  const STATUS_CLASSES = {
    succeeded: "succeeded",
    failed: "failed",
    canceled: "canceled",
    active: "active"
  };

  // All 13 configurable columns/items shared by Table & Compact views
  const COLUMN_DEFS = [
    { key: "time", align: "left", minW: 86 },
    { key: "agent", align: "left", minW: 155 },
    { key: "requestedModel", align: "left", minW: 145 },
    { key: "providerAccount", align: "left", minW: 175 },
    { key: "actualModel", align: "left", minW: 130 },
    { key: "input", align: "num", minW: 96 },
    { key: "output", align: "num", minW: 72 },
    { key: "cacheHitRate", align: "num", minW: 76 },
    { key: "cost", align: "num", minW: 70 },
    { key: "ttft", align: "num", minW: 70 },
    { key: "duration", align: "num", minW: 66 },
    { key: "speed", align: "num", minW: 74 },
    { key: "status", align: "left", minW: 68 }
  ];

  const COLUMN_BY_KEY = new Map(COLUMN_DEFS.map((c) => [c.key, c]));

  const DEFAULT_TABLE_COLUMNS = COLUMN_DEFS.map((c) => ({ key: c.key, visible: true }));

  const DEFAULT_COMPACT_COLUMNS = [
    { key: "actualModel", visible: true },
    { key: "ttft", visible: true },
    { key: "duration", visible: true },
    { key: "speed", visible: true },
    { key: "cacheHitRate", visible: true },
    { key: "status", visible: true },
    { key: "agent", visible: true },
    { key: "input", visible: true },
    { key: "output", visible: true },
    { key: "cost", visible: true },
    { key: "time", visible: true },
    { key: "requestedModel", visible: false },
    { key: "providerAccount", visible: false }
  ];

  function cloneCols(list) {
    return list.map((item) => ({ key: item.key, visible: Boolean(item.visible) }));
  }

  function normalizeColumns(saved, defaults) {
    if (!Array.isArray(saved) || !saved.length) return cloneCols(defaults);
    const seen = new Set();
    const out = [];
    for (const item of saved) {
      if (!item || typeof item.key !== "string" || !COLUMN_BY_KEY.has(item.key) || seen.has(item.key)) {
        continue;
      }
      seen.add(item.key);
      out.push({ key: item.key, visible: item.visible !== false });
    }
    for (const def of defaults) {
      if (!seen.has(def.key)) {
        seen.add(def.key);
        out.push({ key: def.key, visible: def.visible });
      }
    }
    if (!out.some((c) => c.visible) && out.length) {
      out[0].visible = true;
    }
    return out;
  }

  const state = {
    languageSetting: "en",
    locale: I18N.resolveLocale("en"),
    period: "today",
    source: "",
    model: "",
    status: "",
    search: "",
    viewMode: "table",
    metric: "tokens",
    tableColumns: cloneCols(DEFAULT_TABLE_COLUMNS),
    compactColumns: cloneCols(DEFAULT_COMPACT_COLUMNS),
    colConfigMode: "table",
    settings: null,
    data: null,
    loading: false,
    expandedIds: new Set(),
    searchTimer: null
  };

  const $ = (id) => document.getElementById(id);

  function tr(key, params) {
    return I18N.t(state.locale, key, params);
  }

  function trUnit(kind, count) {
    return I18N.unit(state.locale, kind, count);
  }

  function getStatusMeta(status) {
    const cls = STATUS_CLASSES[status] || STATUS_CLASSES.succeeded;
    return {
      cls,
      label: tr(`status.${cls}`)
    };
  }

  function getColumnLabel(key) {
    return tr(`col.${key}.label`);
  }

  function getColumnDesc(key) {
    return tr(`col.${key}.desc`);
  }

  function applyStaticTranslations() {
    document.documentElement.lang = state.locale;
    document.title = tr("panel.title");

    for (const el of document.querySelectorAll("[data-i18n]")) {
      el.textContent = tr(el.dataset.i18n);
    }
    for (const el of document.querySelectorAll("[data-i18n-title]")) {
      el.title = tr(el.dataset.i18nTitle);
    }
    for (const el of document.querySelectorAll("[data-i18n-aria-label]")) {
      el.setAttribute("aria-label", tr(el.dataset.i18nAriaLabel));
    }
    for (const el of document.querySelectorAll("[data-i18n-placeholder]")) {
      el.setAttribute("placeholder", tr(el.dataset.i18nPlaceholder));
    }

    const langSel = $("lang-select");
    if (langSel) {
      langSel.value = state.languageSetting;
    }

    if (!state.data) {
      const callsPill = $("kpi-calls-pill");
      if (callsPill) {
        callsPill.textContent = tr("kpi.callsPill", {
          count: 0,
          unit: trUnit("request", 0)
        });
      }
    }
  }

  function applyLanguage(languageSetting) {
    state.languageSetting = I18N.normalizeLanguageSetting(languageSetting);
    state.locale = I18N.resolveLocale(state.languageSetting);
    applyStaticTranslations();
    if ($("columns-dialog")?.open) {
      renderColumnsDialogList();
    }
    if (state.data) {
      renderAll();
    }
  }

  function esc(str) {
    return String(str ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function fmtTokens(n) {
    const v = Number(n) || 0;
    if (v >= 1_000_000_000) return (v / 1_000_000_000).toFixed(2) + "B";
    if (v >= 1_000_000) return (v / 1_000_000).toFixed(2) + "M";
    if (v >= 10_000) return (v / 1_000).toFixed(1) + "K";
    return v.toLocaleString("en-US");
  }

  function fmtExact(n) {
    return (Number(n) || 0).toLocaleString("en-US");
  }

  function fmtCost(v, priced = true) {
    if (!priced) return "-";
    const n = Number(v) || 0;
    if (n === 0) return "$0.00";
    if (n < 0.001) return "<$0.001";
    if (n < 0.1) return "$" + n.toFixed(4);
    if (n < 10) return "$" + n.toFixed(3);
    return "$" + n.toFixed(2);
  }

  function fmtDuration(ms) {
    const v = Number(ms) || 0;
    if (v <= 0) return "-";
    if (v < 1000) return `${Math.round(v)}ms`;
    if (v < 60_000) return `${(v / 1000).toFixed(v < 10_000 ? 2 : 1)}s`;
    const m = Math.floor(v / 60_000);
    const s = ((v % 60_000) / 1000).toFixed(0);
    return `${m}m${String(s).padStart(2, "0")}s`;
  }

  function latencyTone(ms) {
    if (!ms || ms <= 0) return "tone-muted";
    if (ms <= 10_000) return "tone-good";
    if (ms <= 30_000) return "tone-warn";
    return "tone-bad";
  }

  function cacheTone(rate) {
    if (rate === null || rate === undefined) return "tone-muted";
    if (rate >= 70) return "tone-good";
    if (rate >= 30) return "tone-warn";
    return "tone-muted";
  }

  function fmtSpeed(speed, isFloor) {
    if (speed === null || speed === undefined || speed <= 0) return "-";
    const rounded = speed >= 100 ? Math.round(speed) : Number(speed.toFixed(1));
    return `${isFloor ? "≥" : ""}${rounded} t/s`;
  }

  function fmtTimeShort(ms, period) {
    const d = new Date(ms);
    if (!Number.isFinite(d.getTime())) return "-";
    const pad = (n) => String(n).padStart(2, "0");
    const hms = `${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
    if (period === "today") return hms;
    return `${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${hms}`;
  }

  function fmtTimeFull(ms) {
    const d = new Date(ms);
    if (!Number.isFinite(d.getTime())) return "-";
    const pad = (n) => String(n).padStart(2, "0");
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())} ${pad(d.getHours())}:${pad(d.getMinutes())}:${pad(d.getSeconds())}`;
  }

  function showError(msg) {
    const el = $("error-banner");
    if (!msg) {
      el.hidden = true;
      el.textContent = "";
    } else {
      el.hidden = false;
      el.textContent = msg;
    }
  }

  function setLoading(busy) {
    state.loading = busy;
    $("btn-refresh").classList.toggle("spinning", busy);
    $("btn-refresh").disabled = busy;
  }

  async function workerRequest(name, input) {
    if (!window.orca?.plugin?.request) {
      throw new Error(tr("error.bridgeUnavailable"));
    }
    return window.orca.plugin.request(name, input);
  }

  function syncToggleButtons(containerId, attr, value) {
    const container = $(containerId);
    if (!container) return;
    for (const btn of container.querySelectorAll("button")) {
      btn.setAttribute("aria-pressed", String(btn.dataset[attr] === value));
    }
  }

  function getColumnsForMode(mode) {
    return mode === "compact" ? state.compactColumns : state.tableColumns;
  }

  function setColumnsForMode(mode, cols) {
    if (mode === "compact") state.compactColumns = cols;
    else state.tableColumns = cols;
  }

  function persistColumnPrefs() {
    void workerRequest("agy.savePref", {
      tableColumns: state.tableColumns,
      compactColumns: state.compactColumns
    }).catch(() => {});
  }

  function moveColumnItem(mode, fromKey, toKey, placeAfter) {
    const list = getColumnsForMode(mode);
    const fromIdx = list.findIndex((c) => c.key === fromKey);
    const toIdx = list.findIndex((c) => c.key === toKey);
    if (fromIdx === -1 || toIdx === -1 || fromIdx === toIdx) return false;
    const next = list.slice();
    const [moved] = next.splice(fromIdx, 1);
    let insertIdx = next.findIndex((c) => c.key === toKey);
    if (placeAfter) insertIdx += 1;
    next.splice(insertIdx, 0, moved);
    setColumnsForMode(mode, next);
    persistColumnPrefs();
    return true;
  }

  function stepColumnItem(mode, key, delta) {
    const list = getColumnsForMode(mode);
    const idx = list.findIndex((c) => c.key === key);
    const targetIdx = idx + delta;
    if (idx === -1 || targetIdx < 0 || targetIdx >= list.length) return false;
    const next = list.slice();
    const [moved] = next.splice(idx, 1);
    next.splice(targetIdx, 0, moved);
    setColumnsForMode(mode, next);
    persistColumnPrefs();
    return true;
  }

  function toggleColumnVisible(mode, key, visible) {
    const list = getColumnsForMode(mode);
    const visibleCount = list.filter((c) => c.visible).length;
    if (!visible && visibleCount <= 1) return false;
    const next = list.map((c) => (c.key === key ? { ...c, visible } : c));
    setColumnsForMode(mode, next);
    persistColumnPrefs();
    return true;
  }

  function renderTableCell(key, r, period) {
    const st = getStatusMeta(r.status);
    const hitText = r.cacheHitRate !== null ? `${r.cacheHitRate}%` : "-";
    const slotHtml = r.slotId
      ? `<span class="slot-tag" title="${esc(tr("cell.slotTooltip", { slotId: r.slotId }))}">${esc(r.slotId.slice(0, 6))}</span>`
      : "";
    const inSub = r.cacheRead > 0
      ? `<span class="sub-val">${esc(tr("cell.inputSub", { input: fmtTokens(r.input), cacheRead: fmtTokens(r.cacheRead) }))}</span>`
      : "";
    const outSub = r.thinking > 0
      ? `<span class="sub-val">${esc(tr("cell.outputSub", { thinking: fmtTokens(r.thinking) }))}</span>`
      : "";

    switch (key) {
      case "time":
        return `<td title="${esc(fmtTimeFull(r.timeMs))}">${esc(fmtTimeShort(r.timeMs, period))}</td>`;
      case "agent":
        return `<td><span class="agent-pill ${esc(r.sourceKind)}">${esc(r.agent)}</span>${slotHtml}</td>`;
      case "requestedModel":
        return `<td title="${esc(r.requestedModel)}">${esc(r.requestedModel)}</td>`;
      case "providerAccount":
        return `<td title="${esc(r.providerAccount)}">${esc(r.providerAccount)}</td>`;
      case "actualModel":
        return `<td class="mono" title="${esc(r.actualModel || "-")}">${esc(r.actualModel || "-")}</td>`;
      case "input": {
        const tip = tr("cell.inputTooltip", {
          input: fmtExact(r.input),
          cacheRead: fmtExact(r.cacheRead),
          totalInput: fmtExact(r.totalInput)
        });
        return `<td class="num" title="${esc(tip)}">${fmtTokens(r.totalInput)}${inSub}</td>`;
      }
      case "output": {
        const tip = r.thinking
          ? tr("cell.outputTooltipThinking", { output: fmtExact(r.output), thinking: fmtExact(r.thinking) })
          : tr("cell.outputTooltip", { output: fmtExact(r.output) });
        return `<td class="num" title="${esc(tip)}">${fmtTokens(r.output)}${outSub}</td>`;
      }
      case "cacheHitRate":
        return `<td class="num ${cacheTone(r.cacheHitRate)}">${hitText}</td>`;
      case "cost":
        return `<td class="num tone-good" title="${esc(tr("cell.costTooltip"))}">${fmtCost(r.cost, r.priced)}</td>`;
      case "ttft":
        return `<td class="num ${latencyTone(r.ttftMs)}">${fmtDuration(r.ttftMs)}</td>`;
      case "duration":
        return `<td class="num ${latencyTone(r.durationMs)}">${fmtDuration(r.durationMs)}</td>`;
      case "speed":
        return `<td class="num">${fmtSpeed(r.speed, r.speedIsFloor)}</td>`;
      case "status":
        return `<td><span class="status-badge ${st.cls}" title="${esc(r.error || st.label)}"><span class="status-dot"></span>${esc(st.label)}</span></td>`;
      default:
        return "<td>-</td>";
    }
  }

  function renderCompactField(key, r, period, isLead) {
    const st = getStatusMeta(r.status);
    const hitText = r.cacheHitRate !== null ? `${r.cacheHitRate}%` : "-";
    const leadCls = isLead ? " compact-lead" : "";

    switch (key) {
      case "time":
        return `<span class="compact-field${leadCls} tone-muted" title="${esc(tr("compact.timeTooltip", { time: fmtTimeFull(r.timeMs) }))}">${esc(fmtTimeShort(r.timeMs, period))}</span>`;
      case "agent":
        return `<span class="compact-field${leadCls}"><span class="agent-pill ${esc(r.sourceKind)}">${esc(r.agent)}</span>${r.slotId ? `<span class="slot-tag">${esc(r.slotId.slice(0, 6))}</span>` : ""}</span>`;
      case "requestedModel":
        return `<span class="compact-field${leadCls}" title="${esc(tr("compact.reqTooltip", { model: r.requestedModel }))}">${isLead ? "" : `<span class="compact-field-k">${esc(tr("compact.reqPrefix"))}</span>`}${esc(r.requestedModel)}</span>`;
      case "providerAccount":
        return `<span class="compact-field${leadCls} tone-muted" title="${esc(tr("compact.providerTooltip", { value: r.providerAccount }))}">${esc(r.providerAccount)}</span>`;
      case "actualModel":
        return `<span class="compact-field${leadCls} mono" title="${esc(tr("compact.actualTooltip", { model: r.actualModel || r.requestedModel }))}">${esc(r.actualModel || r.requestedModel)}</span>`;
      case "input": {
        const tip = tr("compact.inTooltip", {
          totalInput: fmtExact(r.totalInput),
          input: fmtExact(r.input),
          cacheRead: fmtExact(r.cacheRead)
        });
        return `<span class="compact-field${leadCls}" title="${esc(tip)}"><span class="compact-field-k">${esc(tr("compact.inPrefix"))}</span>${fmtTokens(r.totalInput)}</span>`;
      }
      case "output": {
        const tip = r.thinking
          ? tr("compact.outTooltipThinking", { output: fmtExact(r.output), thinking: fmtExact(r.thinking) })
          : tr("compact.outTooltip", { output: fmtExact(r.output) });
        return `<span class="compact-field${leadCls}" title="${esc(tip)}"><span class="compact-field-k">${esc(tr("compact.outPrefix"))}</span>${fmtTokens(r.output)}</span>`;
      }
      case "cacheHitRate":
        return `<span class="compact-field${leadCls} ${cacheTone(r.cacheHitRate)}" title="${esc(tr("compact.cacheTooltip"))}"><span class="compact-field-k">${esc(tr("compact.cachePrefix"))}</span>${hitText}</span>`;
      case "cost":
        return `<span class="compact-field${leadCls} tone-good" title="${esc(tr("compact.costTooltip"))}">${fmtCost(r.cost, r.priced)}</span>`;
      case "ttft":
        return `<span class="compact-field${leadCls} ${latencyTone(r.ttftMs)}" title="${esc(tr("compact.ttftTooltip"))}"><span class="compact-field-k">${esc(tr("compact.ttftPrefix"))}</span>${fmtDuration(r.ttftMs)}</span>`;
      case "duration":
        return `<span class="compact-field${leadCls} ${latencyTone(r.durationMs)}" title="${esc(tr("compact.durationTooltip"))}"><span class="compact-field-k">${esc(tr("compact.durationPrefix"))}</span>${fmtDuration(r.durationMs)}</span>`;
      case "speed":
        return `<span class="compact-field${leadCls}" title="${esc(tr("compact.speedTooltip"))}">${fmtSpeed(r.speed, r.speedIsFloor)}</span>`;
      case "status":
        return `<span class="compact-field${leadCls}"><span class="status-badge ${st.cls}" title="${esc(r.error || st.label)}"><span class="status-dot"></span>${esc(st.label)}</span></span>`;
      default:
        return "";
    }
  }

  function renderFacets(facets) {
    const sourceSel = $("filter-source");
    const prevSource = state.source;
    const srcOpts = [`<option value="">${esc(tr("filter.allSources"))}</option>`];
    for (const s of facets?.sources || []) {
      const label = I18N.getSourceLabel(s.id, state.locale) || s.label || s.id;
      srcOpts.push(`<option value="${esc(s.id)}">${esc(label)} (${s.count})</option>`);
    }
    sourceSel.innerHTML = srcOpts.join("");
    sourceSel.value = [...sourceSel.options].some((o) => o.value === prevSource) ? prevSource : "";

    const modelSel = $("filter-model");
    const prevModel = state.model;
    const modOpts = [`<option value="">${esc(tr("filter.allModels"))}</option>`];
    for (const m of facets?.models || []) {
      modOpts.push(`<option value="${esc(m.id)}">${esc(m.id)} (${m.count})</option>`);
    }
    modelSel.innerHTML = modOpts.join("");
    modelSel.value = [...modelSel.options].some((o) => o.value === prevModel) ? prevModel : "";
  }

  function renderSummary(data) {
    const s = data.summary;
    const d = data.diagnostics;

    $("slot-badge").textContent = tr("panel.slotBadge", {
      slots: d.orcaSlotCount,
      slotUnit: trUnit("slot", d.orcaSlotCount),
      dbs: d.totalDbFiles,
      dbUnit: trUnit("db", d.totalDbFiles)
    });
    $("sync-time").textContent = tr("panel.syncTime", {
      time: fmtTimeShort(data.updatedAt, "today")
    });

    $("kpi-tokens").textContent = fmtTokens(s.totalTokens);
    $("kpi-calls-pill").textContent = tr("kpi.callsPill", {
      count: fmtExact(s.calls),
      unit: trUnit("request", s.calls)
    });
    $("kpi-tokens-sub").textContent = tr("kpi.tokensSub", {
      input: fmtTokens(s.input),
      cacheRead: fmtTokens(s.cacheRead),
      output: fmtTokens(s.output)
    });

    $("kpi-cache").textContent = s.avgCacheHitRate !== null ? `${s.avgCacheHitRate}%` : "-";
    $("kpi-cache-pill").textContent = s.totalInput > 0
      ? tr("kpi.cachePill", { totalInput: fmtTokens(s.totalInput) })
      : "-";
    $("kpi-cache-sub").textContent =
      tr("kpi.cacheSub", { cacheRead: fmtTokens(s.cacheRead) }) +
      (s.cacheWrite > 0 ? tr("kpi.cacheSubWrite", { cacheWrite: fmtTokens(s.cacheWrite) }) : "");

    $("kpi-cost").textContent = `~${fmtCost(s.cost, true)}`;
    $("kpi-cost-sub").innerHTML =
      esc(tr("kpi.costSucceeded", { count: fmtExact(s.succeeded) })) +
      (s.failed > 0 ? ` · <span class="err">${esc(tr("kpi.costFailed", { count: fmtExact(s.failed) }))}</span>` : "") +
      (s.canceled > 0 ? ` · ${esc(tr("kpi.costCanceled", { count: fmtExact(s.canceled) }))}` : "") +
      (s.active > 0 ? ` · ${esc(tr("kpi.costActive", { count: fmtExact(s.active) }))}` : "");

    $("kpi-speed").textContent = s.avgSpeed !== null ? `${s.avgSpeed} tok/s` : "-";
    $("kpi-timed-pill").textContent = tr("kpi.timedPill", { count: fmtExact(s.timedCalls) });
    $("kpi-latency-sub").textContent = tr("kpi.latencySub", {
      ttft: fmtDuration(s.avgTtftMs),
      duration: fmtDuration(s.avgDurationMs)
    });
  }

  function renderChart(data) {
    const plot = $("chart-plot");
    const chips = $("model-chips");
    const series = data.series || [];
    const byModel = data.byModel || [];
    const metric = state.metric;

    const topModels = byModel.slice(0, 6).map((m) => m.id);
    const colorMap = new Map();
    topModels.forEach((id, i) => colorMap.set(id, PALETTE[i % PALETTE.length]));
    const otherColor = PALETTE[PALETTE.length - 1];

    const values = series.map((b) => (metric === "cost" ? b.cost : metric === "calls" ? b.calls : b.tokens));
    const maxVal = Math.max(...values, 0);

    if (!series.length || maxVal <= 0) {
      plot.innerHTML = `<div class="empty-box" style="padding:14px 0">${esc(tr("chart.empty"))}</div>`;
    } else {
      const W = 560;
      const H = 128;
      const padL = 44;
      const padR = 8;
      const padT = 10;
      const padB = 22;
      const chartW = W - padL - padR;
      const chartH = H - padT - padB;
      const slotW = chartW / Math.max(series.length, 1);
      const barW = Math.max(4, Math.min(28, slotW * 0.68));

      const fmtY = (v) => (metric === "cost" ? fmtCost(v) : metric === "calls" ? String(Math.round(v)) : fmtTokens(v));
      const gridLines = [0, 0.5, 1]
        .map((ratio) => {
          const y = padT + chartH * (1 - ratio);
          return `<line class="grid-line" x1="${padL}" y1="${y.toFixed(1)}" x2="${W - padR}" y2="${y.toFixed(1)}"></line>` +
            `<text x="${padL - 6}" y="${(y + 3).toFixed(1)}" text-anchor="end">${esc(fmtY(maxVal * ratio))}</text>`;
        })
        .join("");

      const labelStep = Math.max(1, Math.ceil(series.length / 8));
      const bars = series
        .map((b, idx) => {
          const x = padL + idx * slotW + (slotW - barW) / 2;
          let yCursor = padT + chartH;
          const segments = [];
          const modelEntries = Object.entries(b.byModel || {});
          let otherVal = 0;

          for (const mId of topModels) {
            const entry = b.byModel?.[mId];
            if (!entry) continue;
            const v = metric === "cost" ? entry.cost : metric === "calls" ? entry.calls : entry.tokens;
            if (v <= 0) continue;
            const h = Math.max(1, (v / maxVal) * chartH);
            yCursor -= h;
            segments.push(
              `<rect x="${x.toFixed(1)}" y="${yCursor.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="${colorMap.get(mId)}"><title>${esc(b.label)} · ${esc(mId)}: ${esc(fmtY(v))}</title></rect>`
            );
          }

          for (const [mId, entry] of modelEntries) {
            if (colorMap.has(mId)) continue;
            otherVal += metric === "cost" ? entry.cost : metric === "calls" ? entry.calls : entry.tokens;
          }
          if (otherVal > 0) {
            const h = Math.max(1, (otherVal / maxVal) * chartH);
            yCursor -= h;
            segments.push(
              `<rect x="${x.toFixed(1)}" y="${yCursor.toFixed(1)}" width="${barW.toFixed(1)}" height="${h.toFixed(1)}" rx="1.5" fill="${otherColor}"><title>${esc(b.label)} · ${esc(tr("chart.otherModels"))}: ${esc(fmtY(otherVal))}</title></rect>`
            );
          }

          const showLabel = idx % labelStep === 0 || idx === series.length - 1;
          const xLabel = showLabel
            ? `<text x="${(x + barW / 2).toFixed(1)}" y="${H - 5}" text-anchor="middle">${esc(b.label)}</text>`
            : "";
          return segments.join("") + xLabel;
        })
        .join("");

      plot.innerHTML = `<svg viewBox="0 0 ${W} ${H}" preserveAspectRatio="xMidYMid meet">${gridLines}${bars}</svg>`;
    }

    if (!byModel.length) {
      chips.innerHTML = "";
      return;
    }

    chips.innerHTML = byModel
      .slice(0, 8)
      .map((m) => {
        const color = colorMap.get(m.id) || otherColor;
        const callsText = tr("chart.chipCalls", { count: m.calls });
        const valText =
          metric === "cost"
            ? fmtCost(m.cost)
            : metric === "calls"
              ? callsText
              : fmtTokens(m.tokens);
        const hitText = m.cacheHitRate !== null ? tr("chart.chipCache", { rate: m.cacheHitRate }) : "";
        const metaText = metric === "calls"
          ? `${callsText}${hitText}`
          : `${valText} · ${callsText}${hitText}`;
        return `<button type="button" class="model-chip" data-model-pick="${esc(m.id)}" title="${esc(tr("chart.chipTitle", { model: m.id }))}">
          <span class="swatch" style="background:${color}"></span>
          <span>${esc(m.id)}</span>
          <span class="chip-meta">${esc(metaText)}</span>
        </button>`;
      })
      .join("");
  }

  function renderDetailMarkup(r) {
    const cacheWritePart = r.cacheWrite
      ? tr("detail.inputCacheWritePart", { cacheWrite: fmtExact(r.cacheWrite) })
      : "";
    const inputText = tr("detail.inputValue", {
      totalInput: fmtExact(r.totalInput),
      input: fmtExact(r.input),
      cacheRead: fmtExact(r.cacheRead),
      cacheWritePart
    });

    const thinkingPart = r.thinking
      ? tr("detail.outputThinkingPart", {
          thinking: fmtExact(r.thinking),
          textTokens: fmtExact(r.textTokens)
        })
      : "";
    const outputText = tr("detail.outputValue", {
      output: fmtExact(r.output),
      thinkingPart
    });

    const latencyText = tr("detail.latencySpeedValue", {
      ttft: fmtDuration(r.ttftMs),
      stream: fmtDuration(r.streamMs),
      duration: fmtDuration(r.durationMs),
      speed: fmtSpeed(r.speed, r.speedIsFloor)
    });

    const costText = r.priced ? "~" + fmtCost(r.cost, true) : tr("detail.unpriced");
    const contextPart = r.contextUsed
      ? tr("detail.contextPart", { used: fmtTokens(r.contextUsed), limit: fmtTokens(r.contextLimit) })
      : "";

    return `<div class="detail-grid">
      <div class="detail-item"><span>${esc(tr("detail.fullTime"))}</span><strong>${esc(fmtTimeFull(r.timeMs))}</strong></div>
      <div class="detail-item"><span>${esc(tr("detail.agentSlot"))}</span><strong>${esc(r.agent)}${r.slotId ? ` · <span class="mono">${esc(r.slotId)}</span>` : ""}</strong></div>
      <div class="detail-item"><span>${esc(tr("detail.models"))}</span><strong>${esc(r.requestedModel)} → <span class="mono">${esc(r.actualModel || "-")}</span></strong></div>
      <div class="detail-item"><span>${esc(tr("detail.providerAccount"))}</span><strong>${esc(r.providerAccount)}</strong></div>
      <div class="detail-item"><span>${esc(tr("detail.inputBreakdown"))}</span><strong>${esc(inputText)}</strong></div>
      <div class="detail-item"><span>${esc(tr("detail.outputBreakdown"))}</span><strong>${esc(outputText)}</strong></div>
      <div class="detail-item"><span>${esc(tr("detail.latencySpeed"))}</span><strong>${esc(latencyText)}</strong></div>
      <div class="detail-item"><span>${esc(tr("detail.costContext"))}</span><strong>${esc(costText)}${esc(contextPart)}</strong></div>
      ${r.sessionTitle ? `<div class="detail-item"><span>${esc(tr("detail.sessionTitle"))}</span><strong>${esc(r.sessionTitle)}</strong></div>` : ""}
      <div class="detail-item"><span>${esc(tr("detail.requestIdDb"))}</span><strong class="mono">${esc(r.id)} (${esc(r.dbFile)})</strong></div>
      ${r.error ? `<div class="detail-error">${esc(tr("detail.errorDetails", { error: r.error }))}</div>` : ""}
    </div>`;
  }

  function renderLedger(data) {
    const container = $("ledger-container");
    const rows = data.rows || [];
    const total = data.totalFilteredRows ?? rows.length;
    $("ledger-count").textContent =
      total > rows.length
        ? tr("ledger.countTruncated", { shown: rows.length, total: fmtExact(total) })
        : tr("ledger.countFull", { count: fmtExact(rows.length), unit: trUnit("record", rows.length) });

    $("ledger-tip").textContent =
      state.viewMode === "table" ? tr("ledger.tipTable") : tr("ledger.tipCompact");

    if (!rows.length) {
      container.innerHTML = `<div class="empty-box">${esc(tr("ledger.empty"))}</div>`;
      return;
    }

    if (state.viewMode === "compact") {
      const visibleCols = state.compactColumns.filter((c) => c.visible);
      container.innerHTML = `<div class="compact-list">${rows
        .map((r) => {
          const isOpen = state.expandedIds.has(r.id) ? " open" : "";
          const fieldsHtml = visibleCols
            .map((col, idx) => renderCompactField(col.key, r, data.period, idx === 0))
            .join("");
          return `<details class="compact-row" data-row-id="${esc(r.id)}"${isOpen}>
            <summary>
              <div class="compact-fields">${fieldsHtml}</div>
            </summary>
            <div class="compact-detail">${renderDetailMarkup(r)}</div>
          </details>`;
        })
        .join("")}</div>`;
      return;
    }

    // Dynamic customizable table view
    const visibleCols = state.tableColumns.filter((c) => c.visible);
    const minWidth = visibleCols.reduce((sum, c) => sum + (COLUMN_BY_KEY.get(c.key)?.minW || 80), 0);

    const headHtml = visibleCols
      .map((col) => {
        const def = COLUMN_BY_KEY.get(col.key);
        const cls = def?.align === "num" ? ' class="num"' : "";
        return `<th${cls} draggable="true" data-col-key="${esc(col.key)}" title="${esc(tr("ledger.dragHeaderTooltip"))}">${esc(getColumnLabel(col.key))}</th>`;
      })
      .join("");

    const bodyHtml = rows
      .map((r) => {
        const expanded = state.expandedIds.has(r.id);
        const cellsHtml = visibleCols.map((col) => renderTableCell(col.key, r, data.period)).join("");
        const mainTr = `<tr class="data-row${expanded ? " expanded" : ""}" data-row-id="${esc(r.id)}">${cellsHtml}</tr>`;
        if (!expanded) return mainTr;
        return (
          mainTr +
          `<tr class="detail-row"><td colspan="${visibleCols.length}">${renderDetailMarkup(r)}</td></tr>`
        );
      })
      .join("");

    container.innerHTML = `<div class="table-scroll">
      <table class="agy-table" style="min-width:${minWidth}px">
        <thead><tr>${headHtml}</tr></thead>
        <tbody>${bodyHtml}</tbody>
      </table>
    </div>`;
  }

  function renderColumnsDialogList() {
    const mode = state.colConfigMode;
    const list = getColumnsForMode(mode);
    const visibleCount = list.filter((c) => c.visible).length;
    syncToggleButtons("col-mode-toggle", "colMode", mode);
    $("col-visible-count").textContent = tr("colDlg.visibleCount", {
      visible: visibleCount,
      total: list.length
    });

    $("col-config-list").innerHTML = list
      .map((item, idx) => {
        const def = COLUMN_BY_KEY.get(item.key);
        if (!def) return "";
        const disableUncheck = item.visible && visibleCount <= 1;
        return `<li class="col-item${item.visible ? "" : " is-hidden"}" draggable="true" data-col-key="${esc(item.key)}">
          <span class="col-handle" title="${esc(tr("colDlg.dragHandleTooltip"))}" aria-hidden="true">⋮⋮</span>
          <label class="col-check">
            <input type="checkbox" data-col-toggle="${esc(item.key)}"${item.visible ? " checked" : ""}${disableUncheck ? " disabled" : ""}>
            <span class="col-name">${esc(getColumnLabel(item.key))}</span>
            <span class="col-desc">${esc(getColumnDesc(item.key))}</span>
          </label>
          <span class="col-move-btns">
            <button type="button" class="col-move-btn" data-col-move="-1" data-col-key="${esc(item.key)}" title="${esc(tr("colDlg.moveUp"))}"${idx === 0 ? " disabled" : ""}>↑</button>
            <button type="button" class="col-move-btn" data-col-move="1" data-col-key="${esc(item.key)}" title="${esc(tr("colDlg.moveDown"))}"${idx === list.length - 1 ? " disabled" : ""}>↓</button>
          </span>
        </li>`;
      })
      .join("");
  }

  function openColumnsDialog() {
    state.colConfigMode = state.viewMode === "compact" ? "compact" : "table";
    renderColumnsDialogList();
    $("columns-dialog").showModal();
  }

  function renderAll() {
    if (!state.data) return;
    renderFacets(state.data.facets);
    renderSummary(state.data);
    renderChart(state.data);
    renderLedger(state.data);
  }

  async function refresh(force = false) {
    setLoading(true);
    try {
      const res = await workerRequest("agy.read", {
        period: state.period,
        source: state.source,
        model: state.model,
        status: state.status,
        search: state.search,
        limit: 250,
        locale: state.locale,
        force
      });
      state.data = res;
      showError("");
      renderAll();
    } catch (err) {
      showError(err?.message || tr("error.readFailed"));
    } finally {
      setLoading(false);
    }
  }

  function openSettingsDialog() {
    const s = state.settings || {};
    $("set-language").value = I18N.normalizeLanguageSetting(s.language || state.languageSetting);
    $("set-scan-orca").checked = s.scanOrcaSessions !== false;
    $("set-scan-cli").checked = s.scanDefaultCli !== false;
    $("set-scan-desktop").checked = s.scanDesktopApp !== false;
    $("set-status-cost").checked = s.statusShowCost === true;
    $("set-interval").value = String(s.statusInterval || 10);
    $("set-extra-dirs").value = s.extraScanDirs || "";
    $("set-pricing").value = s.customPricing || "{}";
    $("dlg-error").hidden = true;
    $("settings-dialog").showModal();
  }

  async function exportCsv() {
    try {
      const file = await workerRequest("agy.export", {
        format: "csv",
        period: state.period,
        source: state.source,
        model: state.model,
        status: state.status,
        search: state.search,
        locale: state.locale
      });
      if (window.orca?.files?.saveAs) {
        await window.orca.files.saveAs({
          suggestedName: file.filename,
          mimeType: file.mimeType,
          data: file.content
        });
      } else {
        const blob = new Blob([file.content], { type: file.mimeType });
        const url = URL.createObjectURL(blob);
        const a = document.createElement("a");
        a.href = url;
        a.download = file.filename;
        a.click();
        URL.revokeObjectURL(url);
      }
    } catch (err) {
      showError(tr("error.exportFailed", { message: err?.message || String(err) }));
    }
  }

  function bindTableHeaderDrag() {
    const container = $("ledger-container");
    let dragKey = "";

    const clearDropMarks = () => {
      for (const th of container.querySelectorAll("th.drop-before, th.drop-after, th.dragging")) {
        th.classList.remove("drop-before", "drop-after", "dragging");
      }
    };

    container.addEventListener("dragstart", (e) => {
      const th = e.target.closest("th[data-col-key]");
      if (!th) return;
      dragKey = th.dataset.colKey;
      th.classList.add("dragging");
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", dragKey);
      }
    });

    container.addEventListener("dragover", (e) => {
      if (!dragKey) return;
      const th = e.target.closest("th[data-col-key]");
      if (!th || th.dataset.colKey === dragKey) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      for (const el of container.querySelectorAll("th.drop-before, th.drop-after")) {
        if (el !== th) el.classList.remove("drop-before", "drop-after");
      }
      const rect = th.getBoundingClientRect();
      const after = e.clientX > rect.left + rect.width / 2;
      th.classList.toggle("drop-after", after);
      th.classList.toggle("drop-before", !after);
    });

    container.addEventListener("drop", (e) => {
      if (!dragKey) return;
      const th = e.target.closest("th[data-col-key]");
      if (!th || th.dataset.colKey === dragKey) {
        clearDropMarks();
        dragKey = "";
        return;
      }
      e.preventDefault();
      const rect = th.getBoundingClientRect();
      const after = e.clientX > rect.left + rect.width / 2;
      const moved = moveColumnItem("table", dragKey, th.dataset.colKey, after);
      clearDropMarks();
      dragKey = "";
      if (moved && state.data) renderLedger(state.data);
    });

    container.addEventListener("dragend", () => {
      clearDropMarks();
      dragKey = "";
    });
  }

  function bindColumnsDialog() {
    const listEl = $("col-config-list");
    let dragKey = "";

    const clearDropMarks = () => {
      for (const li of listEl.querySelectorAll(".drop-before, .drop-after, .dragging")) {
        li.classList.remove("drop-before", "drop-after", "dragging");
      }
    };

    $("btn-columns").addEventListener("click", () => openColumnsDialog());
    $("col-dlg-close").addEventListener("click", () => $("columns-dialog").close());
    $("col-dlg-done").addEventListener("click", () => $("columns-dialog").close());

    $("col-mode-toggle").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-col-mode]");
      if (!btn || btn.dataset.colMode === state.colConfigMode) return;
      state.colConfigMode = btn.dataset.colMode;
      renderColumnsDialogList();
    });

    $("col-select-all").addEventListener("click", () => {
      const mode = state.colConfigMode;
      const next = getColumnsForMode(mode).map((c) => ({ ...c, visible: true }));
      setColumnsForMode(mode, next);
      persistColumnPrefs();
      renderColumnsDialogList();
      if (state.data && state.viewMode === mode) renderLedger(state.data);
    });

    $("col-reset").addEventListener("click", () => {
      const mode = state.colConfigMode;
      setColumnsForMode(
        mode,
        cloneCols(mode === "compact" ? DEFAULT_COMPACT_COLUMNS : DEFAULT_TABLE_COLUMNS)
      );
      persistColumnPrefs();
      renderColumnsDialogList();
      if (state.data && state.viewMode === mode) renderLedger(state.data);
    });

    listEl.addEventListener("change", (e) => {
      const cb = e.target.closest("input[data-col-toggle]");
      if (!cb) return;
      const key = cb.dataset.colToggle;
      const ok = toggleColumnVisible(state.colConfigMode, key, cb.checked);
      if (!ok) {
        cb.checked = true;
        return;
      }
      renderColumnsDialogList();
      if (state.data && state.viewMode === state.colConfigMode) renderLedger(state.data);
    });

    listEl.addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-col-move]");
      if (!btn) return;
      const delta = Number(btn.dataset.colMove);
      const key = btn.dataset.colKey;
      if (stepColumnItem(state.colConfigMode, key, delta)) {
        renderColumnsDialogList();
        if (state.data && state.viewMode === state.colConfigMode) renderLedger(state.data);
      }
    });

    listEl.addEventListener("dragstart", (e) => {
      const li = e.target.closest("li.col-item[data-col-key]");
      if (!li) return;
      dragKey = li.dataset.colKey;
      li.classList.add("dragging");
      if (e.dataTransfer) {
        e.dataTransfer.effectAllowed = "move";
        e.dataTransfer.setData("text/plain", dragKey);
      }
    });

    listEl.addEventListener("dragover", (e) => {
      if (!dragKey) return;
      const li = e.target.closest("li.col-item[data-col-key]");
      if (!li || li.dataset.colKey === dragKey) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = "move";
      for (const el of listEl.querySelectorAll(".drop-before, .drop-after")) {
        if (el !== li) el.classList.remove("drop-before", "drop-after");
      }
      const rect = li.getBoundingClientRect();
      const after = e.clientY > rect.top + rect.height / 2;
      li.classList.toggle("drop-after", after);
      li.classList.toggle("drop-before", !after);
    });

    listEl.addEventListener("drop", (e) => {
      if (!dragKey) return;
      const li = e.target.closest("li.col-item[data-col-key]");
      if (!li || li.dataset.colKey === dragKey) {
        clearDropMarks();
        dragKey = "";
        return;
      }
      e.preventDefault();
      const rect = li.getBoundingClientRect();
      const after = e.clientY > rect.top + rect.height / 2;
      const moved = moveColumnItem(state.colConfigMode, dragKey, li.dataset.colKey, after);
      clearDropMarks();
      dragKey = "";
      if (moved) {
        renderColumnsDialogList();
        if (state.data && state.viewMode === state.colConfigMode) renderLedger(state.data);
      }
    });

    listEl.addEventListener("dragend", () => {
      clearDropMarks();
      dragKey = "";
    });
  }

  function bindEvents() {
    bindTableHeaderDrag();
    bindColumnsDialog();

    $("lang-select").addEventListener("change", async (e) => {
      const nextLang = I18N.normalizeLanguageSetting(e.target.value);
      applyLanguage(nextLang);
      try {
        const res = await workerRequest("agy.saveSettings", { language: nextLang });
        state.settings = res.settings;
      } catch (err) {
        showError(err?.message || tr("error.saveFailed"));
      }
    });

    $("period-toggle").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-period]");
      if (!btn || btn.dataset.period === state.period) return;
      state.period = btn.dataset.period;
      syncToggleButtons("period-toggle", "period", state.period);
      void workerRequest("agy.savePref", { period: state.period }).catch(() => {});
      void refresh(false);
    });

    $("view-toggle").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-view]");
      if (!btn || btn.dataset.view === state.viewMode) return;
      state.viewMode = btn.dataset.view;
      syncToggleButtons("view-toggle", "view", state.viewMode);
      void workerRequest("agy.savePref", { viewMode: state.viewMode }).catch(() => {});
      if (state.data) renderLedger(state.data);
    });

    $("metric-toggle").addEventListener("click", (e) => {
      const btn = e.target.closest("button[data-metric]");
      if (!btn || btn.dataset.metric === state.metric) return;
      state.metric = btn.dataset.metric;
      syncToggleButtons("metric-toggle", "metric", state.metric);
      void workerRequest("agy.savePref", { metric: state.metric }).catch(() => {});
      if (state.data) renderChart(state.data);
    });

    $("filter-source").addEventListener("change", (e) => {
      state.source = e.target.value;
      void refresh(false);
    });
    $("filter-model").addEventListener("change", (e) => {
      state.model = e.target.value;
      void refresh(false);
    });
    $("filter-status").addEventListener("change", (e) => {
      state.status = e.target.value;
      void refresh(false);
    });
    $("filter-search").addEventListener("input", (e) => {
      state.search = e.target.value;
      clearTimeout(state.searchTimer);
      state.searchTimer = setTimeout(() => void refresh(false), 180);
    });

    $("model-chips").addEventListener("click", (e) => {
      const chip = e.target.closest("button[data-model-pick]");
      if (!chip) return;
      const picked = chip.dataset.modelPick;
      state.model = state.model === picked ? "" : picked;
      $("filter-model").value = state.model;
      void refresh(false);
    });

    $("ledger-container").addEventListener("click", (e) => {
      const trEl = e.target.closest("tr.data-row[data-row-id]");
      if (!trEl) return;
      const id = trEl.dataset.rowId;
      if (state.expandedIds.has(id)) state.expandedIds.delete(id);
      else state.expandedIds.add(id);
      if (state.data) renderLedger(state.data);
    });

    $("ledger-container").addEventListener(
      "toggle",
      (e) => {
        const det = e.target.closest("details.compact-row[data-row-id]");
        if (!det) return;
        const id = det.dataset.rowId;
        if (det.open) state.expandedIds.add(id);
        else state.expandedIds.delete(id);
      },
      true
    );

    $("btn-refresh").addEventListener("click", () => void refresh(true));
    $("btn-export").addEventListener("click", () => void exportCsv());
    $("btn-settings").addEventListener("click", () => openSettingsDialog());
    $("dlg-close").addEventListener("click", () => $("settings-dialog").close());
    $("dlg-cancel").addEventListener("click", () => $("settings-dialog").close());

    $("settings-form").addEventListener("submit", async (e) => {
      e.preventDefault();
      const errEl = $("dlg-error");
      errEl.hidden = true;
      $("dlg-save").disabled = true;
      try {
        const nextLanguage = I18N.normalizeLanguageSetting($("set-language").value);
        const res = await workerRequest("agy.saveSettings", {
          language: nextLanguage,
          scanOrcaSessions: $("set-scan-orca").checked,
          scanDefaultCli: $("set-scan-cli").checked,
          scanDesktopApp: $("set-scan-desktop").checked,
          statusShowCost: $("set-status-cost").checked,
          statusInterval: Number($("set-interval").value),
          extraScanDirs: $("set-extra-dirs").value,
          customPricing: $("set-pricing").value
        });
        state.settings = res.settings;
        applyLanguage(res.settings?.language || nextLanguage);
        $("settings-dialog").close();
        await refresh(true);
      } catch (err) {
        errEl.textContent = err?.message || tr("error.saveFailed");
        errEl.hidden = false;
      } finally {
        $("dlg-save").disabled = false;
      }
    });

    if (window.orca?.plugin?.on) {
      window.orca.plugin.on("agy.tick", () => {
        if (!state.loading && !document.hidden) {
          void refresh(false);
        }
      });
      window.orca.plugin.on("agy.changed", async () => {
        try {
          const cfg = await workerRequest("agy.config");
          state.settings = cfg.settings;
          applyLanguage(cfg.settings?.language);
        } catch {
          // ignore
        }
        void refresh(true);
      });
    }
  }

  async function init() {
    applyStaticTranslations();
    bindEvents();
    try {
      const cfg = await workerRequest("agy.config");
      state.settings = cfg.settings;
      applyLanguage(cfg.settings?.language);
      if (cfg.prefs?.viewMode === "compact" || cfg.prefs?.viewMode === "table") {
        state.viewMode = cfg.prefs.viewMode;
        syncToggleButtons("view-toggle", "view", state.viewMode);
      }
      if (["today", "7d", "30d", "all"].includes(cfg.prefs?.period)) {
        state.period = cfg.prefs.period;
        syncToggleButtons("period-toggle", "period", state.period);
      }
      if (["tokens", "cost", "calls"].includes(cfg.prefs?.metric)) {
        state.metric = cfg.prefs.metric;
        syncToggleButtons("metric-toggle", "metric", state.metric);
      }
      state.tableColumns = normalizeColumns(cfg.prefs?.tableColumns, DEFAULT_TABLE_COLUMNS);
      state.compactColumns = normalizeColumns(cfg.prefs?.compactColumns, DEFAULT_COMPACT_COLUMNS);
    } catch (err) {
      showError(err?.message || tr("error.initFailed"));
    }
    await refresh(true);
  }

  void init();
})();
