// Zero-dependency internationalization (i18n) module supporting English (default) and Simplified Chinese (zh-CN).
// Works in both Node.js ESM/CJS (`import { ... } from "./i18n.js"`) and Orca HTML webview (`<script src="i18n.js">`).

(function () {
  const DEFAULT_LOCALE = "en";
  const SUPPORTED_LOCALES = ["en", "zh-CN"];
  const VALID_LANGUAGE_SETTINGS = ["en", "zh-CN", "auto"];

  const MESSAGES = {
    en: {
      // Panel header & actions
      "panel.title": "AGY Usage",
      "panel.brand": "AGY Usage Monitor",
      "panel.scanning": "Scanning...",
      "panel.slotBadge": "Orca {slots} {slotUnit} · {dbs} {dbUnit}",
      "panel.syncTime": "Updated {time}",
      "panel.viewModeAria": "View mode",
      "panel.viewTable": "Table",
      "panel.viewCompact": "Compact",
      "panel.languageAria": "Display language",
      "panel.languageTooltip": "Display language",
      "panel.langShort.en": "EN",
      "panel.langShort.zh-CN": "ZH",
      "panel.langShort.auto": "Auto",
      "panel.exportCsv": "Export CSV",
      "panel.exportCsvTooltip": "Export filtered rows to CSV",
      "panel.settings": "Settings",
      "panel.settingsTooltip": "Scan directories & pricing settings",
      "panel.refresh": "Refresh",
      "panel.refreshTooltip": "Rescan SQLite databases now",

      // Units (for clean pluralization)
      "unit.slot.one": "slot",
      "unit.slot.other": "slots",
      "unit.db.one": "DB",
      "unit.db.other": "DBs",
      "unit.request.one": "request",
      "unit.request.other": "requests",
      "unit.record.one": "record",
      "unit.record.other": "records",

      // Filters
      "filter.barAria": "Filters",
      "filter.periodAria": "Time range",
      "filter.period.today": "Today",
      "filter.period.7d": "7D",
      "filter.period.30d": "30D",
      "filter.period.all": "All",
      "filter.sourceAria": "Filter by source",
      "filter.allSources": "All Sources",
      "filter.modelAria": "Filter by model",
      "filter.allModels": "All Models",
      "filter.statusAria": "Filter by status",
      "filter.allStatuses": "All Statuses",
      "filter.searchPlaceholder": "Search model / slot / account / error...",

      // Status labels
      "status.succeeded": "Success",
      "status.failed": "Failed",
      "status.canceled": "Cancelled",
      "status.active": "In Progress",

      // Source labels
      "source.orca": "Orca Sessions (agy-sessions)",
      "source.cli": "Antigravity CLI",
      "source.desktop": "Antigravity IDE",
      "source.custom": "Custom Directory",

      // KPI cards
      "kpi.sectionAria": "Summary metrics",
      "kpi.totalTokens": "Total Tokens",
      "kpi.callsPill": "{count} {unit}",
      "kpi.tokensSubInitial": "Input 0 · Output 0",
      "kpi.tokensSub": "New {input} · Cache read {cacheRead} · Output {output}",
      "kpi.cacheHitRate": "Cache Hit Rate",
      "kpi.cachePill": "Total input {totalInput}",
      "kpi.cacheSubInitial": "Cache read 0 / Total input 0",
      "kpi.cacheSub": "Cache read {cacheRead}",
      "kpi.cacheSubWrite": " · Cache write {cacheWrite}",
      "kpi.estCost": "Est. Cost",
      "kpi.currency": "USD",
      "kpi.costSubInitial": "0 succeeded · 0 failed",
      "kpi.costSucceeded": "{count} succeeded",
      "kpi.costFailed": "{count} failed",
      "kpi.costCanceled": "{count} cancelled",
      "kpi.costActive": "{count} active",
      "kpi.avgSpeed": "Avg Speed",
      "kpi.timedPillInitial": "0 timed",
      "kpi.timedPill": "{count} timed",
      "kpi.latencySubInitial": "Avg TTFT - · Avg Total -",
      "kpi.latencySub": "Avg TTFT {ttft} · Avg Total {duration}",

      // Chart
      "chart.sectionAria": "Model trend",
      "chart.title": "Trend by Model",
      "chart.subtitle": "Live local SQLite stats",
      "chart.metricAria": "Chart metric",
      "chart.metric.tokens": "Tokens",
      "chart.metric.cost": "Cost",
      "chart.metric.calls": "Requests",
      "chart.empty": "No trend data for the current filters",
      "chart.otherModels": "Other models",
      "chart.chipCalls": "{count} req",
      "chart.chipCache": " · Cache {rate}%",
      "chart.chipTitle": "Click to filter by model: {model}",

      // Ledger & table
      "ledger.sectionAria": "Request log",
      "ledger.title": "Request Log",
      "ledger.countInitial": "0 records",
      "ledger.countFull": "{count} {unit}",
      "ledger.countTruncated": "Latest {shown} of {total}",
      "ledger.tipTable": "Click row for details · Drag headers to reorder",
      "ledger.tipCompact": "Click row for details · Use Columns to customize",
      "ledger.columnsBtn": "Columns",
      "ledger.columnsTooltip": "Customize visible columns and order for Table & Compact views",
      "ledger.empty": "No Antigravity requests match the selected time range and filters",
      "ledger.dragHeaderTooltip": "Drag to reorder column",

      // Columns (label + description)
      "col.time.label": "Time",
      "col.time.desc": "Request timestamp",
      "col.agent.label": "Agent",
      "col.agent.desc": "Source & Orca slot",
      "col.requestedModel.label": "Requested Model",
      "col.requestedModel.desc": "Display model name",
      "col.providerAccount.label": "Provider · Account",
      "col.providerAccount.desc": "Antigravity login account",
      "col.actualModel.label": "Actual Model",
      "col.actualModel.desc": "Backend model ID",
      "col.input.label": "Input",
      "col.input.desc": "Total input (new + cache read)",
      "col.output.label": "Output",
      "col.output.desc": "Total output (incl. thinking)",
      "col.cacheHitRate.label": "Cache Hit",
      "col.cacheHitRate.desc": "Cache read / total input",
      "col.cost.label": "Cost",
      "col.cost.desc": "Estimated local USD cost",
      "col.ttft.label": "TTFT",
      "col.ttft.desc": "Time to first token",
      "col.duration.label": "Duration",
      "col.duration.desc": "Total request duration",
      "col.speed.label": "Speed",
      "col.speed.desc": "Output speed (tok/s)",
      "col.status.label": "Status",
      "col.status.desc": "Success / Failed / Cancelled",

      // Table & compact cell helpers
      "cell.slotTooltip": "Orca slot {slotId}",
      "cell.inputSub": "New {input} · Cache {cacheRead}",
      "cell.outputSub": "Think {thinking}",
      "cell.inputTooltip": "Uncached {input} + Cache read {cacheRead} = Total input {totalInput}",
      "cell.outputTooltip": "Output {output}",
      "cell.outputTooltipThinking": "Output {output} (Thinking {thinking})",
      "cell.costTooltip": "Estimated local reference cost",
      "compact.timeTooltip": "Time: {time}",
      "compact.reqPrefix": "Req",
      "compact.reqTooltip": "Requested model: {model}",
      "compact.providerTooltip": "Provider · Account: {value}",
      "compact.actualTooltip": "Actual model: {model}",
      "compact.inPrefix": "In",
      "compact.inTooltip": "Total input {totalInput} (New {input} / Cache {cacheRead})",
      "compact.outPrefix": "Out",
      "compact.outTooltip": "Output {output}",
      "compact.outTooltipThinking": "Output {output} (Think {thinking})",
      "compact.cachePrefix": "Cache",
      "compact.cacheTooltip": "Cache hit rate",
      "compact.costTooltip": "Estimated cost",
      "compact.ttftPrefix": "TTFT",
      "compact.ttftTooltip": "Time to first token",
      "compact.durationPrefix": "Tot",
      "compact.durationTooltip": "Total duration",
      "compact.speedTooltip": "Output speed",

      // Expanded row details
      "detail.fullTime": "Full Time",
      "detail.agentSlot": "Agent / Slot",
      "detail.models": "Requested / Actual Model",
      "detail.providerAccount": "Provider · Account",
      "detail.inputBreakdown": "Input Breakdown",
      "detail.inputValue": "Total {totalInput} (Uncached {input} / Cache read {cacheRead}{cacheWritePart})",
      "detail.inputCacheWritePart": " / Cache write {cacheWrite}",
      "detail.outputBreakdown": "Output Breakdown",
      "detail.outputValue": "Total {output}{thinkingPart}",
      "detail.outputThinkingPart": " (Thinking {thinking} / Text {textTokens})",
      "detail.latencySpeed": "Latency & Speed",
      "detail.latencySpeedValue": "TTFT {ttft} · Stream {stream} · Total {duration} · {speed}",
      "detail.costContext": "Est. Cost / Context",
      "detail.unpriced": "Unpriced",
      "detail.contextPart": " · Context {used} / {limit}",
      "detail.sessionTitle": "Session Title",
      "detail.requestIdDb": "Request ID / Session DB",
      "detail.errorDetails": "Error details: {error}",

      // Column config dialog
      "colDlg.title": "Column Visibility & Order",
      "colDlg.closeAria": "Close",
      "colDlg.modeAria": "View mode to configure",
      "colDlg.tableTab": "Table Columns",
      "colDlg.compactTab": "Compact Columns",
      "colDlg.hint": "Drag the handle (or click ↑/↓) to reorder, and check/uncheck to show or hide. Changes apply immediately and are saved automatically.",
      "colDlg.visibleCount": "Showing {visible} / {total}",
      "colDlg.dragHandleTooltip": "Drag to reorder",
      "colDlg.moveUp": "Move up",
      "colDlg.moveDown": "Move down",
      "colDlg.selectAll": "Show All",
      "colDlg.reset": "Reset Defaults",
      "colDlg.done": "Done",

      // Settings dialog
      "setDlg.title": "AGY Scan & Pricing Settings",
      "setDlg.closeAria": "Close",
      "setDlg.languageLabel": "Language",
      "setDlg.language.en": "English",
      "setDlg.language.zh-CN": "Simplified Chinese",
      "setDlg.language.auto": "Auto (System / Browser)",
      "setDlg.scanOrca": "Scan Orca isolated sessions",
      "setDlg.scanCli": "Scan default Antigravity CLI",
      "setDlg.scanDesktop": "Scan Antigravity IDE",
      "setDlg.statusShowCost": "Show today's estimated cost in status bar",
      "setDlg.intervalLabel": "Status bar polling interval",
      "setDlg.interval5": "5 seconds",
      "setDlg.interval10": "10 seconds",
      "setDlg.interval20": "20 seconds",
      "setDlg.interval30": "30 seconds",
      "setDlg.extraDirsLabel": "Extra scan directories (one path per line, optional)",
      "setDlg.extraDirsPlaceholder": "Example:\nC:\\Users\\Administrator\\AppData\\Roaming\\orca\\agy-sessions\n/custom/path/to/agy-sessions",
      "setDlg.extraDirsHint": "Supports an agy-sessions root, individual slot directory, or conversations directory.",
      "setDlg.pricingLabel": "Custom model pricing JSON (USD / 1M tokens, optional)",
      "setDlg.pricingHint": "Leave blank or {} to use built-in reference rates; override any actual model ID.",
      "setDlg.cancel": "Cancel",
      "setDlg.save": "Save & Rescan",

      // Status bar & worker messages
      "statusBar.emptyText": "AGY · No requests today",
      "statusBar.emptyTooltip": "Antigravity local usage · Monitoring {slots} Orca {slotUnit} · Click to open panel",
      "statusBar.latencyPart": "TTFT {ttft}/{total}s",
      "statusBar.cachePart": "Cache {hit}",
      "statusBar.tipModel": "Model: {requested} ({actual})",
      "statusBar.tipSource": "Source: {agent}{slotTag}",
      "statusBar.tipSpeed": "Output speed: {speed}",
      "statusBar.tipLatency": "TTFT: {ttft}s · Total: {total}s",
      "statusBar.tipCache": "Cache hit: {hit}",
      "statusBar.tipCost": "Today's est. cost: {cost}",
      "statusBar.tipToday": "Today: {calls} {callUnit} · {tokens} tokens",
      "statusBar.errorText": "AGY · Read error",
      "statusBar.errorTooltip": "Failed to read local Antigravity sessions",

      // Errors
      "error.bridgeUnavailable": "Orca plugin bridge is unavailable",
      "error.readFailed": "Failed to read local Antigravity session data",
      "error.exportFailed": "Export failed: {message}",
      "error.saveFailed": "Failed to save settings",
      "error.initFailed": "Failed to initialize plugin configuration",
      "error.customPricingMustBeObject": "customPricing must be a JSON object",
      "error.customPricingInvalid": "Invalid custom pricing JSON: {message}",

      // CSV headers
      "csv.time": "Time",
      "csv.agent": "Agent",
      "csv.slot": "Slot",
      "csv.requestedModel": "Requested Model",
      "csv.providerAccount": "Provider · Account",
      "csv.actualModel": "Actual Model",
      "csv.inputUncached": "Input (Uncached)",
      "csv.cacheRead": "Cache Read",
      "csv.cacheWrite": "Cache Write",
      "csv.totalInput": "Total Input",
      "csv.output": "Output",
      "csv.thinkingOutput": "Thinking Output",
      "csv.cacheHitRate": "Cache Hit Rate (%)",
      "csv.estCostUsd": "Est. Cost (USD)",
      "csv.ttftMs": "TTFT (ms)",
      "csv.durationMs": "Duration (ms)",
      "csv.speed": "Speed (tok/s)",
      "csv.status": "Status",
      "csv.error": "Error",
      "csv.sessionTitle": "Session Title",
      "csv.requestId": "Request ID"
    },

    "zh-CN": {
      // Panel header & actions
      "panel.title": "AGY 统计",
      "panel.brand": "AGY 用量统计",
      "panel.scanning": "扫描中…",
      "panel.slotBadge": "Orca {slots} {slotUnit} · {dbs} {dbUnit}",
      "panel.syncTime": "更新于 {time}",
      "panel.viewModeAria": "视图模式",
      "panel.viewTable": "明细表",
      "panel.viewCompact": "紧凑",
      "panel.languageAria": "界面语言",
      "panel.languageTooltip": "切换界面语言",
      "panel.langShort.en": "EN",
      "panel.langShort.zh-CN": "中文",
      "panel.langShort.auto": "自动",
      "panel.exportCsv": "导出 CSV",
      "panel.exportCsvTooltip": "导出 CSV",
      "panel.settings": "设置",
      "panel.settingsTooltip": "扫描目录与价格设置",
      "panel.refresh": "刷新",
      "panel.refreshTooltip": "立即重新扫描 SQLite",

      // Units
      "unit.slot.one": "槽位",
      "unit.slot.other": "槽位",
      "unit.db.one": "库",
      "unit.db.other": "库",
      "unit.request.one": "次请求",
      "unit.request.other": "次请求",
      "unit.record.one": "条记录",
      "unit.record.other": "条记录",

      // Filters
      "filter.barAria": "筛选条件",
      "filter.periodAria": "时间范围",
      "filter.period.today": "今天",
      "filter.period.7d": "7 日",
      "filter.period.30d": "30 日",
      "filter.period.all": "全部",
      "filter.sourceAria": "来源筛选",
      "filter.allSources": "全部来源",
      "filter.modelAria": "模型筛选",
      "filter.allModels": "全部模型",
      "filter.statusAria": "状态筛选",
      "filter.allStatuses": "全部状态",
      "filter.searchPlaceholder": "搜索模型 / 槽位 / 账号 / 错误…",

      // Status labels
      "status.succeeded": "成功",
      "status.failed": "失败",
      "status.canceled": "已取消",
      "status.active": "进行中",

      // Source labels
      "source.orca": "Orca 隔离槽 (agy-sessions)",
      "source.cli": "Antigravity CLI",
      "source.desktop": "Antigravity IDE",
      "source.custom": "自定义目录",

      // KPI cards
      "kpi.sectionAria": "概览指标",
      "kpi.totalTokens": "总 Token",
      "kpi.callsPill": "{count} {unit}",
      "kpi.tokensSubInitial": "输入 0 · 输出 0",
      "kpi.tokensSub": "新输入 {input} · 缓存读 {cacheRead} · 输出 {output}",
      "kpi.cacheHitRate": "缓存命中率",
      "kpi.cachePill": "总输入 {totalInput}",
      "kpi.cacheSubInitial": "缓存读 0 / 总输入 0",
      "kpi.cacheSub": "缓存读 {cacheRead}",
      "kpi.cacheSubWrite": " · 缓存写 {cacheWrite}",
      "kpi.estCost": "估算费用",
      "kpi.currency": "美元",
      "kpi.costSubInitial": "0 成功 · 0 失败",
      "kpi.costSucceeded": "{count} 成功",
      "kpi.costFailed": "{count} 失败",
      "kpi.costCanceled": "{count} 取消",
      "kpi.costActive": "{count} 进行中",
      "kpi.avgSpeed": "平均速度",
      "kpi.timedPillInitial": "0 次计时",
      "kpi.timedPill": "{count} 次有效计时",
      "kpi.latencySubInitial": "均首字 - · 均耗时 -",
      "kpi.latencySub": "均首字 {ttft} · 均耗时 {duration}",

      // Chart
      "chart.sectionAria": "模型趋势",
      "chart.title": "按模型趋势",
      "chart.subtitle": "本地 SQLite 实时统计",
      "chart.metricAria": "图表指标",
      "chart.metric.tokens": "Token",
      "chart.metric.cost": "费用",
      "chart.metric.calls": "请求",
      "chart.empty": "当前筛选范围内暂无趋势数据",
      "chart.otherModels": "其他模型",
      "chart.chipCalls": "{count} 次",
      "chart.chipCache": " · 缓存 {rate}%",
      "chart.chipTitle": "点击筛选模型: {model}",

      // Ledger & table
      "ledger.sectionAria": "请求明细",
      "ledger.title": "请求明细",
      "ledger.countInitial": "0 条记录",
      "ledger.countFull": "共 {count} {unit}",
      "ledger.countTruncated": "显示最新 {shown} / 共 {total} 条",
      "ledger.tipTable": "点击行展开详情 · 可拖动表头调序",
      "ledger.tipCompact": "点击行展开详情 · 点击右侧「列配置」调整显示项",
      "ledger.columnsBtn": "列配置",
      "ledger.columnsTooltip": "自定义明细表与紧凑模式的列显示与顺序",
      "ledger.empty": "所选时间与筛选条件下暂无 Antigravity 请求记录",
      "ledger.dragHeaderTooltip": "拖动调整列顺序",

      // Columns (label + description)
      "col.time.label": "时间",
      "col.time.desc": "请求发起时间",
      "col.agent.label": "AGENT",
      "col.agent.desc": "来源与 Orca 槽位",
      "col.requestedModel.label": "请求模型",
      "col.requestedModel.desc": "展示模型名",
      "col.providerAccount.label": "供应商 · 账号",
      "col.providerAccount.desc": "Antigravity 登录账号",
      "col.actualModel.label": "实际模型",
      "col.actualModel.desc": "实际后端模型 ID",
      "col.input.label": "输入",
      "col.input.desc": "总输入（新输入+缓存读）",
      "col.output.label": "输出",
      "col.output.desc": "总输出（含思考）",
      "col.cacheHitRate.label": "缓存命中率",
      "col.cacheHitRate.desc": "缓存读 / 总输入",
      "col.cost.label": "费用",
      "col.cost.desc": "本地估算美元费用",
      "col.ttft.label": "首字耗时",
      "col.ttft.desc": "首 Token 延迟",
      "col.duration.label": "耗时",
      "col.duration.desc": "总耗时",
      "col.speed.label": "速度",
      "col.speed.desc": "输出速度 tok/s",
      "col.status.label": "状态",
      "col.status.desc": "成功 / 失败 / 取消",

      // Table & compact cell helpers
      "cell.slotTooltip": "Orca 槽位 {slotId}",
      "cell.inputSub": "新 {input} · 缓 {cacheRead}",
      "cell.outputSub": "思 {thinking}",
      "cell.inputTooltip": "未缓存 {input} + 缓存读 {cacheRead} = 总输入 {totalInput}",
      "cell.outputTooltip": "输出 {output}",
      "cell.outputTooltipThinking": "输出 {output}（思考 {thinking}）",
      "cell.costTooltip": "本地参考估算价",
      "compact.timeTooltip": "时间: {time}",
      "compact.reqPrefix": "请求",
      "compact.reqTooltip": "请求模型: {model}",
      "compact.providerTooltip": "供应商 · 账号: {value}",
      "compact.actualTooltip": "实际模型: {model}",
      "compact.inPrefix": "入",
      "compact.inTooltip": "总输入 {totalInput}（新 {input} / 缓 {cacheRead}）",
      "compact.outPrefix": "出",
      "compact.outTooltip": "输出 {output}",
      "compact.outTooltipThinking": "输出 {output}（思 {thinking}）",
      "compact.cachePrefix": "缓",
      "compact.cacheTooltip": "缓存命中率",
      "compact.costTooltip": "估算费用",
      "compact.ttftPrefix": "首",
      "compact.ttftTooltip": "首字耗时",
      "compact.durationPrefix": "总",
      "compact.durationTooltip": "总耗时",
      "compact.speedTooltip": "输出速度",

      // Expanded row details
      "detail.fullTime": "完整时间",
      "detail.agentSlot": "AGENT / 槽位",
      "detail.models": "请求模型 / 实际模型",
      "detail.providerAccount": "供应商 · 账号",
      "detail.inputBreakdown": "输入明细",
      "detail.inputValue": "总 {totalInput}（未缓存 {input} / 缓存读 {cacheRead}{cacheWritePart}）",
      "detail.inputCacheWritePart": " / 缓存写 {cacheWrite}",
      "detail.outputBreakdown": "输出明细",
      "detail.outputValue": "总 {output}{thinkingPart}",
      "detail.outputThinkingPart": "（思考 {thinking} / 正文 {textTokens}）",
      "detail.latencySpeed": "延迟与速度",
      "detail.latencySpeedValue": "首字 {ttft} · 流式 {stream} · 总耗时 {duration} · {speed}",
      "detail.costContext": "估算费用 / 上下文",
      "detail.unpriced": "未定价",
      "detail.contextPart": " · 上下文 {used} / {limit}",
      "detail.sessionTitle": "会话标题",
      "detail.requestIdDb": "请求 ID / 会话 DB",
      "detail.errorDetails": "错误详情: {error}",

      // Column config dialog
      "colDlg.title": "列显示与排序配置",
      "colDlg.closeAria": "关闭",
      "colDlg.modeAria": "配置视图模式",
      "colDlg.tableTab": "明细表列",
      "colDlg.compactTab": "紧凑模式列",
      "colDlg.hint": "拖动左侧手柄（或点右侧 ↑/↓）调整显示位置，勾选控制显示或隐藏，修改立即生效并自动保存。",
      "colDlg.visibleCount": "已显示 {visible} / {total} 项",
      "colDlg.dragHandleTooltip": "按住拖动排序",
      "colDlg.moveUp": "上移",
      "colDlg.moveDown": "下移",
      "colDlg.selectAll": "全部显示",
      "colDlg.reset": "恢复默认",
      "colDlg.done": "完成",

      // Settings dialog
      "setDlg.title": "AGY 扫描与价格设置",
      "setDlg.closeAria": "关闭",
      "setDlg.languageLabel": "界面语言",
      "setDlg.language.en": "English",
      "setDlg.language.zh-CN": "简体中文",
      "setDlg.language.auto": "自动（跟随系统）",
      "setDlg.scanOrca": "扫描 Orca 隔离槽位目录",
      "setDlg.scanCli": "扫描默认 Antigravity CLI",
      "setDlg.scanDesktop": "扫描 Antigravity 桌面端",
      "setDlg.statusShowCost": "状态栏同时显示今日估算费用",
      "setDlg.intervalLabel": "状态栏轮询间隔",
      "setDlg.interval5": "5 秒",
      "setDlg.interval10": "10 秒",
      "setDlg.interval20": "20 秒",
      "setDlg.interval30": "30 秒",
      "setDlg.extraDirsLabel": "额外扫描目录（每行一个路径，可选）",
      "setDlg.extraDirsPlaceholder": "例如：\nC:\\Users\\Administrator\\AppData\\Roaming\\orca\\agy-sessions\n/custom/path/to/agy-sessions",
      "setDlg.extraDirsHint": "支持填写 agy-sessions 根目录、单个槽位目录或 conversations 目录。",
      "setDlg.pricingLabel": "自定义模型单价 JSON（美元 / 1M tokens，可选）",
      "setDlg.pricingHint": "留空或 {} 使用内置默认参考价；可覆盖任意实际模型 ID。",
      "setDlg.cancel": "取消",
      "setDlg.save": "保存并重新扫描",

      // Status bar & worker messages
      "statusBar.emptyText": "AGY · 今日暂无请求",
      "statusBar.emptyTooltip": "Antigravity 本地统计 · 已监控 {slots} 个 Orca {slotUnit} · 点击打开面板",
      "statusBar.latencyPart": "首/总 {ttft}/{total}s",
      "statusBar.cachePart": "缓存 {hit}",
      "statusBar.tipModel": "模型: {requested} ({actual})",
      "statusBar.tipSource": "来源: {agent}{slotTag}",
      "statusBar.tipSpeed": "输出速度: {speed}",
      "statusBar.tipLatency": "首字耗时: {ttft}s · 总耗时: {total}s",
      "statusBar.tipCache": "缓存命中率: {hit}",
      "statusBar.tipCost": "今日估算费用: {cost}",
      "statusBar.tipToday": "今日累计: {calls} {callUnit} · {tokens} tokens",
      "statusBar.errorText": "AGY · 读取异常",
      "statusBar.errorTooltip": "读取本地 Antigravity 会话失败",

      // Errors
      "error.bridgeUnavailable": "Orca 插件通信通道不可用",
      "error.readFailed": "读取 Antigravity 本地会话数据失败",
      "error.exportFailed": "导出失败: {message}",
      "error.saveFailed": "保存失败",
      "error.initFailed": "初始化插件配置失败",
      "error.customPricingMustBeObject": "customPricing 必须是 JSON 对象",
      "error.customPricingInvalid": "自定义价格 JSON 格式错误: {message}",

      // CSV headers
      "csv.time": "时间",
      "csv.agent": "AGENT",
      "csv.slot": "槽位",
      "csv.requestedModel": "请求模型",
      "csv.providerAccount": "供应商·账号",
      "csv.actualModel": "实际模型",
      "csv.inputUncached": "输入(未缓存)",
      "csv.cacheRead": "缓存读取",
      "csv.cacheWrite": "缓存写入",
      "csv.totalInput": "输入总计",
      "csv.output": "输出",
      "csv.thinkingOutput": "思考输出",
      "csv.cacheHitRate": "缓存命中率(%)",
      "csv.estCostUsd": "估算费用(USD)",
      "csv.ttftMs": "首字耗时(ms)",
      "csv.durationMs": "耗时(ms)",
      "csv.speed": "速度(tok/s)",
      "csv.status": "状态",
      "csv.error": "错误信息",
      "csv.sessionTitle": "会话标题",
      "csv.requestId": "请求ID"
    }
  };

  const CSV_HEADER_KEYS = [
    "csv.time",
    "csv.agent",
    "csv.slot",
    "csv.requestedModel",
    "csv.providerAccount",
    "csv.actualModel",
    "csv.inputUncached",
    "csv.cacheRead",
    "csv.cacheWrite",
    "csv.totalInput",
    "csv.output",
    "csv.thinkingOutput",
    "csv.cacheHitRate",
    "csv.estCostUsd",
    "csv.ttftMs",
    "csv.durationMs",
    "csv.speed",
    "csv.status",
    "csv.error",
    "csv.sessionTitle",
    "csv.requestId"
  ];

  function normalizeLanguageSetting(value) {
    if (typeof value !== "string") return DEFAULT_LOCALE;
    const trimmed = value.trim();
    if (VALID_LANGUAGE_SETTINGS.includes(trimmed)) return trimmed;
    if (/^zh(?:[-_]|$)/i.test(trimmed)) return "zh-CN";
    if (/^en(?:[-_]|$)/i.test(trimmed)) return "en";
    if (trimmed.toLowerCase() === "auto") return "auto";
    return DEFAULT_LOCALE;
  }

  function matchSupportedLocale(rawLocale) {
    if (typeof rawLocale !== "string") return DEFAULT_LOCALE;
    const cleaned = rawLocale.trim().split(".")[0].replace(/_/g, "-");
    if (!cleaned || /^c$/i.test(cleaned) || /^posix$/i.test(cleaned)) {
      return DEFAULT_LOCALE;
    }
    if (/^zh(?:-|$)/i.test(cleaned)) {
      return "zh-CN";
    }
    if (/^en(?:-|$)/i.test(cleaned)) {
      return "en";
    }
    return DEFAULT_LOCALE;
  }

  function detectSystemLocale(options = {}) {
    if (typeof options === "string") {
      return options;
    }
    if (options && typeof options.systemLocale === "string") {
      return options.systemLocale;
    }
    if (typeof navigator !== "undefined") {
      if (Array.isArray(navigator.languages) && navigator.languages.length > 0 && navigator.languages[0]) {
        return navigator.languages[0];
      }
      if (typeof navigator.language === "string" && navigator.language) {
        return navigator.language;
      }
    }
    const env = options && options.env ? options.env : (typeof process !== "undefined" ? process.env : null);
    if (env) {
      const envLocale = env.LC_ALL || env.LC_MESSAGES || env.LANG;
      if (typeof envLocale === "string" && envLocale.trim()) {
        const cleaned = envLocale.trim().split(".")[0];
        if (cleaned && !/^c$/i.test(cleaned) && !/^posix$/i.test(cleaned)) {
          return envLocale.trim();
        }
      }
    }
    try {
      const intlLocale = Intl.DateTimeFormat().resolvedOptions().locale;
      if (intlLocale) return intlLocale;
    } catch {
      // Ignore Intl errors in restricted environments
    }
    return DEFAULT_LOCALE;
  }

  function resolveLocale(setting, options) {
    if (typeof setting !== "string" || !setting.trim()) {
      return DEFAULT_LOCALE;
    }
    const trimmed = setting.trim();
    if (trimmed.toLowerCase() === "auto") {
      const detected = detectSystemLocale(options);
      return matchSupportedLocale(detected);
    }
    return matchSupportedLocale(trimmed);
  }

  function t(locale, key, params) {
    const resolved = SUPPORTED_LOCALES.includes(locale) ? locale : resolveLocale(locale);
    const dict = MESSAGES[resolved] || MESSAGES[DEFAULT_LOCALE];
    const template = Object.prototype.hasOwnProperty.call(dict, key)
      ? dict[key]
      : Object.prototype.hasOwnProperty.call(MESSAGES[DEFAULT_LOCALE], key)
        ? MESSAGES[DEFAULT_LOCALE][key]
        : key;
    if (!params || typeof params !== "object") {
      return template;
    }
    return template.replace(/\{([a-zA-Z0-9_]+)\}/g, (_, name) =>
      Object.prototype.hasOwnProperty.call(params, name) && params[name] !== undefined && params[name] !== null
        ? String(params[name])
        : ""
    );
  }

  function unit(locale, kind, count) {
    const suffix = Number(count) === 1 ? "one" : "other";
    return t(locale, `unit.${kind}.${suffix}`);
  }

  function createTranslator(settingOrLocale, options) {
    const locale = resolveLocale(settingOrLocale, options);
    const tr = (key, params) => t(locale, key, params);
    tr.locale = locale;
    tr.unit = (kind, count) => unit(locale, kind, count);
    return tr;
  }

  function getSourceLabel(sourceKind, localeOrSetting, options) {
    const locale = resolveLocale(localeOrSetting, options);
    const key = `source.${sourceKind}`;
    const dict = MESSAGES[locale] || MESSAGES[DEFAULT_LOCALE];
    if (Object.prototype.hasOwnProperty.call(dict, key)) {
      return dict[key];
    }
    return sourceKind;
  }

  function getCsvHeaders(localeOrSetting, options) {
    const locale = resolveLocale(localeOrSetting, options);
    return CSV_HEADER_KEYS.map((key) => t(locale, key));
  }

  if (typeof module === "object" && module.exports) {
    module.exports = {
      DEFAULT_LOCALE,
      SUPPORTED_LOCALES,
      VALID_LANGUAGE_SETTINGS,
      MESSAGES,
      CSV_HEADER_KEYS,
      normalizeLanguageSetting,
      detectSystemLocale,
      resolveLocale,
      t,
      unit,
      createTranslator,
      getSourceLabel,
      getCsvHeaders
    };
  }

  if (typeof globalThis !== "undefined") {
    globalThis.AgyI18n = {
      DEFAULT_LOCALE,
      SUPPORTED_LOCALES,
      VALID_LANGUAGE_SETTINGS,
      MESSAGES,
      CSV_HEADER_KEYS,
      normalizeLanguageSetting,
      detectSystemLocale,
      resolveLocale,
      t,
      unit,
      createTranslator,
      getSourceLabel,
      getCsvHeaders
    };
  }
})();
