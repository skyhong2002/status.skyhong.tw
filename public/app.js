const $ = (id) => document.getElementById(id);
const esc = (value) => String(value ?? '').replace(/[&<>"']/g, (character) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[character]);
const HOUR = 3_600_000;
const BINS = 48;
const BIN_MS = (24 * HOUR) / BINS;
const LIST_LIMIT = 8;
const ATTENTION_LIMIT = 5;
const POLL_MS = 60_000;

// ---------- storage (may be unavailable in private windows) ----------
const store = {
  get(key) { try { return localStorage.getItem(key); } catch { return null; } },
  set(key, value) { try { localStorage.setItem(key, value); } catch { /* per-visit only */ } },
};

// ---------- i18n ----------
// Traditional Chinese is the default; English is kept. Service names and the server's own
// detail text (HTTP reasons, error messages) are shown as reported.
const ZH = 'zh-Hant-TW';
const STRINGS = {
  [ZH]: {
    home: 'Sky Status 首頁', navLabel: '頁面區塊', themeToggle: '切換深淺色', summary: '狀態摘要',
    description: 'Sky Hong 各項產品、基礎設施與 AI 閘道的即時服務狀態。',
    navProducts: '產品', navInfra: '基礎設施', navJobs: '排程工作', navExpiry: '到期', navGateway: 'AI 閘道',
    loading: '載入中…', checking: '正在檢查所有系統', fetching: '正在取得目前的服務狀態。',
    sampleTime: '失敗取樣', failedInterval: '時段內曾失敗', sampleSpan: (age) => `失敗取樣跨度 ${age}`,
    tileShort: { public: '公開端點', docker: 'Docker', remote: '遠端', gateway: 'AI 閘道' },
    jobsOnTime: (ratio) => `${ratio} 項準時`, probePassed: '探測通過', probeRate: '探測通過數', probeGroup: (n, total) => `${n}/${total} 探測通過`,
    restricted: '存取受限', restrictedCount: (n) => `${n} 個端點存取受限`, allPassed: '所有檢查皆通過', passRate: '通過率',
    tlsBadge: '憑證過期', seeCheck: '查看檢查', recovered: '近 24 小時已恢復的服務', recoveryAction: '查看紀錄', previousFailure: '舊紀錄只保留時段，未記錄原因與確切中斷時間。',
    lastFailure: '最近一次異常', cause: '最後一次失敗', timeout: '連線逾時', dns: 'DNS 解析失敗', unreachable: '無法連線', content: '網頁內容不符',
    failedRun: (n) => `連續 ${n} 次檢查失敗`, nextPass: (at) => `下次檢查通過於 ${at}`, snapshotAt: (at) => `上次成功取得的資料 · ${at}`,
    quotaHigh: '額度接近上限', quotaFull: '額度已用盡', quotaCount: (n) => `${n} 項額度需留意`, expiredOn: (date) => `已於 ${date} 到期`,
    scale: (days) => `滿格 ${days} 天`, recentCheck: (time) => `上次 ${time}`, hostEvents: (n) => `同一主機的 ${n} 項檢查`,
    noExpiry: '憑證已過期，到期日期未確認。HTTPS 連線可能受阻。', rawNotice: '公告原文', slowLegend: '緩慢仍算通過',
    tlsRisk: '憑證已過期，可能無法透過 HTTPS 連線。', passed: '端點可用數', unknown: '未知', warning: '提醒',
    maintenanceUnknown: '目前異常與維護的關聯尚未確認。',
    checksPassed: (n) => `${n} 個公開端點皆可用`, slowPart: (n) => `${n} 個回應緩慢`,
    tlsTitle: 'HTTPS 憑證已過期', tlsSeparate: '探測通過不保證瀏覽器接受憑證。',
    lateCount: (n) => `${n} 項未按時回報`, overdue: (age) => `超過期限約 ${age}`, pastPeriod: (age) => `超過預定回報時間約 ${age}`,
    snapshot: '上次資料', jobIssue: '未收到回報', internalTitle: '維運檢查異常',
    noStart: '開始時間未知', affectedNames: '受影響的端點',
    failedCount: (n) => `${n} 故障`, fromBin: (time) => `首次異常落在 ${time}`,
    historyAction: '歷史紀錄', failedBins: (n) => `${n} 個異常時段`, missingBins: (n) => `${n} 個時段無資料`,
    lastKnown: (at) => `上次紀錄 · ${at}`, noHistory: '尚無歷史資料', pendingStats: '長期統計待確認',
    impact: (n, total) => `${total} 個公開端點中有 ${n} 個無法使用`,
    unknownChecks: (n) => `${n} 項未知`,
    affected: (n) => `${n} 個端點無法使用`, expand: '展開明細', fold: '收合明細',
    during: '維護期間暫停告警，監控照常進行。',
    skip: '跳至狀態摘要', top: '回頂端', retry: '重新整理', refreshing: '更新中…', synced: '已取得最新資料',
    staleTitle: '狀態資料過時', cachedTitle: '無法更新狀態',
    cached: '以下為上次取得的資料，每分鐘會自動重試。', delayed: (age) => `資料已有 ${age} 未更新，請以上次檢查時間為準。`,
    incomplete: '部分監控資料無法取得', collector: 'Docker 狀態暫時無法取得。', noMonitors: '暫無監控資料',
    missingDetail: '檢查已完成，尚無可顯示的監控項目。', attentionOnly: '有項目需要留意', ends: (date) => '預計結束時間 ' + date,
    availability: '可用率', history: '查看可用率與異常時段', gaps: '未記錄到故障或資料缺口。', fewer: '收合清單',
    issues: '查看待處理項目', lastIssues: '查看上次待處理項目', expiresSoon: '不到 24 小時',
    tilePublic: '公開端點', tileDocker: 'Docker 服務', tileRemote: '遠端檢查', tileGateway: 'AI 閘道',
    attentionEyebrow: '待處理', attentionTitle: '需要注意',
    productsEyebrow: '外部探測', productsTitle: '產品與服務',
    legendUp: '探測通過', legendDown: '探測失敗', legendNone: '無資料', legendNote: '過去 24 小時，每格 30 分鐘',
    infraEyebrow: '執行環境', infraTitle: '基礎設施', infraMeta: '唯讀代理程式 · 每分鐘更新',
    dockerTitle: 'Docker 服務', remoteKicker: '遠端代理程式', remoteTitle: '遠端檢查',
    jobsEyebrow: '失聯偵測', jobsTitle: '排程工作', jobsMeta: '未按時回報即視為事件',
    heartbeatKicker: 'Cron · n8n · 備份', heartbeatTitle: '排程工作回報', deliveryTitle: '告警送達',
    expiryEyebrow: '到期監控', expiryTitle: '憑證與網域', expiryMeta: 'TLS 每 6 小時檢查 · WHOIS / RDAP',
    certTitle: 'TLS 憑證', domainKicker: '註冊', domainTitle: '網域到期',
    gatewayTitle: 'AI 閘道', gatewayPlan: 'Codex 訂閱', usageTitle: '用量額度',
    footer: '每分鐘檢查一次 · 閘道用量每 5 分鐘讀取一次。', metrics: '指標', badge: '徽章', source: '原始碼',
    langButton: '中文', langSwitch: '切換為繁體中文',
    // time
    justNow: '剛剛', never: '從未', minutesAgo: (n) => `${n} 分鐘前`, hoursAgo: (n) => `${n} 小時前`, daysAgo: (n) => `${n} 天前`,
    inDays: (d, h) => `${d} 天 ${h} 小時後`, inHours: (h) => `${h} 小時後`, inMinutes: (m) => `${m} 分鐘後`,
    durMinutes: (m) => `${m} 分鐘`, durHours: (h, m) => (m ? `${h} 小時 ${m} 分` : `${h} 小時`),
    sinceOver24h: '過去 24 小時每格皆有失敗',
    updated: (ago) => `${ago}更新`, checked: (ago) => `${ago}檢查`,
    // hero
    pendingTitle: '等待首次檢查', pendingDetail: '監控剛啟動，結果將在一分鐘內出現。',
    okTitle: '所有系統運作正常', okDetail: '所有監控中的產品、執行環境、排程工作與閘道皆正常回應。',
    warnTitle: '部分效能降級', majorTitle: '重大服務中斷', partialTitle: '部分服務中斷',
    maintenanceTitle: '維護進行中',
    offlineTitle: '無法取得狀態資料', offlineDetail: '無法取得最新狀態，每分鐘會自動重試。',
    warnExpiry: (n) => `${n} 項到期提醒`, warnDelivery: (n) => `${n} 項告警送達未確認`,
    list: (items) => items.join('、'),
    // tiles & counts
    slowCount: (n) => `${n} 緩慢`, groupAvailable: (up, total) => `${up}/${total} 可用`, activeCount: (n) => `${n} 組事件`,
    showMore: (n) => `顯示其餘 ${n} 項`,
    groupNames: (names, n) => (n <= 2 ? names.join('、') : `${names.slice(0, 2).join('、')} 等 ${n} 項`),
    // empty
    notChecked: '尚未檢查。', noTargets: '尚未設定公開端點。', noDocker: '沒有 Docker 資料。', noRemote: '沒有遠端代理程式資料。',
    noHeartbeats: '尚未設定心跳。', noDelivery: '沒有告警送達資料。', noCerts: '尚無憑證資料。', noDomains: '尚無網域資料。',
    noGateway: '尚無閘道資料。', noUsage: '未回報用量額度。',
    // bars & metrics
    historyLabel: '24 小時狀態紀錄', barUp: '全部檢查通過', barDown: '至少一次檢查失敗', barNone: '無資料',
    response: '回應時間', noResponse: '無回應', days: (n) => `${n} 天`, observedDays: (n) => `已觀測 ${n} 天`, hours24: '24 小時',
    windowTip: (pct, seen, total) => `${pct}（已觀測 ${seen}/${total} 天）`,
    // states
    operational: '正常', degraded: '緩慢', unavailable: '無法使用', running: '執行中', stopped: '已停止', down: '故障',
    onTime: '準時', late: '逾時未回報', verified: '已確認', unverified: '未確認', off: '關閉', serving: '服務中',
    mapped: '已對應', paused: '已暫停', missing: '缺少', drift: '不一致', stale: '過時', relogin: '需重新登入', expired: '已過期',
    usedUp: '已用完', valid: '有效', invalid: '無效', answered: '已回應', failed: '失敗',
    // tags & rows
    tagSwarm: 'swarm', tagContainer: '容器', tagHost: '主機', tagListener: '監聽', tagAlias: '別名', tagMirror: '鏡像', tagLogin: '登入',
    every: (n, unit) => `每 ${n} ${unit === 'd' ? '天' : unit === 'h' ? '小時' : '分鐘'}`,
    successEventOnly: (h) => `僅成功事件時效 · 截止 ${h} 小時，非 RPO 保證；整體另見備份可靠性`,
    agentSilent: (ago) => `代理程式未回報 · 上次回報 ${ago}`,
    used: (n) => `已使用 ${n}%`, daysRemaining: (n) => `剩餘 ${n} 天`, unknownDays: '不明',
    certificate: '憑證', validUntil: (date) => `有效至 ${date}`, checkFailed: '檢查失敗', expires: (date) => `到期日 ${date}`, expiryUnpublished: '未公開到期日',
    webhookMissing: '未設定 Webhook', lastFailed: (err) => `上次傳送失敗 · ${err}`, verifiedAt: (date) => `已於 ${date} 確認`, notVerified: '尚未確認送達',
    incidentAlerts: '事件告警', alerts: (id) => `${id} 告警`,
    // gateway
    notMonitored: '未監控', disabledInHosts: '已在 hosts.json 停用', over24h: (pct) => `24 小時 ${pct}`,
    accountHidden: '帳號已隱藏', refreshed: (ago) => `${ago}更新`, codexCredential: 'Codex 憑證', inferenceProbe: '推論探測', every30: '每 30 分鐘',
    hostTelemetry: '主機遙測', agentLast: (agent, ago) => `${agent} 代理程式上次回報：${ago}`, agentNever: (agent) => `${agent} 代理程式尚未回報`,
    gatewayTotal: '全部檢查', gatewayShared: '共享檢查', gatewayGap: '未對應主機的差額', gatewayDifference: '總數差額', gatewayUnattributed: '歸屬未確認', gatewayCheckCount: (n) => `${n} 項`,
    gatewayHostCount: (up, total) => `檢查 ${up}/${total}`, gatewayShowChecks: (n) => `查看全部 ${n} 項檢查`, gatewayHideChecks: '收合檢查清單',
    gatewaySum: (hosts, shared, total) => `主機檢查 ${hosts} 項 + 共享檢查 ${shared} 項 = 全部 ${total} 項。${shared ? '訂閱用量、上游模型等共享檢查只計一次。' : ''}`,
    gatewayNoIds: (hosts, shared, total) => {
      const gap = Math.abs(total - hosts - shared);
      return `全部清單 ${total} 項，主機合計 ${hosts} 項${shared ? `、共享 ${shared} 項` : ''}${gap ? `，相差 ${gap} 項` : ''}。主機檢查未附識別碼，${gap ? '無法確認差額來源' : '因此不逐項對應主機'}。`;
    },
    gatewayGapShow: '差額說明', gatewayGapHide: '收合說明',
    gatewayGapNote: (hosts, shared, total) => `差額 ${total - hosts - shared} 項，是全部清單 ${total} 項減去主機合計 ${hosts} 項${shared ? `與共享 ${shared} 項` : ''}的結果。缺少識別碼，只能得知數量，無法判斷這些檢查是否未歸屬、是否為共享檢查。差額本身也不代表檢查失敗。`,
    gatewayMismatch: '主機檢查與全部清單無法完全對應。無法判定的項目列為「歸屬未確認」。',
    gatewayUncounted: (hosts) => `${hosts} 的主機遙測中斷，部分由代理程式回報的檢查暫不計入總數。`,
    hostDrift: '設定不一致',
    policy: (rev) => `政策 ${rev}`, policyUnknown: '政策未知', hostCount: (n) => `${n} 台主機`, onePerHost: '每台主機一個閘道',
    resets: (date, until) => `${date} 重置 · ${until}`, resetDue: (date) => `原訂 ${date} 重置 · 等待新讀數`,
    usageRead: (ago) => `${ago}讀取。`, usageNever: '尚未讀取用量。', telemetryStale: '遙測資料過時 · ', limitReached: '來源回報此帳號已達用量上限，未標明是哪個視窗。',
    gatewayFailing: (n) => `未通過 ${n} 項`, gatewayWatch: (n) => `需留意 ${n} 項`, quotaWatch: '需留意',
    gatewayScopeOnly: (group, n) => `只顯示「${group}」${n} 項`, gatewayScopeAll: (n) => `目前顯示全部 ${n} 項`,
    gatewayShowAll: (n) => `顯示全部 ${n} 項`, gatewayShowGroup: (group) => `只看「${group}」`,
    quotaLimited: '帳號已達上限',
    quotaCheckNote: '單一視窗用量達 90% 或帳號達上限時提醒，服務仍可能正常回應。',
    usageSourceShow: '此讀數的剩餘額度與來源', usageSourceHide: '收合剩餘額度與來源', windowLeftTitle: '讀取時的剩餘額度', windowLeft: (window, n) => `${window} ${n}%`,
    usageTop: (window, n) => `${window} 已使用 ${n}%`, usageHighest: '最高', usagePrevious: '上次讀數',
    usageScope: '用量來自 codex app-server 目前登入的單一帳號，未指明對應的主機登入。',
    windowUnstated: '時間窗未標明', loginSummary: '登入已使用', loginLeft: (n) => `剩餘 ${n}%`, loginUnknown: '未知', loginMore: (n) => `等 ${n} 個`, loginState: (n, state) => `${n} 個${state}`,
    loginScope: (n, mirrors) => `本主機 ${n} 個${mirrors === n ? '鏡像' : mirrors ? '登入與鏡像' : '登入'}分別回報`,
    loginQuotaTitle: '主機卡片的登入已使用比例', loginQuotaSource: '各主機分別回報每個登入的剩餘額度，未標明時間窗。已使用比例為 100% 減去剩餘額度，展開登入清單可看原回報數字。',
    windowQuotaTitle: '已使用比例的來源', windowQuotaSource: '讀自 codex app-server 目前登入的帳號，不消耗額度。',
    windowAccountMatch: '這個帳號符合閘道已啟用的某個登入，但資料未標明是哪一個。', windowAccountMismatch: '這個帳號與閘道已啟用的登入不符。', windowAccountUnknown: '目前無法確認這個帳號是否為閘道的登入。',
    quotaCompare: '用量視窗與登入讀數來源不同，不能互換或相加。',
    weeklyWindow: '每週額度', dayWindow: (n) => `${n} 天額度`, hourWindow: (n) => `${n} 小時額度`, minuteWindow: (n) => `${n} 分鐘額度`,
    // attention
    agentOffline: (host) => `${host} · 代理程式離線`, agentOfflineDetail: (ago, n) => `${ago}起無回報；${n} 個監控項目狀態不明`,
    tlsCert: (host) => `${host}（TLS 憑證）`, domainReg: (domain) => `${domain}（網域註冊）`, expiresIn: (n) => `${n} 天後到期`,
    incidentDelivery: '事件告警送達', alertDelivery: (id) => `${id} 告警送達`, deliveryUnverified: '尚未確認送達',
    slowFallback: '回應緩慢', needsReview: '需要檢查',
  },
  en: {
    home: 'Sky Status home', navLabel: 'Dashboard sections', themeToggle: 'Toggle colour theme', summary: 'Status summary',
    description: "Live service, infrastructure, and AI gateway status for Sky Hong's projects.",
    navProducts: 'Products', navInfra: 'Infrastructure', navJobs: 'Jobs', navExpiry: 'Expiry', navGateway: 'AI gateway',
    loading: 'Loading…', checking: 'Checking systems', fetching: 'Retrieving the latest status.',
    sampleTime: 'Failed samples', failedInterval: 'Failure recorded within', sampleSpan: (age) => `Failed samples span ${age}`,
    tileShort: { public: 'Public', docker: 'Docker', remote: 'Remote', gateway: 'Gateway' },
    jobsOnTime: (ratio) => `${ratio} jobs on time`, probePassed: 'Probe passed', probeRate: 'Probes passed', probeGroup: (n, total) => `${n}/${total} probes passed`,
    restricted: 'Restricted', restrictedCount: (n) => `${n} endpoint${n === 1 ? '' : 's'} with restricted access`, allPassed: 'All checks passed', passRate: 'Pass rate',
    tlsBadge: 'TLS expired', seeCheck: 'View check', recovered: 'Recovered in the last 24 h', recoveryAction: 'View history', previousFailure: 'Only intervals were saved. Cause and exact downtime are unavailable.',
    lastFailure: 'Latest incident', cause: 'Last failed check', timeout: 'Timed out', dns: 'DNS resolution failed', unreachable: 'Unreachable', content: 'Content check failed',
    failedRun: (n) => n === 1 ? '1 failed check' : `${n} consecutive failed checks`, nextPass: (at) => `Next passing check at ${at}`, snapshotAt: (at) => `Last successful snapshot · ${at}`,
    quotaHigh: 'Near quota limit', quotaFull: 'Quota exhausted', quotaCount: (n) => `${n} quota${n === 1 ? '' : 's'} to watch`, expiredOn: (date) => `Expired on ${date}`,
    scale: (days) => `Full scale · ${days} days`, recentCheck: (time) => `Last ${time}`, hostEvents: (n) => `${n} checks on this host`,
    noExpiry: 'Certificate expired. Date unconfirmed. This may block HTTPS access.', rawNotice: 'Original notice', slowLegend: 'Slow probes still pass',
    tlsRisk: 'An expired certificate may block HTTPS access.', passed: 'Available endpoints', unknown: 'Unknown', warning: 'Warning',
    maintenanceUnknown: 'It is unclear whether these issues are related to maintenance.',
    checksPassed: (n) => n === 1 ? '1 public endpoint available' : `All ${n} public endpoints available`, slowPart: (n) => `${n} responding slowly`,
    tlsTitle: 'HTTPS certificate expired', tlsSeparate: 'A passing probe does not guarantee browser access.',
    lateCount: (n) => `${n} missed check-in${n === 1 ? '' : 's'}`, overdue: (age) => `About ${age} overdue`, pastPeriod: (age) => `About ${age} past the scheduled check-in`,
    snapshot: 'Last known', jobIssue: 'Check-in missing', internalTitle: 'Operations issue',
    noStart: 'Start unknown', affectedNames: 'Affected endpoints',
    failedCount: (n) => `${n} down`, fromBin: (time) => `First issue · ${time}`,
    historyAction: 'History', failedBins: (n) => `${n} affected interval${n === 1 ? '' : 's'}`, missingBins: (n) => `${n} interval${n === 1 ? '' : 's'} without data`,
    lastKnown: (at) => `Last known · ${at}`, noHistory: 'No history yet', pendingStats: 'Long-term data unconfirmed',
    impact: (n, total) => `${n} of ${total} public endpoints unavailable`,
    unknownChecks: (n) => `${n} unknown`,
    affected: (n) => `${n} endpoints unavailable`, expand: 'Show details', fold: 'Hide details',
    during: 'Alerts are paused. Monitoring continues during maintenance.',
    skip: 'Skip to status', top: 'Back to top', retry: 'Refresh', refreshing: 'Updating…', synced: 'Status refreshed',
    staleTitle: 'Status data out of date', cachedTitle: 'Unable to refresh status',
    cached: 'Showing the last snapshot. Retrying every minute.', delayed: (age) => `The last check was ${age} ago. Results may have changed.`,
    incomplete: 'Some monitoring data is unavailable', collector: 'Docker status is temporarily unavailable.', noMonitors: 'No monitoring data',
    missingDetail: 'The check finished with no monitors to display.', attentionOnly: 'Items need attention', ends: (date) => 'Scheduled end: ' + date,
    availability: 'Uptime', history: 'View uptime and affected intervals', gaps: 'No recorded failures or gaps.', fewer: 'Show fewer',
    issues: 'Review active issues', lastIssues: 'Last known issues', expiresSoon: 'Under 24 h',
    tilePublic: 'Public endpoints', tileDocker: 'Docker services', tileRemote: 'Remote checks', tileGateway: 'AI gateway',
    attentionEyebrow: 'Attention', attentionTitle: 'Needs attention',
    productsEyebrow: 'External probes', productsTitle: 'Products and services',
    legendUp: 'Probe passed', legendDown: 'Probe failed', legendNone: 'No data', legendNote: 'Last 24 h, 30 min per bar',
    infraEyebrow: 'Runtime', infraTitle: 'Infrastructure', infraMeta: 'Read-only agents · refreshed every minute',
    dockerTitle: 'Docker services', remoteKicker: 'Remote agents', remoteTitle: 'Remote checks',
    jobsEyebrow: "Dead-man's switch", jobsTitle: 'Scheduled jobs', jobsMeta: 'A missed check-in triggers an incident',
    heartbeatKicker: 'Cron · n8n · backups', heartbeatTitle: 'Job heartbeats', deliveryTitle: 'Alert delivery',
    expiryEyebrow: 'Expiry watch', expiryTitle: 'Certificates and domains', expiryMeta: 'TLS checked every 6 h · WHOIS / RDAP',
    certTitle: 'TLS certificates', domainKicker: 'Registration', domainTitle: 'Domain expiry',
    gatewayTitle: 'AI gateway', gatewayPlan: 'Codex subscription', usageTitle: 'Usage windows',
    footer: 'Checks refresh every minute · gateway usage every 5 minutes.', metrics: 'Metrics', badge: 'Badge', source: 'Source',
    langButton: 'EN', langSwitch: 'Switch to English',
    justNow: 'just now', never: 'never', minutesAgo: (n) => `${n} min ago`, hoursAgo: (n) => `${n} h ago`, daysAgo: (n) => `${n} d ago`,
    inDays: (d, h) => `in ${d} d ${h} h`, inHours: (h) => `in ${h} h`, inMinutes: (m) => `in ${m} min`,
    durMinutes: (m) => `${m} min`, durHours: (h, m) => (m ? `${h} h ${m} min` : `${h} h`),
    sinceOver24h: 'Failures in every interval over 24 h',
    updated: (ago) => `Updated ${ago}`, checked: (ago) => `Checked ${ago}`,
    pendingTitle: 'Waiting for first checks', pendingDetail: 'Monitoring just started; results appear within a minute.',
    okTitle: 'All systems operational', okDetail: 'Every monitored product, runtime, job and gateway is responding normally.',
    warnTitle: 'Degraded performance', majorTitle: 'Major outage', partialTitle: 'Partial outage',
    maintenanceTitle: 'Scheduled maintenance in progress',
    offlineTitle: 'Status data unavailable', offlineDetail: 'The dashboard could not retrieve the latest snapshot. It will retry every minute.',
    warnExpiry: (n) => `${n} expiry alert${n === 1 ? '' : 's'}`, warnDelivery: (n) => `${n} alert delivery unverified`,
    list: (items) => items.join(', '),
    slowCount: (n) => `${n} slow`, groupAvailable: (up, total) => `${up}/${total} available`, activeCount: (n) => `${n} issue group${n === 1 ? '' : 's'}`,
    showMore: (n) => `Show ${n} more`,
    groupNames: (names, n) => (n <= 2 ? names.join(' and ') : `${names.slice(0, 2).join(', ')} and ${n - 2} more`),
    notChecked: 'Not checked yet.', noTargets: 'No public targets configured.', noDocker: 'No Docker data.', noRemote: 'No remote agent data.',
    noHeartbeats: 'No heartbeats configured.', noDelivery: 'No alert delivery data.', noCerts: 'No certificate data yet.', noDomains: 'No domain data yet.',
    noGateway: 'No gateway data yet.', noUsage: 'No usage windows reported.',
    historyLabel: '24 hour status history', barUp: 'All checks passed', barDown: 'At least one check failed', barNone: 'No data',
    response: 'response', noResponse: 'no response', days: (n) => `${n} d`, observedDays: (n) => `${n} d observed`, hours24: '24 h',
    windowTip: (pct, seen, total) => `${pct} (${seen}/${total} d observed)`,
    operational: 'Operational', degraded: 'Degraded', unavailable: 'Unavailable', running: 'Running', stopped: 'Stopped', down: 'Down',
    onTime: 'On time', late: 'Late', verified: 'Verified', unverified: 'Unverified', off: 'Off', serving: 'Serving',
    mapped: 'Mapped', paused: 'Paused', missing: 'Missing', drift: 'Drift', stale: 'Stale', relogin: 'Re-login', expired: 'Expired',
    usedUp: 'Used up', valid: 'Valid', invalid: 'Invalid', answered: 'Answered', failed: 'Failed',
    tagSwarm: 'swarm', tagContainer: 'container', tagHost: 'host', tagListener: 'listener', tagAlias: 'alias', tagMirror: 'mirror', tagLogin: 'login',
    every: (n, unit) => `every ${n} ${unit === 'd' ? 'd' : unit === 'h' ? 'h' : 'min'}`,
    successEventOnly: (h) => `Success event age only · ${h}h deadline, not an RPO guarantee; see backup reliability`,
    agentSilent: (ago) => `Agent has not checked in · last report ${ago}`,
    used: (n) => `${n}% used`, daysRemaining: (n) => `${n} days remaining`, unknownDays: 'n/a',
    certificate: 'certificate', validUntil: (date) => `until ${date}`, checkFailed: 'check failed', expires: (date) => `expires ${date}`, expiryUnpublished: 'expiry not published',
    webhookMissing: 'Webhook not configured', lastFailed: (err) => `Last attempt failed · ${err}`, verifiedAt: (date) => `Verified ${date}`, notVerified: 'Delivery not verified',
    incidentAlerts: 'Incident alerts', alerts: (id) => `${id} alerts`,
    notMonitored: 'Not monitored', disabledInHosts: 'Disabled in hosts.json', over24h: (pct) => `${pct} over 24 h`,
    accountHidden: 'account hidden', refreshed: (ago) => `refreshed ${ago}`, codexCredential: 'Codex credential', inferenceProbe: 'Inference probe', every30: 'every 30 min',
    hostTelemetry: 'Host telemetry', agentLast: (agent, ago) => `${agent} agent last reported ${ago}`, agentNever: (agent) => `${agent} agent has not reported`,
    gatewayTotal: 'All checks', gatewayShared: 'Shared checks', gatewayGap: 'Not matched to a host', gatewayDifference: 'Count difference', gatewayUnattributed: 'Host not confirmed', gatewayCheckCount: (n) => `${n} ${Math.abs(n) === 1 ? 'check' : 'checks'}`,
    gatewayHostCount: (up, total) => `${up}/${total} checks`, gatewayShowChecks: (n) => (n === 1 ? 'Show the only check' : `Show all ${n} checks`), gatewayHideChecks: 'Hide checks',
    gatewaySum: (hosts, shared, total) => `${hosts} host + ${shared} shared = ${total} in total.${shared ? ' Shared checks such as usage and upstream availability count once across hosts.' : ''}`,
    gatewayNoIds: (hosts, shared, total) => {
      const gap = Math.abs(total - hosts - shared);
      return `${total} in the full list. Hosts add up to ${hosts}${shared ? `, shared to ${shared}` : ''}${gap ? `, leaving a difference of ${gap}` : ''}. Host checks come without identifiers, so ${gap ? 'the source of the difference cannot be confirmed' : 'they are not matched one by one'}.`;
    },
    gatewayGapShow: 'About the difference', gatewayGapHide: 'Hide explanation',
    gatewayGapNote: (hosts, shared, total) => `The difference of ${total - hosts - shared} is the full list (${total}) minus the host total (${hosts})${shared ? ` and shared checks (${shared})` : ''}. Without identifiers only the count is known, not whether those checks lack a host or are shared. The difference itself is not a failed check.`,
    gatewayMismatch: 'Host checks and the full list do not fully match. Anything undetermined is listed as “Host not confirmed”.',
    gatewayUncounted: (hosts) => `Host telemetry is down for ${hosts}. Some agent-reported checks are left out of the total for now.`,
    hostDrift: 'Config drift',
    policy: (rev) => `Policy ${rev}`, policyUnknown: 'Policy unknown', hostCount: (n) => `${n} ${n === 1 ? 'host' : 'hosts'}`, onePerHost: 'one gateway per host',
    resets: (date, until) => `Resets ${date} · ${until}`, resetDue: (date) => `Reset was due ${date} · awaiting a new reading`,
    usageRead: (ago) => `Read ${ago}.`, usageNever: 'Usage has not been read yet.', telemetryStale: 'Telemetry stale · ', limitReached: 'The source reports that this account has reached its usage limit, without saying which window.',
    gatewayFailing: (n) => `${n} ${n === 1 ? 'check' : 'checks'} not passing`, gatewayWatch: (n) => `${n} to watch`, quotaWatch: 'Worth watching',
    gatewayScopeOnly: (group, n) => `Showing only “${group}” (${n})`, gatewayScopeAll: (n) => `Showing all ${n} checks`,
    gatewayShowAll: (n) => `Show all ${n} checks`, gatewayShowGroup: (group) => `Show only “${group}”`,
    quotaLimited: 'Account limit reached',
    quotaCheckNote: 'Flagged when a window is at least 90% used or the account reaches its limit. The service may still respond normally.',
    usageSourceShow: 'Quota left in this reading and its source', usageSourceHide: 'Hide quota left and source', windowLeftTitle: 'Quota left when read', windowLeft: (window, n) => `${window} ${n}%`,
    usageTop: (window, n) => `${window} ${n}% used`, usageHighest: 'Highest', usagePrevious: 'Last reading',
    usageScope: 'Usage covers the account signed in to the codex app-server. No specific host login is identified.',
    windowUnstated: 'Window not stated', loginSummary: 'Login quota used', loginLeft: (n) => `${n}% left`, loginUnknown: 'unknown', loginMore: (n) => `(${n} in total)`, loginState: (n, state) => `${n} ${state.toLowerCase()}`,
    loginScope: (n, mirrors) => `${n} ${mirrors === n ? 'mirror' : mirrors ? 'logins and mirror' : 'login'}${n === 1 ? '' : 's'} on this host, reported separately`,
    loginQuotaTitle: 'Login quota used on the host cards', loginQuotaSource: 'Each host reports the quota left per login, without stating a window. The used share is 100% minus that figure; open a login list for the number as reported.',
    windowQuotaTitle: 'Source of the usage figures', windowQuotaSource: 'Read from the account signed in to the codex app-server, without spending quota.',
    windowAccountMatch: 'That account matches an enabled gateway login, but the data does not say which one.', windowAccountMismatch: 'That account does not match any enabled gateway login.', windowAccountUnknown: 'Whether that account is a gateway login cannot be confirmed right now.',
    quotaCompare: 'Usage windows and login readings come from different sources, so their percentages cannot be combined or converted.',
    weeklyWindow: 'Weekly window', dayWindow: (n) => `${n}-day window`, hourWindow: (n) => `${n}-hour window`, minuteWindow: (n) => `${n}-minute window`,
    agentOffline: (host) => `${host} · agent offline`, agentOfflineDetail: (ago, n) => `Last report ${ago}; ${n} monitored items unknown`,
    tlsCert: (host) => `${host} (TLS certificate)`, domainReg: (domain) => `${domain} (domain registration)`, expiresIn: (n) => `Expires in ${n} days`,
    incidentDelivery: 'Incident alert delivery', alertDelivery: (id) => `${id} alert delivery`, deliveryUnverified: 'Delivery has not been verified',
    slowFallback: 'Degraded', needsReview: 'Needs review',
  },
};

const LANG_KEY = 'sky-status-lang';
const storedLang = store.get(LANG_KEY);
// A choice made with the toggle wins; otherwise the server picked <html lang> from Accept-Language.
let lang = storedLang === 'en' || storedLang === ZH ? storedLang : (document.documentElement.lang === 'en' ? 'en' : ZH);
const t = (key, ...args) => {
  const value = STRINGS[lang][key] ?? STRINGS.en[key] ?? key;
  return typeof value === 'function' ? value(...args) : value;
};
const locale = () => (lang === 'en' ? 'en' : 'zh-TW');
const number = (value) => new Intl.NumberFormat(locale()).format(Number(value || 0));
const timeOfDay = (at) => new Date(at).toLocaleTimeString(locale(), { hour: '2-digit', minute: '2-digit', hour12: false });
const dateTime = (at) => new Date(at).toLocaleString(locale(), {
  month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});
const localTimes = (text) => String(text || '').replace(/\d{4}-\d\d-\d\dT[\d:.]+Z/g, (stamp) => dateTime(stamp));

function applyStaticText() {
  document.documentElement.lang = lang;
  for (const element of document.querySelectorAll('[data-i18n]')) element.textContent = t(element.dataset.i18n);
  for (const element of document.querySelectorAll('[data-i18n-aria]')) element.setAttribute('aria-label', t(element.dataset.i18nAria));
  for (const element of document.querySelectorAll('[data-i18n-title]')) element.title = t(element.dataset.i18nTitle);
  document.querySelector('meta[name="description"]')?.setAttribute('content', t('description'));
  // The toggle names the *other* language, in that language.
  const other = lang === 'en' ? ZH : 'en';
  const button = $('lang-toggle');
  button.textContent = STRINGS[other].langButton;
  button.lang = other;
  button.setAttribute('aria-label', STRINGS[other].langSwitch);
  button.title = STRINGS[other].langSwitch;
}

// ---------- theme ----------
const theme = {
  key: 'sky-status-theme',
  resolve() {
    const stored = store.get(this.key);
    return stored === 'light' || stored === 'dark' ? stored : (matchMedia('(prefers-color-scheme: dark)').matches ? 'dark' : 'light');
  },
  apply(value) { document.documentElement.dataset.theme = value; },
  toggle() {
    const next = document.documentElement.dataset.theme === 'dark' ? 'light' : 'dark';
    store.set(this.key, next);
    this.apply(next);
  },
};
theme.apply(theme.resolve());
matchMedia('(prefers-color-scheme: dark)').addEventListener('change', () => theme.apply(theme.resolve()));
$('theme-toggle').addEventListener('click', () => theme.toggle());

// ---------- time helpers ----------
function ago(at) {
  const ms = Date.now() - Date.parse(at || '');
  if (!Number.isFinite(ms)) return t('never');
  const seconds = Math.max(0, Math.round(ms / 1000));
  if (seconds < 45) return t('justNow');
  const minutes = Math.round(seconds / 60);
  if (minutes < 60) return t('minutesAgo', minutes);
  const hours = Math.round(minutes / 60);
  return hours < 48 ? t('hoursAgo', hours) : t('daysAgo', Math.round(hours / 24));
}

function until(at) {
  const ms = Date.parse(at || '') - Date.now();
  if (!Number.isFinite(ms)) return '';
  const hours = Math.max(0, ms / HOUR);
  return hours >= 24 ? t('inDays', Math.floor(hours / 24), Math.round(hours % 24)) : hours >= 1 ? t('inHours', hours.toFixed(1)) : t('inMinutes', Math.max(1, Math.round(hours * 60)));
}

function duration(ms) {
  const minutes = Math.max(1, Math.round(ms / 60_000));
  return minutes < 60 ? t('durMinutes', minutes) : t('durHours', Math.floor(minutes / 60), minutes % 60);
}

function pct(value) {
  if (value == null) return '—';
  // Never round a window with any downtime up to 100%.
  return value >= 100 ? '100%' : `${(Math.floor(value * 100) / 100).toFixed(2)}%`;
}

// ---------- status helpers ----------
// One state vocabulary for colour: ok / warn / down / off. The label says what kind of OK.
const STATE_CLASS = { ok: '', warn: 'warn', down: 'down', off: 'off' };
const toState = (up) => (up === null ? 'off' : up === 'warn' ? 'warn' : up ? 'ok' : 'down');

function pill(state, label) {
  return `<span class="pill ${STATE_CLASS[state] ?? ''}">${esc(label)}</span>`;
}

function remoteItems(agents, anchor) {
  return Object.entries(agents || {}).flatMap(([id, agent]) => {
    // Cached data must not manufacture a new outage when the browser goes offline.
    const fresh = anchor - Date.parse(agent.receivedAt) < 180_000;
    return (agent.items || []).map((item) => ({
      ...item,
      id: `${id}:${item.id}`,
      agentId: id,
      host: agent.host || id,
      fresh,
      receivedAt: agent.receivedAt,
      up: Boolean(fresh && item.up),
      detail: fresh ? item.detail : t('agentSilent', ago(agent.receivedAt)),
    }));
  });
}

// Keep disclosure state across language changes and polling.
const expandedLists = new Set();
document.addEventListener('click', (event) => {
  const button = event.target.closest('button.more');
  if (!button) return;
  const list = button.parentElement;
  const expanded = !expandedLists.has(list.id);
  setListExpanded(list, expanded);
  const extra = list.querySelectorAll('[data-extra]');
  // The button moves down the page on expansion. Start reading at the new rows.
  if (expanded) {
    const first = extra[0].querySelector('summary') || extra[0];
    if (!first.matches('summary, a')) first.tabIndex = -1;
    first.focus({ preventScroll: true });
    extra[0].scrollIntoView({ block: 'nearest' });
  } else button.scrollIntoView({ block: 'nearest' });
});

function setListExpanded(list, expanded) {
  if (expanded) expandedLists.add(list.id); else expandedLists.delete(list.id);
  const extra = list.querySelectorAll('[data-extra]');
  for (const item of extra) item.hidden = !expanded;
  const button = list.querySelector('button.more');
  button.setAttribute('aria-expanded', String(expanded));
  button.textContent = expanded ? t('fewer') : t('showMore', extra.length);
}

function collapse(id, items, limit) {
  if (items.length <= limit + 1) return items.join('');
  const expanded = expandedLists.has(id);
  const extra = items.slice(limit).map((item) => item.replace('class="', `data-extra ${expanded ? '' : 'hidden '}class="`));
  return items.slice(0, limit).join('') + extra.join('') +
    `<button class="more" type="button" aria-expanded="${expanded}">${esc(expanded ? t('fewer') : t('showMore', extra.length))}</button>`;
}

function renderList(id, rows, emptyText) {
  const list = $(id);
  list.innerHTML = rows.length ? collapse(id, rows, LIST_LIMIT) : `<div class="empty">${esc(emptyText)}</div>`;
}

// ---------- 24h history ----------
function historyFor(id, history) {
  const entry = history?.[id];
  if (!entry) return { bars: new Array(BINS).fill('empty'), uptime: null };
  const bars = entry.bars.split('').map((state) => (state === '2' ? 'down' : state === '1' ? 'up' : 'empty'));
  return { bars, uptime: entry.uptime };
}

// Start of the current failing run, from the 30-minute bins (anchored at the server's check time).
function failingSince(id, history, anchor) {
  const bars = history?.[id]?.bars;
  if (!bars || bars.at(-1) !== '2') return null;
  const run = history[id].latestFailure;
  // The server saves samples just after stamping checkedAt, so allow for that gap.
  if (run && !run.nextPassAt && run.firstAt <= run.lastAt && run.lastAt <= anchor + POLL_MS) {
    return { at: run.firstAt, last: run.lastAt };
  }
  let index = bars.length;
  while (index > 0 && bars[index - 1] === '2') index -= 1;
  return { at: anchor - 24 * HOUR + index * BIN_MS, whole: index === 0 };
}

function zoneName(at) {
  return new Intl.DateTimeFormat(locale(), { timeZoneName: 'short' }).formatToParts(at).find((part) => part.type === 'timeZoneName').value;
}

function intervalLabel(from, to, format = timeOfDay, showZone = false) {
  // During a daylight-saving transition the two local times can run backwards.
  const transition = new Date(from).getTimezoneOffset() !== new Date(to).getTimezoneOffset();
  if (!transition && !showZone) return `${format(from)}${format === timeOfDay ? '–' : ' – '}${format(to)}`;
  return `${format(from)}${transition ? ' ' + zoneName(from) : ''}–${format(to)} ${zoneName(to)}`;
}

function sinceText(since) {
  if (!since) return '';
  if (since.whole) return t('sinceOver24h');
  if (since.last != null) {
    const span = since.last - since.at;
    return [t('sampleTime'), sampleRange(since.at, since.last), span >= 60_000 && t('sampleSpan', duration(span))].filter(Boolean).join(' · ');
  }
  const range = intervalLabel(since.at, since.at + BIN_MS, timeOfDay, true);
  return t('fromBin', range);
}

function barsHtml(bars, anchor) {
  const start = anchor - 24 * HOUR;
  const label = { up: t('barUp'), down: t('barDown'), empty: t('barNone') };
  return `<span class="bars" role="img" aria-label="${esc(t('historyLabel'))}">${bars.map((status, index) => {
    const from = start + index * BIN_MS;
    return `<i class="${status}" title="${intervalLabel(from, from + BIN_MS)} · ${esc(label[status])}"></i>`;
  }).join('')}</span>`;
}

function chartTime(at) {
  return new Date(at).toLocaleString(locale(), { month: 'numeric', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' });
}

function sampleRange(first, last, showZone = false) {
  if (first === last) return chartTime(first) + (showZone ? ` ${zoneName(first)}` : '');
  const sameDay = new Date(first).toDateString() === new Date(last).toDateString();
  if (!sameDay) return intervalLabel(first, last, chartTime, showZone);
  const day = new Date(first).toLocaleDateString(locale(), { month: 'numeric', day: 'numeric' });
  return `${day} ${intervalLabel(first, last, timeOfDay, showZone)}`;
}

// The clocks can change between the last failure and the next pass, so name the zones for the whole run.
function failureTimes(run, format) {
  const offset = (at) => new Date(at).getTimezoneOffset();
  const pass = run.nextPassAt;
  const showZone = offset(run.firstAt) !== offset(pass || run.lastAt) || offset(run.lastAt) !== offset(pass || run.lastAt);
  return [sampleRange(run.firstAt, run.lastAt, showZone), pass && t('nextPass', format(pass) + (showZone ? ` ${zoneName(pass)}` : ''))];
}

function historyControl(sla, anchor, name, id) {
  const failed = sla.bars.filter((state) => state === 'down').length;
  const missing = sla.bars.filter((state) => state === 'empty').length;
  const flags = [failed && t('failedBins', failed), missing && t('missingBins', missing)].filter(Boolean).join(' · ');
  const label = [name, t('historyAction'), t(sla.probeOnly ? 'passRate' : 'history'), flags].filter(Boolean).join(' · ');
  return `<button type="button" class="history-toggle" aria-expanded="false" aria-controls="${id}" aria-label="${esc(label)}">
    ${barsHtml(sla.bars, anchor)}
    <span class="history-caption"><span class="num">${esc(intervalLabel(anchor - 24 * HOUR, anchor, chartTime))}</span>
      ${flags ? `<b class="${failed ? 'failures' : ''}">${esc(flags)}</b>` : ''}
      <span class="history-action">${esc(t('historyAction'))}</span>
    </span></button>`;
}

// Translate only known monitoring templates. Keep free-form technical diagnostics intact.
function diagnostic(text) {
  if (lang === 'en' || !text) return text;
  return text
    .replace(/^restarting · exit (\d+) · OOM-killed (\d+) times$/, '重新啟動中 · 結束碼 $1 · 記憶體不足導致程序終止 $2 次')
    .replace(/^normal · /, '正常 · ')
    .replace(/ on (\d+) cores$/, ' · $1 核心')
    .replace(/^pid (\d+) · up (\d+) days?$/, 'PID $1 · 已執行 $2 天')
    .replace(/^running · (healthy · )?up (\d+) days?$/, (_, healthy, days) => `${healthy ? '健康 · ' : ''}已執行 ${days} 天`)
    .replace(/(\d+(?:\.\d+)?)% used\b/g, '已使用 $1%')
    .replace(/([\d.]+ [GMKT]B) free\b/g, '可用 $1')
    .replace(/(\d+(?:\.\d+)?)% (?:remaining|quota left)\b/g, '剩餘 $1%')
    .replace(/^Quota unknown\b/, '額度未知')
    .replace(/^Quota used up · resumes when the window resets/, '額度已用完，重置後恢復')
    .replace(/^(.+?) answered with (.+)$/, '$1 已用 $2 回應')
    .replace(/^priority (\d+) · /, '優先順序 $1 · ')
    .replace(/^mirror of (.+?) · /, '$1 的鏡像 · ')
    .replace(/^reported by host agent/, '由主機代理程式回報')
    .replace(/^Slow: (\d+)ms > (\d+)ms$/, '回應緩慢 · $1 ms 超過 $2 ms 門檻')
    .replace(/^Slow response · ([\d.]+) s exceeds the ([\d.]+) s threshold$/, '回應緩慢 · $1 秒超過 $2 秒門檻')
    .replace(/^(\d+\/\d+) (?:replicas )?running(, (\d+) failed)?$/, (_, count, __, failed) => `${count} 個副本執行中${failed ? `，${failed} 個失敗` : ''}`)
    .replace(/^No ping received yet$/, '尚未收到心跳')
    .replace(/^(?:Late · )?last ping ([\d dhmsin]+) ago( \(expected every (\d+) min\))?$/i, (_, age, __, period) => {
      const duration = age.replace(/(\d+) *(min|[dhms])/g, (_, n, unit) => n + ({ d: ' 天', h: ' 小時', m: ' 分鐘', min: ' 分鐘', s: ' 秒' })[unit]);
      return `上次回報於 ${duration}前${period ? `（每 ${period} 分鐘一次）` : ''}`;
    });
}

// ---------- products ----------
// A configured authentication or edge challenge proves the probe reached the endpoint.
function restrictedAccess(target) {
  return target.up && (target.statusCode === 401 || target.statusCode === 403);
}

function statusLabel(target) {
  if (!target.up) return { state: 'down', text: t('unavailable') };
  if (target.degraded) return { state: 'warn', text: t('degraded') };
  if (restrictedAccess(target)) return { state: 'off', text: t('restricted') };
  return { state: 'ok', text: t('operational') };
}

function slaSummary(target, data) {
  const history = historyFor(target.id, data.history24h);
  const day = pct(history.uptime);
  const windows = (data.uptime || {})[target.id] || {};
  const preferred = windows.d30?.uptime != null ? windows.d30 : windows.d7;
  // A cached long-term aggregate may lag a failed check. Prefer the rolling
  // day until the aggregate reflects it, without inventing a corrected rate.
  const mismatch = history.bars.includes('down') || !target.up;
  const unconfirmed = (window) => mismatch && window?.uptime === 100;
  const long = preferred?.uptime != null && !unconfirmed(preferred) ? pct(preferred.uptime) : null;
  const label = preferred?.complete ? t('days', preferred.windowDays) : t('observedDays', preferred?.observedDays || 0);
  const windowTip = (window) => {
    if (window?.uptime == null) return '—';
    if (unconfirmed(window)) return t('pendingStats');
    if (window.complete) return pct(window.uptime);
    return t('windowTip', pct(window.uptime), window.observedDays || 0, window.windowDays || 0);
  };
  const periods = [[t('hours24'), day], ...[7, 30, 90].map((days) => [t('days', days), windowTip(windows[`d${days}`])])];
  return { bars: history.bars, latestFailure: data.history24h?.[target.id]?.latestFailure, value: long || day, label: long ? label : t('hours24'), periods, fallback: unconfirmed(preferred) };
}

// A failed sample and the next passing check bracket recovery, not exact downtime.
function failureSummary(sla) {
  if (!sla.bars.includes('down')) return '';
  const run = sla.latestFailure;
  if (!run) return `<p class="failure-note">${esc(t('previousFailure'))}</p>`;
  const kind = Number.isInteger(run.kind) ? `HTTP ${run.kind}` : t(run.kind || 'unknown');
  const [range, nextPass] = failureTimes(run, dateTime);
  const parts = [`${t('sampleTime')} · ${range}`, t('failedRun', run.count), `${t('cause')} · ${kind}`, nextPass];
  return `<div class="failure-run"><strong>${esc(t('lastFailure'))}</strong>${parts.filter(Boolean).map((part) => `<span>${esc(part)}</span>`).join('')}</div>`;
}

function historyDetails(sla, anchor) {
  const start = anchor - 24 * HOUR;
  const intervals = [];
  for (let i = 0; i < sla.bars.length;) {
    const state = sla.bars[i];
    const from = start + i * BIN_MS;
    while (i < sla.bars.length && sla.bars[i] === state) i++;
    if (state === 'up') continue;
    intervals.push(`<li class="${state}">${intervalLabel(from, start + i * BIN_MS, chartTime)} · ${esc(t(state === 'down' ? 'barDown' : 'barNone'))}</li>`);
  }
  const stats = sla.periods.map(([period, value]) => `<div><dt>${esc(period)}</dt><dd>${esc(value)}</dd></div>`).join('');
  return `${failureSummary(sla)}<strong>${esc(t(sla.probeOnly ? 'passRate' : 'availability'))}</strong><dl>${stats}</dl><strong>${esc(t('legendNote'))}</strong>${intervals.length ? `<ul>${intervals.join('')}</ul>` : `<p>${esc(t('gaps'))}</p>`}`;
}

function monitorRow(target, data, ctx) {
  const sla = slaSummary(target, data);
  const restricted = restrictedAccess(target);
  sla.probeOnly = restricted || (Array.isArray(target.acceptedStatuses) && target.acceptedStatuses.some((code) => code === 401 || code === 403));
  const label = statusLabel(target);
  const tls = target.up && ctx.expiredHosts.has(targetHost(target));
  if (tls && !target.degraded) Object.assign(label, { state: 'warn', text: t('tlsBadge') });
  const slowReason = target.degraded && diagnostic(target.degradedReason);
  const sub = restricted
    ? [`HTTP ${target.statusCode}`, t(tls || target.degraded ? 'restricted' : 'probePassed'), slowReason].filter(Boolean).join(' · ')
    : slowReason || (target.statusCode ? `HTTP ${target.statusCode} · ${target.detail || 'OK'}` : (target.detail || '—'));
  // A failed connection's latency is just the timeout; don't present it as a response time.
  const latency = !target.up && !target.statusCode
    ? `<strong>—</strong><span>${esc(t('noResponse'))}</span>`
    : `<strong>${number(target.latencyMs)} ms</strong><span>${esc(t('response'))}</span>`;
  const metricLabel = sla.value === '—' ? t('noHistory') : sla.label + ' ' + t(sla.probeOnly ? 'passRate' : 'availability');
  const id = `history-${encodeURIComponent(target.id)}`;
  const clear = label.state === 'ok' && sla.bars.every((state) => state === 'up');
  return `<article class="monitor ${label.state}${clear ? ' clear' : ''}" id="product-${esc(target.id)}" tabindex="-1">
    <div class="monitor-name"><a href="${esc(target.url)}" rel="noopener">${esc(target.name)}</a><span title="${esc(sub)}">${tls && !restricted ? esc(t('probePassed')) + ' · ' : ''}${esc(sub)}</span></div>
    ${historyControl(sla, ctx.anchor, target.name, id)}
    <div class="metric latency">${latency}</div>
    <div class="metric uptime"><strong>${esc(sla.value)}</strong><span>${esc(metricLabel)}</span></div>
    ${pill(label.state, label.text)}
    ${sla.fallback ? `<span class="fallback">${esc(t('pendingStats'))}</span>` : ''}
    <div class="history-detail" id="${id}" hidden>${historyDetails(sla, ctx.anchor)}</div>
  </article>`;
}

$('product-list').addEventListener('click', (event) => {
  const button = event.target.closest('.history-toggle');
  if (!button) return;
  const detail = $(button.getAttribute('aria-controls'));
  detail.hidden = !detail.hidden;
  button.setAttribute('aria-expanded', String(!detail.hidden));
  if (!detail.hidden && detail.getBoundingClientRect().bottom > innerHeight) {
    button.closest('.monitor').scrollIntoView({ block: 'nearest', behavior: 'instant' });
  }
});

function renderRecoveries(data, ctx) {
  const panel = $('recoveries');
  const recovered = data.targets.filter((target) => target.up && !target.degraded && !restrictedAccess(target) &&
    data.history24h?.[target.id]?.bars.includes('2'));
  panel.hidden = failed || outdated || !ctx.checked || !recovered.length;
  if (panel.hidden) return;
  panel.innerHTML = `<strong>${esc(t('recovered'))}</strong>` + recovered.map((target) => {
    const { bars, latestFailure: run } = data.history24h[target.id];
    const start = ctx.anchor - 24 * HOUR + bars.lastIndexOf('2') * BIN_MS;
    const range = run?.nextPassAt
      ? `${t('sampleTime')} · ${failureTimes(run, chartTime).join(' · ')}`
      : `${t('failedInterval')} · ${sampleRange(start, start + BIN_MS)}`;
    return `<button type="button" data-key="${esc(target.id)}"><b>${esc(target.name)}</b><span class="num">${esc(range)}</span><span>${esc(t('recoveryAction'))} ›</span></button>`;
  }).join('');
}

$('recoveries').addEventListener('click', (event) => {
  const button = event.target.closest('button');
  if (!button) return;
  const monitor = $('product-' + button.dataset.key);
  const toggle = monitor.querySelector('.history-toggle');
  if (toggle.getAttribute('aria-expanded') !== 'true') toggle.click();
  toggle.focus({ preventScroll: true });
  monitor.scrollIntoView({ block: 'start' });
});

function targetHost(target) {
  try { return new URL(target.url).hostname; } catch { return ''; }
}

function renderProducts(data, ctx) {
  const targets = data.targets;
  const open = new Set([...document.querySelectorAll('.history-detail:not([hidden])')].map((detail) => detail.id));
  const groups = [...new Set(targets.map((target) => target.group || 'Other'))];
  $('product-list').innerHTML = groups.map((group) => {
    const members = targets.filter((target) => (target.group || 'Other') === group);
    const available = members.filter((target) => target.up).length;
    const localized = { Products: '產品', Operations: '維運', Other: '其他' };
    const groupName = lang === ZH && Object.hasOwn(localized, group) ? localized[group] : group;
    const probeOnly = members.some((target) => restrictedAccess(target) || ctx.expiredHosts.has(targetHost(target)));
    const title = groups.length > 1 ? `<div class="group-title"><span>${esc(groupName)}</span><b>${esc(t(probeOnly ? 'probeGroup' : 'groupAvailable', available, members.length))}</b></div>` : '';
    return title + members.map((target) => monitorRow(target, data, ctx)).join('');
  }).join('') || `<div class="empty">${esc(ctx.checked ? t('noTargets') : t('notChecked'))}</div>`;
  for (const id of open) {
    const detail = $(id);
    if (!detail) continue;
    detail.hidden = false;
    detail.parentElement.querySelector('button').setAttribute('aria-expanded', 'true');
  }
}

// ---------- generic rows ----------
function meterHtml(detail) {
  const match = /(\d{1,3}(?:\.\d+)?)%\s*used/.exec(detail || '');
  if (!match) return '';
  const value = Math.min(100, Number(match[1]));
  const level = value >= 90 ? 'bad' : value >= 75 ? 'warn' : '';
  return `<i class="meter" title="${esc(t('used', value))}"><b class="${level}" style="width:${value}%"></b></i>`;
}

// Use stable public check keys, never display names, diagnostics or timestamps.
function checkAnchor(kind, key) {
  return `check-${kind}-${String(key).toWellFormed()}`;
}

function anchorAttrs(id) {
  return id ? ` id="${esc(id)}" tabindex="-1"` : '';
}

function row(name, sub, up, label, options = {}) {
  const tag = options.tag ? `<em class="tag">${esc(options.tag)}</em>` : '';
  return `<div class="row"${anchorAttrs(options.anchor)} data-key="${esc(options.key ?? name)}"><div><strong>${esc(name)}</strong><span title="${esc(sub)}">${tag}${esc(sub)}</span></div><div class="row-right">${options.meter || ''}${pill(toState(up), label)}</div></div>`;
}

function setCount(id, up, total, level = 'bad') {
  const element = $(id);
  element.textContent = total ? `${up}/${total}` : '–';
  element.classList.remove('bad', 'warn');
  if (up < total) element.classList.add(level);
}

function remoteName(item) {
  if (lang === 'en' || item.kind !== 'Host metric') return item.name;
  return new Map([['Root disk', '根目錄磁碟'], ['Memory pressure', '記憶體壓力'], ['Load average', '平均負載'], ['Memory', '記憶體']]).get(item.name) || item.name;
}

function renderInfrastructure(data, remote) {
  const services = [...data.services].sort((a, b) => Number(a.up) - Number(b.up) || a.name.localeCompare(b.name));
  renderList('docker-list', services.map((item) => row(item.name, diagnostic(item.detail), item.stopped ? null : item.up, item.stopped ? t('stopped') : item.up ? t('running') : t('down'), { anchor: checkAnchor('docker', item.id), key: item.id, tag: item.kind === 'Swarm service' ? t('tagSwarm') : t('tagContainer') })), data.errors?.length ? t('collector') : t('noDocker'));
  const hosts = [...new Set(remote.map((item) => item.host))];
  // Keep the host label with its first check, even at the fold.
  const rows = hosts.flatMap((host) => {
    const items = remote.filter((item) => item.host === host).sort((a, b) => Number(a.up) - Number(b.up));
    const healthy = items.filter((item) => item.up).length;
    const gateways = (data.gateway?.hosts || []).filter((node) => node.enabled && node.name !== host &&
      node.agent && items.some((item) => item.agentId === node.agent));
    const reference = gateways.length ? ` · ${t('gatewayTitle')} ${gateways.map((node) => node.name).join(', ')}` : '';
    const heading = `<div class="group-title"><span>${esc(host + reference)}</span><b>${healthy}/${items.length}</b></div>`;
    return items.map((item, index) => {
      const check = row(remoteName(item), diagnostic(item.detail), item.fresh ? item.up : null, !item.fresh ? t('stale') : item.up ? t(item.kind === 'Host metric' ? 'operational' : 'running') : t('down'), { anchor: checkAnchor('remote', item.id), key: item.id, tag: item.kind === 'Host metric' ? t('tagHost') : null, meter: item.kind === 'Host metric' ? meterHtml(item.detail) : '' });
      return index ? check : `<div class="host-start" data-key="${esc(item.id)}">${heading}${check}</div>`;
    });
  });
  renderList('remote-list', rows, t('noRemote'));
  setCount('docker-total', services.filter((item) => item.up).length, services.length);
  setCount('remote-total', remote.filter((item) => item.up).length, remote.length);
}

function expiredCertificate(cert) {
  return cert.ok ? cert.daysRemaining < 0 : /^certificate has expired$/i.test(cert.error);
}

function certificateRisk(cert, anchor) {
  const expiry = Date.parse(cert.validTo || '');
  // A contradictory or absent date must not turn into an invented expiry.
  if (!Number.isFinite(expiry) || expiry > anchor) return t('noExpiry');
  const date = new Date(expiry).toLocaleDateString('sv-SE');
  return `${t('expiredOn', date)} · ${t('tlsRisk')}`;
}

function expiryLabel(days) {
  // Probe values are floored 24-hour intervals, not local calendar dates.
  if (days < 0) return t('expired');
  return days === 0 ? t('expiresSoon') : t('expiresIn', days);
}

function expiryRow(kind, name, sub, days, known, warnDays, scaleDays) {
  const danger = Math.ceil(warnDays / 3);
  const level = !known ? 'unknown' : days <= danger ? 'bad' : days <= warnDays ? 'warn' : '';
  const meter = known ? `<i class="meter" title="${esc(days > 0 ? t('daysRemaining', days) : expiryLabel(days))}"><b class="${level}" style="width:${Math.max(3, Math.min(100, (days / scaleDays) * 100))}%"></b></i>` : '';
  const detail = esc(sub).replace(/(?:(?:有效至|到期日|until|expires) )?\d{4}-\d\d-\d\d/g, '<span class="date">$&</span>');
  return `<div class="row"${anchorAttrs(checkAnchor(kind, name))} data-key="${esc(name)}"><div><strong>${esc(name)}</strong><span title="${esc(sub)}">${detail}</span></div><div class="row-right">${meter}<b class="days ${level}">${known ? esc(days > 0 ? t('days', number(days)) : expiryLabel(days)) : esc(t('unknownDays'))}</b></div></div>`;
}

function expiryCount(id, items, warnDays) {
  const known = items.filter((item) => item.ok && item.daysRemaining != null);
  const urgent = (id === 'cert-total' && items.some(expiredCertificate)) || known.some((item) => item.daysRemaining <= Math.ceil(warnDays / 3));
  setCount(id, known.filter((item) => item.daysRemaining > warnDays).length, items.length, urgent ? 'bad' : 'warn');
}

function renderCertificates(data, ctx) {
  const certWarn = data.thresholds?.certWarnDays ?? 21;
  const domainWarn = data.thresholds?.domainWarnDays ?? 30;
  const byUrgency = (a, b) => (a.ok && a.daysRemaining != null ? a.daysRemaining : Infinity) - (b.ok && b.daysRemaining != null ? b.daysRemaining : Infinity);
  $('cert-scale').textContent = t('scale', 90);
  $('domain-scale').textContent = t('scale', 365);
  const certs = [...(data.certificates || [])].sort((a, b) => Number(expiredCertificate(b)) - Number(expiredCertificate(a)) || byUrgency(a, b));
  const domains = [...(data.domains || [])].sort(byUrgency);
  renderList('cert-list', certs.map((c) => {
    const detail = c.ok ? `${c.issuer || t('certificate')} · ${t('validUntil', c.validTo || '')}` : (c.error || t('checkFailed'));
    if (expiredCertificate(c)) return row(c.host, `${certificateRisk(c, ctx.anchor)} ${c.issuer || c.error || ''}`, false, t('expired'), { anchor: checkAnchor('cert', c.host) });
    return expiryRow('cert', c.host, detail, c.daysRemaining, c.ok && c.daysRemaining != null, certWarn, 90);
  }), ctx.checked ? t('noCerts') : t('notChecked'));
  renderList('domain-list', domains.map((d) => expiryRow(
    'domain', d.domain,
    d.ok ? t('expires', d.expiryDate || '') : (d.supported === false ? t('expiryUnpublished') : (d.error || t('checkFailed'))),
    d.daysRemaining, d.ok && d.daysRemaining != null, domainWarn, 365,
  )), ctx.checked ? t('noDomains') : t('notChecked'));
  expiryCount('cert-total', certs, certWarn);
  expiryCount('domain-total', domains, domainWarn);
}

function deliveryOk(status) {
  const success = Date.parse(status?.lastSuccessAt || '');
  const failure = Date.parse(status?.lastFailureAt || '');
  return Boolean(status?.configured && Number.isFinite(success) && (!Number.isFinite(failure) || success >= failure));
}

// Only infer an approximate age from the reporter's known, rounded ping formats.
// Older reports lack a grace period, so compare those with the schedule alone.
function jobTiming(job) {
  if (job.up) return '';
  const ping = /^Late · last ping (\d+)(?: (min)|([smhd]))(?: (\d+)([hm]))? ago(?: \(expected every \d+ min\))?$/.exec(job.detail);
  if (!ping) return '';
  const unit = { s: 1, m: 60, min: 60, h: 3600, d: 86400 };
  const age = Number(ping[1]) * unit[ping[2] || ping[3]] + (ping[4] ? Number(ping[4]) * unit[ping[5]] : 0);
  const deadline = job.deadlineSeconds ?? (job.graceSeconds != null ? job.periodSeconds + job.graceSeconds : null);
  const limit = deadline ?? job.periodSeconds;
  if (!Number.isFinite(limit) || limit <= 0 || age - limit < 60) return '';
  return t(deadline == null ? 'pastPeriod' : 'overdue', duration((age - limit) * 1000));
}

function pingDetail(job, detail) {
  const timing = jobTiming(job);
  const ping = diagnostic(detail?.replace(/^Late · last ping /, 'Last ping '));
  return [timing, ping].filter(Boolean).join(lang === 'en' ? '. ' : '，');
}

function jobStatus(job) {
  return job.up ? t('onTime') : /^Late · /.test(job.detail) ? t('late') : t('jobIssue');
}

function renderJobs(data) {
  const jobs = [...(data.heartbeats || [])].sort((a, b) => Number(a.up) - Number(b.up));
  const deliveries = Object.entries(data.alertDelivery || {}).map(([id, status]) => {
    const detail = !status?.configured ? t('webhookMissing')
      : status.lastError ? t('lastFailed', status.lastError)
        : status.lastSuccessAt ? t('verifiedAt', dateTime(status.lastSuccessAt)) : t('notVerified');
    return { id, name: id === 'incident' ? t('incidentAlerts') : t('alerts', id), up: deliveryOk(status), detail };
  });
  $('jobs').hidden = jobs.length === 0 && deliveries.length === 0;
  const period = (seconds) => (seconds >= 86400 && seconds % 86400 === 0 ? t('every', seconds / 86400, 'd') : seconds >= 3600 ? t('every', Math.round(seconds / 3600), 'h') : t('every', Math.round(seconds / 60), 'min'));
  // Keep the expected interval in the alert, but avoid repeating the row's period tag.
  const jobDetail = (job) => {
    const match = / \(expected every (\d+) min\)$/.exec(job.detail);
    return pingDetail(job, match && Number(match[1]) * 60 === job.periodSeconds ? job.detail.slice(0, match.index) : job.detail);
  };
  renderList('jobs-list', jobs.map((job) => row(job.name,
    [jobDetail(job), job.schedule, job.successOnly ? t('successEventOnly', job.deadlineSeconds / 3600) : null].filter(Boolean).join(' · '),
    job.up, jobStatus(job), { anchor: checkAnchor('job', job.id), key: job.id, tag: job.periodSeconds ? period(job.periodSeconds) : null })), t('noHeartbeats'));
  // An unverified webhook is a warning (as in the attention list), not an outage.
  renderList('delivery-list', deliveries.map((delivery) => row(delivery.name, delivery.detail, delivery.up || 'warn', delivery.up ? t('verified') : t('unverified'), { anchor: checkAnchor('delivery', delivery.id), key: delivery.id, tag: 'Discord webhook' })), t('noDelivery'));
  setCount('jobs-total', jobs.filter((job) => job.up).length, jobs.length);
  setCount('delivery-total', deliveries.filter((delivery) => delivery.up).length, deliveries.length, 'warn');
}

// ---------- gateway ----------
// The fixed vocabulary gateway.mjs builds check names from. Hosts, models, accounts and
// custom listener names are not in it and stay as reported.
const GATEWAY_TERMS = new Map([
  ['subscription usage telemetry', '訂閱用量遙測'], ['usage account', '用量帳號'], ['usage window', '用量視窗'], ['weekly window', '每週額度'],
  ['host telemetry', '主機遙測'], ['listener', '監聽'], ['local listener', '本機監聽'], ['tailnet listener', 'Tailnet 監聽'],
  ['codex credential', 'Codex 憑證'], ['inference probe', '推論探測'], ['account policy', '帳號政策'], ['account mirrors', '帳號鏡像'],
]);

function gatewayTerm(text) {
  if (lang === 'en' || !text) return text;
  const known = GATEWAY_TERMS.get(text.toLowerCase());
  if (known) return known;
  const window = /^(\d+)-(day|hour|minute) window$/i.exec(text);
  if (window) return t(`${window[2].toLowerCase()}Window`, Number(window[1]));
  return text
    .replace(/^([^·]+) alias$/, '$1 別名')
    .replace(/^([^·]+) upstream$/, '$1 上游')
    .replace(/^(Codex|Claude) · (.+) login$/, (_, provider, account) => `${provider} · ${account === 'account hidden' ? t('accountHidden') : account} 登入`);
}

// Display name only. Ids, anchors and the reported name stay untouched.
function gatewayCheckName(check) {
  const name = String(check?.name ?? '');
  const parts = lang === 'en' ? null : /^AI gateway · (.+)$/.exec(name);
  if (!parts) return name;
  const whole = gatewayTerm(parts[1]);
  if (whole !== parts[1]) return `${t('gatewayTitle')} · ${whole}`;
  const [, host = '', rest] = /^([^·]+ · )?(.+)$/.exec(parts[1]);
  return `${t('gatewayTitle')} · ${host}${gatewayTerm(rest)}`;
}

// Inside the gateway section, the section title and the group already name the prefix.
function gatewayShortName(check, group) {
  let name = gatewayCheckName(check);
  for (const prefix of [t('gatewayTitle'), group]) {
    if (name.startsWith(`${prefix} · `)) name = name.slice(prefix.length + 3);
  }
  // Known terms are lower case mid-name. Aliases and models keep their exact spelling.
  return GATEWAY_TERMS.has(name) ? name[0].toUpperCase() + name.slice(1) : name;
}

// Alias and policy wording from gateway.mjs, on top of the shared diagnostics.
function gatewayDetail(text) {
  if (lang === 'en' || !text) return text;
  return diagnostic(text)
    .replace(/^(.+) paused after upstream errors$/, '$1 因上游錯誤暫停')
    .replace(/^Not listed by the gateway$/, '閘道未列出')
    .replace(/^Missing from gateway config$/, '閘道設定中缺少')
    .replace(/^Gateway maps to (.+); policy says (.+)$/, '閘道對應到 $1；政策為 $2')
    .replace(/^(.+) answered as (.+); policy says (.+)$/, '$1 以 $2 回應；政策為 $3')
    .replace(/(^| · )policy (?=\S+$)/, '$1政策 ');
}

// Older snapshots may name the window without its length; "Usage window" names nothing.
const windowStated = (window) => Boolean(window.windowMinutes || (window.label && !/^usage window$/i.test(window.label)));

function windowLabel(window) {
  const minutes = window.windowMinutes;
  if (!minutes) return windowStated(window) ? gatewayTerm(window.label) : `${gatewayTerm('Usage window')} · ${t('windowUnstated')}`;
  if (minutes === 10_080) return t('weeklyWindow');
  if (minutes % 1_440 === 0) return t('dayWindow', minutes / 1_440);
  if (minutes % 60 === 0) return t('hourWindow', minutes / 60);
  return t('minuteWindow', minutes);
}

function windowReset(window) {
  if (!window.resetsAt) return '';
  const date = new Date(window.resetsAt).toLocaleString(locale(), { weekday: 'short', hour: '2-digit', minute: '2-digit', hour12: false });
  // Usage is read less often than it resets. A passed reset time doesn't show what is available now.
  return Date.parse(window.resetsAt) <= Date.now() ? t('resetDue', date) : t('resets', date, until(window.resetsAt));
}

// Matches QUOTA_WARN_PERCENT in gateway.mjs, where a quota check stops passing.
const QUOTA_NEAR_PERCENT = 90;

// Quota is a usage warning, not an outage; the wording separates close from used up.
// `limitReached` covers the whole account, so it never marks one window as used up.
function quotaLabel(usedPercent, limitReached = false) {
  if (usedPercent >= 100) return t('quotaFull');
  if (limitReached) return t('quotaLimited');
  return usedPercent >= QUOTA_NEAR_PERCENT ? t('quotaHigh') : null;
}

// How to word a check. Pass or fail stays the server's verdict.
function gatewayCheckStatus(check, usage) {
  if (check.up) return { state: true, label: t('operational') };
  const id = /^gateway:quota:(.+)$/.exec(check.id)?.[1];
  if (!id) return { state: false, label: t('down') };
  const window = usage?.windows?.find((item) => item.id === id);
  const label = quotaLabel(window?.usedPercent ?? Number.parseFloat(check.detail), usage?.limitReached);
  return { state: 'warn', label: label || t('quotaWatch'), quota: true, window };
}

// Sources report either side of the same reading. Rounding only hides floating-point noise.
const otherShare = (percent) => Number((100 - percent).toFixed(2));

// A login reading leads with the used share, like the usage windows, and keeps the reported
// quota left next to it. The source gives no window for either figure.
function loginDetail(text, remaining = null) {
  const reported = /(\d+(?:\.\d+)?)% (?:quota left|remaining)\b/.exec(text)?.[1];
  const left = remaining ?? (reported == null ? null : Number(reported));
  if (left == null) return gatewayDetail(text);
  return [t('windowUnstated'), t('used', otherShare(left)), reported == null && t('loginLeft', left), gatewayDetail(text)].filter(Boolean).join(' · ');
}

// Quota details carry an ISO reset time; prefer the usage window's own localized reading.
function gatewayCheckDetail(check, usage) {
  if (/^gateway:.+:login:/.test(check.id)) return localTimes(loginDetail(check.detail));
  const id = /^gateway:quota:(.+)$/.exec(check.id)?.[1];
  const window = id && usage?.windows?.find((item) => item.id === id);
  return window ? [!windowStated(window) && t('windowUnstated'), t('used', window.usedPercent), windowReset(window)].filter(Boolean).join(' · ') : localTimes(gatewayDetail(check.detail));
}

// Reader choices for each host's login list. Everything else follows the default.
const loginChoices = new Map();

function rememberLoginChoices() {
  for (const details of document.querySelectorAll('.gateway-logins')) {
    if (details.open !== (details.dataset.rendered === 'open')) loginChoices.set(details.id, details.open);
  }
}

// Login quota is a separate reading from the usage windows: the source states no window, and
// each figure covers one login on this host. The summary says so before anything is opened.
// Readings stay listed one by one: no average, sum or maximum stands in for the host.
function gatewayLogins(host, index) {
  const accounts = host.accounts?.list || [];
  if (!accounts.length) return '';
  const stale = !host.reportFresh || !host.accounts.fresh;
  const states = new Map();
  let action = false;
  const rows = accounts.map((account) => {
    // A mirror of a rejected login is neutral here; the owning host's row is the one that needs action.
    const state = stale || (account.up && account.loginRejected) ? null : account.up && account.remainingPercent === 0 ? 'warn' : account.up;
    const badge = stale ? t('stale') : account.loginRejected ? t('relogin') : !account.up ? t('expired') : account.remainingPercent === 0 ? t('usedUp') : t('valid');
    const entry = states.get(badge + state) || { state, badge, count: 0 };
    entry.count += 1;
    states.set(badge + state, entry);
    action ||= state === false;
    return row(account.label, loginDetail(account.detail, account.remainingPercent), state, badge, { tag: account.mirror === 'peer' ? t('tagMirror') : t('tagLogin') });
  });
  const entries = [...states.values()];
  const issues = entries.filter((entry) => entry.state !== true).sort((a, b) => Number(b.state === false) - Number(a.state === false));
  const pills = (issues.length ? issues : entries).map(({ state, badge, count }) => pill(toState(state), t('loginState', count, badge))).join('');
  const used = accounts.map((account) => (account.remainingPercent == null ? t('loginUnknown') : `${otherShare(account.remainingPercent)}%`));
  const values = used.length > 5 ? `${t('list', used.slice(0, 4))} ${t('loginMore', used.length)}` : t('list', used);
  const mirrors = accounts.filter((account) => account.mirror === 'peer').length;
  const id = `gateway-logins-${index}-${encodeURIComponent(host.name.toWellFormed())}`;
  // A login that needs action starts open; a reader's own choice wins and survives polling.
  const open = loginChoices.get(id) ?? action;
  return `<details class="gateway-logins" id="${esc(id)}" data-rendered="${open ? 'open' : 'closed'}"${open ? ' open' : ''}>
    <summary><span class="login-reading"><strong>${esc(t('loginSummary'))}</strong> <b>${esc(values)}</b><small><em>${esc(t('windowUnstated'))}</em> · ${esc(t('loginScope', accounts.length, mirrors))}</small></span><span class="login-states">${pills}</span><i class="disclosure" aria-hidden="true"></i></summary>
    <div class="list">${rows.join('')}</div></details>`;
}

function gatewayHostPanel(host, index, history) {
  const up = host.enabled ? host.checks.filter((check) => check.up).length : 0;
  const total = host.enabled ? host.checks.length : 0;
  const rows = [];
  if (!host.enabled) {
    rows.push(row(t('notMonitored'), host.note || t('disabledInHosts'), null, t('off')));
  } else {
    for (const listener of host.listeners) {
      const uptime = listener.id === 'probe' ? historyFor(`gateway:${host.name}:probe`, history).uptime : null;
      const latency = listener.up && listener.latencyMs != null ? ` · ${number(listener.latencyMs)} ms` : ` · ${listener.detail}`;
      const name = gatewayTerm(listener.name);
      const tag = name.toLowerCase().includes(t('tagListener').toLowerCase()) ? null : t('tagListener');
      rows.push(row(name, `${diagnostic(listener.source)}${latency}${uptime == null ? '' : ` · ${t('over24h', pct(uptime))}`}`, listener.up, listener.up ? t('serving') : t('down'), { tag, key: listener.name }));
    }
    for (const alias of host.aliases) {
      const label = alias.up ? t('mapped') : alias.paused ? t('paused') : alias.listed === false ? t('missing') : t('drift');
      rows.push(row(alias.alias, gatewayDetail(alias.detail), alias.listed === null && alias.configMatches === null ? null : alias.up, label, { tag: t('tagAlias') }));
    }
    if (host.credential) {
      const credential = host.credential;
      const plan = credential.plan ? `ChatGPT ${credential.plan[0].toUpperCase()}${credential.plan.slice(1)}` : 'Codex OAuth';
      const sub = credential.up ? `${plan} · ${credential.account || t('accountHidden')} · ${t('refreshed', ago(credential.lastRefreshAt))}` : credential.detail;
      rows.push(row(t('codexCredential'), sub, host.reportFresh ? credential.up : null, !host.reportFresh ? t('stale') : credential.up ? t('valid') : t('invalid')));
    }
    if (host.inference) {
      const inference = host.inference;
      const timing = inference.latencyMs != null ? ` · ${(inference.latencyMs / 1000).toFixed(1)} s` : '';
      rows.push(row(t('inferenceProbe'), `${gatewayDetail(inference.detail)}${inference.up ? timing : ''} · ${ago(inference.checkedAt)} · ${t('every30')}`, inference.fresh ? inference.up : null, !inference.fresh ? t('stale') : inference.up ? t('answered') : t('failed')));
    }
    if (host.agent && !host.reportFresh) {
      rows.push(row(t('hostTelemetry'), host.reportReceivedAt ? t('agentLast', host.agent, ago(host.reportReceivedAt)) : t('agentNever', host.agent), false, t('stale')));
    }
  }
  // Name only what differs from a normal host. A disabled host's note is already in its row.
  const kicker = host.enabled && host.configRevisionMatches === false ? `<span class="kicker">${esc(t('hostDrift'))}</span>` : '';
  const logins = host.enabled ? gatewayLogins(host, index) : '';
  const note = host.enabled && host.note ? `<span class="panel-note">${esc(host.note)}</span>` : '';
  return `<article class="panel"><div class="panel-head"><div>${kicker}<h3>${esc(host.name)}</h3>${note}</div><strong class="panel-count ${host.enabled && up < total ? 'bad' : ''}">${esc(host.enabled ? t('gatewayHostCount', up, total) : t('off'))}</strong></div>${rows.length || !logins ? `<div class="list">${rows.join('') || `<div class="empty">${esc(t('noGateway'))}</div>`}</div>` : ''}${logins}</article>`;
}

// Checks gateway.mjs adds once for the whole fleet, outside every host's own list.
const SHARED_GATEWAY_CHECK = /^gateway:(?:quota-telemetry$|quota-account$|quota:|upstream:)/;

// Reconcile the flat list (the summary tile) with the per-host counts. Ownership comes only
// from ids listed under a host; without them, report the difference instead of guessing.
function renderGatewayChecks(gateway) {
  const checks = gateway.checks || [];
  const live = gateway.hosts.filter((host) => host.enabled);
  const hostChecks = live.flatMap((host) => host.checks);
  const owned = new Set(hostChecks.map((check) => check.id).filter(Boolean));
  const listed = new Set(checks.map((check) => check.id));
  const shared = checks.filter((check) => !owned.has(check.id) && SHARED_GATEWAY_CHECK.test(check.id));
  const unattributed = checks.filter((check) => !owned.has(check.id) && !shared.includes(check));
  const gap = checks.length - hostChecks.length - shared.length;
  // Without ids the difference is a limit of the data, not a fault, so it gets no warning colour.
  const missingIds = hostChecks.some((check) => !check.id);
  $('gateway-overview').hidden = !checks.length && !hostChecks.length;

  const statusOf = (check) => gatewayCheckStatus(check, gateway.usage);
  const passing = (items) => items.filter((check) => check.up).length;
  const ratio = (items) => `${passing(items)}/${items.length}`;
  const cell = (label, value, state = '') => `<div class="${state}"><dt>${esc(label)}</dt><dd>${esc(value)}</dd></div>`;
  const tone = (items) => {
    const states = items.map((check) => statusOf(check).state);
    return states.includes(false) ? 'bad' : states.includes('warn') ? 'warn' : '';
  };
  const counted = (label, items) => cell(label, ratio(items), tone(items));
  $('gateway-breakdown').innerHTML = [
    counted(t('gatewayTotal'), checks),
    ...live.map((host) => counted(host.name, host.checks)),
    shared.length ? counted(t('gatewayShared'), shared) : '',
    gap ? cell(t(missingIds ? 'gatewayDifference' : 'gatewayGap'), t('gatewayCheckCount', gap), missingIds ? 'neutral' : 'unknown') : '',
  ].join('');

  const mismatch = gap !== 0 || unattributed.length > 0 || hostChecks.some((check) => !listed.has(check.id));
  const silent = live.filter((host) => host.agent && !host.reportFresh).map((host) => host.name);
  const note = $('gateway-breakdown-note');
  note.classList.toggle('stale', (mismatch && !missingIds) || silent.length > 0);
  $('gateway-breakdown-text').textContent = [
    missingIds ? t('gatewayNoIds', hostChecks.length, shared.length, checks.length)
      : mismatch ? t('gatewayMismatch') : t('gatewaySum', hostChecks.length, shared.length, checks.length),
    silent.length ? t('gatewayUncounted', t('list', silent)) : '',
  ].filter(Boolean).join(' ');
  // The count and its limit stay in view; how it was worked out is a second layer.
  $('gateway-gap').hidden = !(missingIds && gap);
  $('gateway-gap-note').textContent = t('gatewayGapNote', hostChecks.length, shared.length, checks.length);

  // The <details> element itself is static, so polling never closes it.
  $('gateway-checks').hidden = !checks.length;
  $('gateway-checks-show').textContent = t('gatewayShowChecks', checks.length);
  const groups = [
    ...live.map((host) => {
      const ids = new Set(host.checks.map((check) => check.id).filter(Boolean));
      return [host.name, checks.filter((check) => ids.has(check.id)), `host:${host.name}`];
    }),
    [t('gatewayShared'), shared, 'shared'],
    [t('gatewayUnattributed'), unattributed, 'unattributed'],
  ];
  renderGatewayFailures(groups, statusOf, gateway.usage);
  $('gateway-check-list').innerHTML = groups.filter(([, items]) => items.length).map(([title, items, key]) =>
    `<div class="gateway-group" data-group="${esc(key)}"><div class="group-title"><span>${esc(title)}</span><b>${ratio(items)}</b></div>` +
    [...items].sort((a, b) => Number(a.up) - Number(b.up)).map((check) => {
      const { state, label } = statusOf(check);
      return row(gatewayShortName(check, title), gatewayCheckDetail(check, gateway.usage), state, label, { anchor: check.id ? checkAnchor('gateway', check.id) : null, key: check.id });
    }).join('') + '</div>').join('');
  applyGatewayScope();
}

// An incident link narrows the audit list to one group. Kept outside the DOM so polling and
// language changes preserve both the group and the reader's choice to show everything.
const gatewayScope = { group: null, all: false };

function applyGatewayScope() {
  const groups = [...$('gateway-check-list').querySelectorAll('.gateway-group')];
  const target = groups.find((group) => group.dataset.group === gatewayScope.group);
  if (!target) gatewayScope.group = null;
  const scoped = Boolean(target) && groups.length > 1;
  for (const group of groups) group.hidden = scoped && !gatewayScope.all && group !== target;
  const bar = $('gateway-scope');
  // Do not drop keyboard focus when the group itself disappears from the data.
  if (!scoped && bar.contains(document.activeElement)) $('gateway-checks').querySelector('summary').focus({ preventScroll: true });
  bar.hidden = !scoped;
  if (!scoped) return;
  const name = target.querySelector('.group-title span').textContent;
  const count = (group) => group.querySelectorAll('.row').length;
  const total = groups.reduce((sum, group) => sum + count(group), 0);
  $('gateway-scope-note').textContent = gatewayScope.all ? t('gatewayScopeAll', total) : t('gatewayScopeOnly', name, count(target));
  $('gateway-scope-toggle').textContent = gatewayScope.all ? t('gatewayShowGroup', name) : t('gatewayShowAll', total);
}

// Call with a row inside #gateway-check-list before focusing or scrolling to it.
function focusGatewayGroup(target) {
  gatewayScope.group = target?.closest('.gateway-group')?.dataset.group ?? null;
  gatewayScope.all = false;
  applyGatewayScope();
}

$('gateway-scope-toggle').addEventListener('click', () => {
  gatewayScope.all = !gatewayScope.all;
  applyGatewayScope();
});
// Clear the filter before a manual toggle. Browsers can coalesce rapid close/reopen events.
$('gateway-checks').querySelector('summary').addEventListener('click', () => focusGatewayGroup(null));

// Name what is not passing next to the counts; each entry links to its row in the full list.
function renderGatewayFailures(groups, statusOf, usage) {
  const failing = groups.flatMap(([group, items]) => items.filter((check) => !check.up).map((check) => ({ check, group, ...statusOf(check) })))
    .sort((a, b) => Number(a.state === 'warn') - Number(b.state === 'warn'));
  $('gateway-failures').hidden = !failing.length;
  const watch = failing.filter((item) => item.quota).length;
  $('gateway-failures-title').textContent = [failing.length > watch && t('gatewayFailing', failing.length - watch), watch && t('gatewayWatch', watch)].filter(Boolean).join(' · ');
  $('gateway-failure-list').innerHTML = failing.map(({ check, group, state, label }) => {
    const detail = gatewayCheckDetail(check, usage);
    const title = esc(gatewayShortName(check, group));
    const name = check.id ? `<a href="${esc('#' + encodeURIComponent(checkAnchor('gateway', check.id)))}">${title}</a>` : `<strong>${title}</strong>`;
    return `<li class="gateway-failure"><div>${name}<span><em>${esc(group)}</em>${esc(detail)}</span></div>${pill(toState(state), label)}</li>`;
  }).join('');
  const quotaNote = $('gateway-quota-note');
  quotaNote.hidden = !watch;
  quotaNote.textContent = t('quotaCheckNote');
}

// Second layer of the usage card: what was left at that reading and where figures come from.
// The login rows and the usage windows are separate readings. Say where each comes from
// without implying which login the windows belong to.
function quotaSources(gateway) {
  const usage = gateway.usage;
  const logins = gateway.hosts.some((host) => host.enabled && host.accounts?.list?.length);
  const item = (title, text) => `<div><dt>${esc(title)}</dt><dd>${esc(text)}</dd></div>`;
  const matches = usage?.fresh ? usage.accountMatches : null;
  const match = matches === true ? 'windowAccountMatch' : matches === false ? 'windowAccountMismatch' : 'windowAccountUnknown';
  const left = (window) => t('windowLeft', windowLabel(window), otherShare(window.usedPercent));
  const windows = usage?.windows?.length ? item(t('windowLeftTitle'), t('list', usage.windows.map(left))) + item(t('windowQuotaTitle'), `${t('windowQuotaSource')}${lang === 'en' ? ' ' : ''}${t(match)}`) : '';
  if (!windows && !logins) return '';
  const compare = windows ? `${lang === 'en' ? ' ' : ''}${t('quotaCompare')}` : '';
  return `<dl class="quota-sources">${windows}${logins ? item(t('loginQuotaTitle'), t('loginQuotaSource') + compare) : ''}</dl>`;
}

function renderGateway(data) {
  const gateway = data.gateway;
  $('ai-gateway').hidden = !gateway;
  if (!gateway) return;
  const live = gateway.hosts.filter((host) => host.enabled).length;
  $('gateway-policy').textContent = `${gateway.revision ? t('policy', gateway.revision) : t('policyUnknown')} · ${t('hostCount', live)} · ${t('onePerHost')}`;
  renderGatewayChecks(gateway);
  rememberLoginChoices();
  $('gateway-hosts').innerHTML = gateway.hosts.map((host, index) => gatewayHostPanel(host, index, data.history24h)).join('');

  const usage = gateway.usage;
  $('gateway-plan').textContent = usage?.plan ? `ChatGPT ${usage.plan[0].toUpperCase()}${usage.plan.slice(1)} · Codex` : t('gatewayPlan');
  const windows = usage?.windows || [];
  const highest = windows.length ? Math.max(...windows.map((window) => window.usedPercent)) : null;
  $('gateway-usage-total').classList.toggle('warn', Boolean(usage && (!usage.fresh || quotaLabel(highest, usage.limitReached))));
  // A bare percentage hides which window it belongs to, so the headline always names it.
  const top = windows.filter((window) => window.usedPercent === highest).map(windowLabel);
  $('gateway-usage-total').textContent = highest == null ? '–' : [
    !usage.fresh && t('usagePrevious'), windows.length > 1 && t('usageHighest'), t('usageTop', t('list', top), highest),
  ].filter(Boolean).join(' · ');
  const bars = windows.map((window) => {
    // An old reading says nothing about the current level.
    const status = usage.fresh ? quotaLabel(window.usedPercent) : null;
    const level = !usage.fresh ? 'unknown' : window.usedPercent >= 100 ? 'danger' : window.usedPercent >= 70 ? 'warn' : '';
    return `<div class="pool"><div class="pool-head"><strong>${esc(windowLabel(window))}</strong>${status ? pill('warn', status) : ''}<b>${esc(t('used', window.usedPercent))}</b></div><div class="pool-track"><div class="pool-fill ${level}" style="width:${Math.min(100, window.usedPercent)}%"></div></div>${window.resetsAt ? `<div class="pool-foot">${esc(windowReset(window))}</div>` : ''}</div>`;
  }).join('');
  const source = usage?.checkedAt ? t('usageRead', ago(usage.checkedAt)) : t('usageNever');
  const note = `<p class="gateway-note ${usage?.fresh && !usage.limitReached ? '' : 'stale'}">${esc(usage?.fresh ? source : `${t('telemetryStale')}${source}`)}${usage?.limitReached ? ` ${esc(t('limitReached'))}` : ''}</p>`;
  $('gateway-usage').innerHTML = `${bars ? `<p class="gateway-note usage-scope">${esc(t('usageScope'))}</p><div class="pools">${bars}</div>` : `<div class="empty">${esc(t('noUsage'))}</div>`}${note}`;
  // Static <details>, like the check list: polling replaces its contents, never its open state.
  const sources = quotaSources(gateway);
  $('gateway-usage-source').hidden = !sources;
  $('gateway-usage-source-body').innerHTML = sources;
}

// ---------- attention & hero ----------
const alertIcon = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M12 9v4m0 4h.01M10.3 3.9 1.8 18a2 2 0 0 0 1.7 3h17a2 2 0 0 0 1.7-3L13.7 3.9a2 2 0 0 0-3.4 0z"/></svg>';
// Public impact first, followed by operator diagnostics.
const RANK = { product: 0, infra: 1, job: 2, unknown: 3, warn: 4 };

function collectIssues(data, remote, ctx) {
  const certWarn = data.thresholds?.certWarnDays ?? 21;
  const domainWarn = data.thresholds?.domainWarnDays ?? 30;
  const since = (id) => failingSince(id, data.history24h, ctx.anchor);
  const enabled = (data.gateway?.hosts || []).filter((host) => host.enabled);
  const hosts = enabled.filter((host) => host.agent && host.name && enabled.filter((node) => node.name === host.name).length === 1);
  return [
    ...(data.errors?.length ? [{ name: t('incomplete'), detail: t('collector'), level: 'warn', kind: 'collector', rank: RANK.warn, anchor: 'docker-panel', href: '#infrastructure' }] : []),
    ...data.services.filter((item) => !item.up).map((item) => ({ name: item.name, detail: diagnostic(item.detail), level: 'down', rank: RANK.infra, href: '#infrastructure', anchor: checkAnchor('docker', item.id), since: since(item.id) })),
    ...remoteIssues(remote, since, hosts, new Set(data.relatedChecks)),
    ...(data.gateway?.checks || []).filter((check) => !check.up).map((check) => {
      const status = gatewayCheckStatus(check, data.gateway.usage);
      const host = hosts.find((node) => node.checks.some((entry) => entry.id && entry.id === check.id) ||
        check.id === `gateway:${node.name}:probe` || check.id === `gateway:${node.name}:telemetry`);
      return {
        hostGroup: host?.name, name: gatewayCheckName(check), detail: gatewayCheckDetail(check, data.gateway.usage), href: '#ai-gateway',
        anchor: check.id ? checkAnchor('gateway', check.id) : 'gateway-checks', since: since(check.id),
        ...(status.quota ? { level: 'warn', kind: 'quota', rank: RANK.warn, severity: status.label }
          : { level: 'down', rank: RANK.infra }),
      };
    }),
    ...data.targets.filter((item) => !item.up).map((item) => ({ name: item.name, detail: item.statusCode ? `HTTP ${item.statusCode} · ${item.detail}` : item.detail, level: 'down', rank: RANK.product, href: '#products', anchor: `product-${item.id}`, since: since(item.id) })),
    ...(data.heartbeats || []).filter((job) => !job.up).map((job) => ({ name: job.name, detail: pingDetail(job, job.detail), severity: jobStatus(job), level: 'down', rank: RANK.job, href: '#jobs', anchor: checkAnchor('job', job.id), since: since(job.id) })),
    ...data.targets.filter((item) => item.up && item.degraded).map((item) => ({ name: item.name, detail: diagnostic(item.degradedReason) || t('slowFallback'), level: 'warn', kind: 'slow', severity: t('degraded'), rank: RANK.warn, href: '#products', anchor: `product-${item.id}` })),
    ...(data.certificates || []).filter((c) => expiredCertificate(c) || (c.ok && c.daysRemaining != null && c.daysRemaining <= certWarn)).map((c) => ({ name: t('tlsCert', c.host), detail: expiredCertificate(c) ? certificateRisk(c, ctx.anchor) : expiryLabel(c.daysRemaining), anchor: checkAnchor('cert', c.host), tlsExpired: expiredCertificate(c), severity: expiredCertificate(c) ? t('expired') : null, level: 'warn', kind: 'expiry', rank: RANK.warn, href: '#certificates' })),
    ...(data.domains || []).filter((d) => d.ok && d.daysRemaining != null && d.daysRemaining <= domainWarn).map((d) => ({ name: t('domainReg', d.domain), detail: expiryLabel(d.daysRemaining), anchor: checkAnchor('domain', d.domain), level: 'warn', kind: 'expiry', rank: RANK.warn, href: '#certificates' })),
    ...Object.entries(data.alertDelivery || {}).filter(([, status]) => !deliveryOk(status)).map(([id, status]) => ({ name: id === 'incident' ? t('incidentDelivery') : t('alertDelivery', id), detail: status?.lastError || (status?.configured ? t('deliveryUnverified') : t('webhookMissing')), level: 'warn', kind: 'delivery', rank: RANK.warn, anchor: checkAnchor('delivery', id), href: '#jobs' })),
  ].sort((a, b) => a.rank - b.rank);
}

// A silent agent is one incident, not one per item it used to report.
function remoteIssues(remote, since, hosts, relatedChecks) {
  const issues = [];
  for (const agentId of new Set(remote.map((item) => item.agentId))) {
    const items = remote.filter((item) => item.agentId === agentId);
    const { host, fresh } = items[0];
    // Only a one-to-one agent association can connect a remote report to a gateway.
    const nodes = hosts.filter((node) => node.agent === agentId);
    const hostGroup = nodes.length === 1 ? nodes[0].name : null;
    if (!fresh) {
      issues.push({ hostGroup, name: t('agentOffline', host), unknown: items.length, detail: t('agentOfflineDetail', ago(items[0].receivedAt), items.length), level: 'down', rank: RANK.unknown, href: '#infrastructure', anchor: checkAnchor('remote', items[0].id) });
      continue;
    }
    // Symptoms of a failed backup are already covered by its own incident.
    issues.push(...items.filter((item) => !item.up && !relatedChecks.has(item.id)).map((item) => ({ hostGroup, name: `${host} · ${remoteName(item)}`, detail: diagnostic(item.detail), level: 'down', rank: RANK.infra, href: '#infrastructure', anchor: checkAnchor('remote', item.id), since: since(item.id) })));
  }
  return issues;
}

// Items failing with the same error collapse into one card: five timeouts are one story.
function groupIssues(issues) {
  const groups = [];
  const byKey = new Map();
  for (const issue of issues) {
    const key = issue.hostGroup ? `host|${issue.hostGroup}`
      : issue.level === 'down' && !issue.unknown && issue.detail ? `${issue.href}|${issue.detail}` : null;
    const existing = key && byKey.get(key);
    if (existing) { existing.members.push(issue); continue; }
    const group = { ...issue, members: [issue] };
    if (key) byKey.set(key, group);
    groups.push(group);
  }
  return groups;
}

function earliest(members) {
  const known = members.map((member) => member.since).filter(Boolean);
  if (!known.length) return null;
  return known.reduce((first, since) => (since.whole || since.at < first.at ? since : first));
}

function issueLink(issue) {
  return issue.anchor ? '#' + encodeURIComponent(issue.anchor) : issue.href;
}

// All incident links share the same reading order, including checks inside a host group.
function incidentLink(item, name, cls = '') {
  const tone = item.unknown ? 'unknown' : item.level === 'warn' && !item.tlsExpired ? 'warning' : 'down';
  const section = item.unknown ? t('tileRemote') : navLinks.find((link) => link.hash === item.href)?.textContent;
  const timing = sinceText(item.since) || (item.level === 'down' && !item.unknown && item.rank !== RANK.job ? t('noStart') : '');
  return `<a class="${cls} incident-link" href="${esc(issueLink(item))}">
    <strong><small>${esc(section)}</small> ${esc(name)}</strong>
    <em class="${tone}">${esc(item.severity || t(tone))}</em>
    <span class="alert-detail">${esc(item.detail || t('needsReview'))}</span>
    ${timing ? `<span class="since num">${esc(timing)}</span>` : ''}
    <span class="incident-action">${esc(t('seeCheck'))} <i aria-hidden="true">›</i></span></a>`;
}

function hostAlert(group) {
  const title = `${group.hostGroup} · ${t('hostEvents', group.members.length)}`;
  const rows = group.members.map((item) => {
    const prefix = group.hostGroup + ' · ';
    const fullPrefix = t('gatewayTitle') + ' · ' + prefix;
    const name = item.name.startsWith(fullPrefix) ? item.name.slice(fullPrefix.length)
      : item.name.startsWith(prefix) ? item.name.slice(prefix.length) : item.name;
    return `<li>${incidentLink(item, name)}</li>`;
  });
  return `<article class="alert host-alert"><h3>${alertIcon}${esc(title)}</h3><ul>${rows.join('')}</ul></article>`;
}

function alertCard(group) {
  if (group.hostGroup && group.members.length > 1) return hostAlert(group);
  const cls = `alert ${group.tlsExpired ? 'expired' : group.unknown ? 'unknown' : group.level === 'warn' ? 'warn' : ''}`;
  if (group.members.length === 1) return incidentLink(group, group.name, cls);
  const section = navLinks.find((link) => link.hash === group.href)?.textContent;
  const since = sinceText(earliest(group.members));
  const sinceHtml = since ? `<span class="since num">${esc(since)}</span>` : '';
  const id = `attention-group-${encodeURIComponent(JSON.stringify([group.href, group.detail]))}`;
  const names = group.members.map((member) => member.name);
  const sameTime = group.members.every((member) => sinceText(member.since) === since);
  const title = group.rank === RANK.product ? t('affected', names.length)
    : t('groupNames', names, names.length);
  const members = group.members.map((member) => {
    const memberSince = sameTime ? '' : sinceText(member.since);
    return `<li><a href="${esc(issueLink(member))}">${esc(member.name)}</a>${memberSince ? `<span class="num">${esc(memberSince)}</span>` : ''}</li>`;
  }).join('');
  return `<details class="${cls} alert-group" id="${id}"${$(id)?.open ? ' open' : ''}><summary class="incident-link"><strong><small>${esc(section)}</small> ${esc(title)}</strong><em class="down">${esc(group.severity || t('down'))}</em><span class="alert-detail">${esc(group.detail)}</span>${sinceHtml}<span class="disclosure incident-action"><span>${esc(t('expand'))}</span><span>${esc(t('fold'))}</span></span></summary><ul class="alert-members">${members}</ul></details>`;
}

function renderAttention(issues) {
  const groups = groupIssues(issues);
  $('attention-section').hidden = issues.length === 0;
  $('attention-count').textContent = t('activeCount', groups.length);
  $('attention').innerHTML = collapse('attention', groups.map(alertCard), ATTENTION_LIMIT);
}

function tile(id, { up, total, slow = 0, unknown = 0, missing = false, quota = 0, tls = false, restricted = 0 }) {
  const down = total - up - unknown - quota;
  const notes = [tls && t('tlsBadge'), missing && t('unknown'), quota && t('quotaCount', quota), down && t('failedCount', down), slow && t('slowCount', slow),
    unknown && t('unknownChecks', unknown)].filter(Boolean);
  const summary = $(`summary-${id}`);
  const label = summary.previousElementSibling;
  const name = t(id === 'public' ? (tls || restricted ? 'probeRate' : 'passed') : label.dataset.i18n);
  label.innerHTML = `<span class="tile-label">${esc(name)}</span><span class="tile-short" aria-hidden="true">${esc(t('tileShort')[id])}</span>`;
  const meter = $(`meter-${id}`);
  const tile = meter.closest('.stat-tile');
  summary.innerHTML = total ? `${up}<small> / ${total}</small>` : '–';
  tile.querySelector('.tile-note')?.remove();
  if (notes.length) summary.insertAdjacentHTML('afterend', `<span class="tile-note">${esc(notes.join(' · '))}</span>`);
  tile.dataset.state = down ? 'bad' : unknown || missing ? 'unknown' : slow || quota || tls ? 'warn' : '';
  // Each colour spans only its own share of checks, including unknowns.
  const segments = [['up', up - slow], ['warn', slow + quota], ['bad', down], ['unknown', unknown]];
  meter.innerHTML = segments.filter(([, count]) => count > 0).map(([state, count]) =>
    `<i class="${state}" style="width:${100 * count / total}%"></i>`).join('');
}

let lastData = null;
let receivedAt = null;
let failed = false;
let outdated = false;

function renderClock() {
  const at = lastData?.checkedAt;
  const checked = Date.parse(at) > 0;
  const stale = checked && Date.now() - Date.parse(at) > 3 * POLL_MS;
  const dot = $('last-check').querySelector('.live-dot');
  const label = $('last-check').lastElementChild;
  label.removeAttribute('data-i18n');
  dot.classList.toggle('pending', !checked);
  dot.classList.toggle('offline', failed);
  dot.classList.toggle('stale', stale);
  label.textContent = (failed || stale) && checked ? t('lastKnown', timeOfDay(at))
    : failed ? t('offlineTitle') : checked ? t('updated', ago(at)) : lastData ? t('pendingTitle') : t('loading');
  const clock = $('mobile-clock');
  clock.hidden = !checked;
  clock.textContent = !checked ? '' : failed || stale ? t('recentCheck', timeOfDay(at)) : timeOfDay(at);
  clock.title = label.textContent;
  if (stale && !failed) $('global-detail').textContent = t('delayed', duration(Date.now() - Date.parse(at)));
  const time = $('state-time');
  time.hidden = !checked;
  time.textContent = !checked ? '' : failed || stale ? t('snapshotAt', dateTime(at)) : `${t('checked', ago(at))} · ${timeOfDay(at)}`;
  time.title = checked ? dateTime(at) : '';
  const changed = outdated !== stale;
  outdated = stale;
  return changed;
}

function setHero(state, title, detail) {
  const hero = $('global-state');
  hero.classList.remove('down', 'warn', 'maintenance', 'offline', 'pending');
  if (state) hero.classList.add(state);
  if ($('global-title').textContent !== title) $('global-title').textContent = title;
  $('global-detail').textContent = detail;
  document.title = `${title} · Sky Status`;
}

// Show only issues without a corresponding summary tile.
function renderOperations(down, warn, current) {
  const operations = $('ops-status');
  const parts = [];
  const add = (text, tone) => parts.push(`<span class="${tone}">${esc(text)}</span>`);
  const late = down.filter((issue) => issue.rank === RANK.job).length;
  if (late) add(t('lateCount', late), 'bad');
  const labels = { expiry: 'warnExpiry', delivery: 'warnDelivery' };
  for (const [kind, label] of Object.entries(labels)) {
    const count = warn.filter((issue) => issue.kind === kind && !issue.tlsExpired).length;
    if (count) add(t(label, count), 'warn');
  }
  operations.hidden = !current || !parts.length;
  operations.innerHTML = operations.hidden ? '' : parts.join('');
}

function renderGlobal(data, remote, issues, ctx) {
  const down = issues.filter((issue) => issue.level === 'down');
  const warn = issues.filter((issue) => issue.level === 'warn');
  const unavailable = down.filter((issue) => issue.rank === RANK.product).length;
  const unknown = remote.filter((item) => !item.fresh).length;
  const slow = warn.filter((issue) => issue.kind === 'slow').length;
  const expired = warn.filter((issue) => issue.tlsExpired);
  const current = ctx.checked && !failed && !outdated;
  const total = data.targets.length;
  const restricted = data.targets.filter(restrictedAccess).length;
  const impact = [
    total && (unavailable ? t('impact', unavailable, total) : restricted ? t('probeGroup', total, total) : t('checksPassed', total)),
    restricted && t('restrictedCount', restricted),
    slow && t('slowPart', slow),
  ].filter(Boolean).join(' · ');
  $('global-state').classList.toggle('has-issues', current && issues.length > 0);
  renderOperations(down, warn, current);
  const notice = $('maintenance-notice');
  notice.hidden = !current || !data.maintenance;
  notice.innerHTML = '';
  const hasChecks = data.targets.length || data.services.length || remote.length || data.heartbeats?.length ||
    data.gateway?.checks?.length || data.certificates?.length || data.domains?.length || Object.keys(data.alertDelivery || {}).length;
  if (failed || outdated) {
    setHero('offline', t(failed ? 'cachedTitle' : 'staleTitle'), failed ? t('cached') : t('delayed', duration(Date.now() - ctx.anchor)));
  } else if (!ctx.checked) {
    setHero('pending', t('pendingTitle'), t('pendingDetail'));
  } else if (data.maintenance) {
    const end = Date.parse(data.maintenance.end);
    const timing = Number.isFinite(end) ? t('ends', new Date(end).toLocaleString(locale(), {
      month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZoneName: 'short',
    }).replace(/\[(GMT[^\]]+)\]/, '$1')) : '';
    setHero('maintenance', t('maintenanceTitle'), [timing, impact].filter(Boolean).join('\n'));
    notice.innerHTML = [
      data.maintenance.reason && `<span><strong>${esc(t('rawNotice'))}</strong> · <bdi>${esc(data.maintenance.reason)}</bdi></span>`,
      `<span>${esc(t('during'))}${issues.length ? ' ' + esc(t('maintenanceUnknown')) : ''}</span>`,
    ].filter(Boolean).join('');
  } else if (unavailable) {
    setHero('down', t(unavailable >= 3 ? 'majorTitle' : 'partialTitle'), impact);
  } else if (expired.length) {
    setHero('down', t('tlsTitle'), restricted ? impact : total ? t('probeGroup', total, total) : '');
  } else if (slow) {
    setHero('warn', t('warnTitle'), impact);
  } else if (down.some((issue) => !issue.unknown)) {
    setHero('warn', t('internalTitle'), impact);
  } else if (unknown || data.errors?.length) {
    setHero('warn', t('incomplete'), impact);
  } else if (warn.length) {
    setHero('warn', t('attentionOnly'), impact);
  } else if (!hasChecks) {
    setHero('pending', t('noMonitors'), t('missingDetail'));
  } else if (restricted) {
    setHero('', t('allPassed'), impact);
  } else {
    setHero('', t('okTitle'), t('okDetail'));
  }
  if (current && expired.length) {
    const alert = document.createElement('span');
    alert.className = 'tls-risk';
    alert.textContent = expired.map((issue) => `${issue.name} · ${issue.detail}`).join(' · ') + ' ' + t('tlsSeparate');
    $('global-detail').append(alert);
  }
  const affected = data.targets.filter((target) => !target.up).map((target) => target.name);
  const preview = $('impact-names');
  preview.hidden = !affected.length || failed || outdated || !ctx.checked;
  preview.textContent = preview.hidden ? '' : `${t('affectedNames')} · ${t('groupNames', affected, affected.length)}`;
  const historical = (failed || outdated) && ctx.checked;
  document.body.classList.toggle('historical', historical);
  if (historical) $('summary').setAttribute('aria-describedby', 'state-time');
  else $('summary').removeAttribute('aria-describedby');
  for (const section of document.querySelectorAll('#dashboard > .section')) {
    const heading = section.querySelector('h2');
    heading?.querySelector('.snapshot-tag')?.remove();
    if (historical && heading) {
      const tag = document.createElement('span');
      tag.className = 'snapshot-tag';
      tag.textContent = t('snapshot');
      heading.append(tag);
    }
  }
  $('summary').hidden = !ctx.checked || !hasChecks;
  $('last-check').classList.toggle('disconnected', failed || outdated);
  $('last-check').hidden = !ctx.checked && !failed;
  $('summary-gateway').closest('a').hidden = !data.gateway;
  $('dashboard').hidden = !ctx.checked;
  document.querySelector('.site-nav').hidden = !ctx.checked;
  $('review-issues').hidden = !issues.length || !ctx.checked;
  $('review-issues').textContent = t(historical ? 'lastIssues' : 'issues');
  const gatewayChecks = data.gateway?.checks || [];
  tile('public', { up: data.targets.filter((item) => item.up).length, total, slow, restricted, tls: Boolean(expired.length) });
  tile('docker', { up: data.services.filter((item) => item.up).length, total: data.services.length, missing: Boolean(data.errors?.length) });
  tile('remote', { up: remote.filter((item) => item.up).length, total: remote.length, unknown });
  tile('gateway', { up: gatewayChecks.filter((check) => check.up).length, total: gatewayChecks.length,
    quota: issues.filter((issue) => issue.kind === 'quota').length });
}

// ---------- nav ----------
const navLinks = [...document.querySelectorAll('.site-nav a')];
function markSection() {
  const edge = document.querySelector('.site-header').getBoundingClientRect().bottom + 36;
  let active;
  for (const link of navLinks) {
    if (!link.hidden && $(link.hash.slice(1)).getBoundingClientRect().top <= edge) active = link;
  }
  if (scrollY > 0 && scrollY + innerHeight >= document.documentElement.scrollHeight - 2) active = navLinks.findLast((link) => !link.hidden);
  for (const link of navLinks) {
    link.classList.toggle('active', link === active);
    if (link === active) link.setAttribute('aria-current', 'location');
    else link.removeAttribute('aria-current');
  }
}
window.addEventListener('scroll', markSection, { passive: true });
window.addEventListener('resize', markSection);

// Hide links to sections that are not rendered, and mark each with its worst open issue.
function renderNav(issues) {
  for (const link of navLinks) {
    const href = link.getAttribute('href');
    link.hidden = Boolean(document.querySelector(href)?.hidden);
    const related = issues.filter((issue) => issue.href === href);
    const state = related.some((issue) => (issue.level === 'down' && !issue.unknown) || issue.tlsExpired) ? 'down' : related.length ? 'warn' : '';
    if (state) link.dataset.state = state; else delete link.dataset.state;
    link.setAttribute('aria-label', link.textContent + (state ? ` · ${t('activeCount', groupIssues(related).length)}` : ''));
  }
}

// ---------- load ----------
function render(data) {
  const focused = document.activeElement;
  const parent = focused.closest('#recoveries, .monitor, .alert-group, .row[id], .list, .attention-list, details[id]');
  const visibleJobIndex = focused.matches('#jobs-list > .row[id]') && inView(focused)
    ? [...$('jobs-list').children].indexOf(focused) : -1;
  const firstCheck = $('dashboard').hidden;
  const checkedAt = Date.parse(data.checkedAt || '');
  const checked = Number.isFinite(checkedAt) && checkedAt > 0;
  const expiredHosts = new Set((data.certificates || []).filter(expiredCertificate).map((cert) => cert.host.toLowerCase()));
  const ctx = { checked, anchor: checked ? checkedAt : Date.now(), expiredHosts };
  // Agents post independently between scheduled checks. Freeze the last
  // successful receipt time across retries, theme and language changes.
  const remote = remoteItems(data.agents, receivedAt);
  renderProducts(data, ctx);
  renderRecoveries(data, ctx);
  renderInfrastructure(data, remote);
  renderJobs(data);
  renderCertificates(data, ctx);
  renderGateway(data);
  const issues = collectIssues(data, remote, ctx);
  renderAttention(issues);
  renderGlobal(data, remote, issues, ctx);
  renderNav(issues);
  if (firstCheck && !$('dashboard').hidden) revealIncident(location.hash, { navigate: focused === document.body });
  else if (location.hash.startsWith('#check-')) markDestination();
  markSection();
  if (!focused.isConnected && parent?.id) {
    // A member may have become a standalone incident since the last poll.
    const replacement = $(parent.id);
    if (parent.matches('.alert-group') && focused.matches('a')) {
      restoreFocus(focused, $('attention'), -1);
    } else if (parent.matches('.alert-group') && !replacement) {
      const members = [...parent.querySelectorAll('a')];
      const destinations = new Set([...$('attention').querySelectorAll('a')].map((link) => link.href));
      const survivor = members.find((member) => destinations.has(member.href));
      if (survivor) restoreFocus(survivor, $('attention'), -1);
    } else restoreFocus(focused, replacement, visibleJobIndex);
  }
}

function inView(element) {
  const { top, bottom } = element.getBoundingClientRect();
  return bottom > document.querySelector('.site-header').getBoundingClientRect().bottom && top < innerHeight;
}

function unfold(target) {
  const folded = target.closest('[data-extra][hidden]');
  if (folded) setListExpanded(folded.parentElement, true);
}

// Repeat the panel and group names when they would otherwise be above the viewport.
function markDestination() {
  document.querySelector('.destination')?.remove();
  const row = fragmentTarget(location.hash);
  if (!row?.matches('.row[id]')) return;
  const panel = row.closest('.panel');
  const section = row.closest('.section').querySelector('h2').firstChild.textContent;
  const title = panel.querySelector('.panel-head h3')?.textContent;
  const job = row.closest('#jobs-list');
  const count = job ? t('jobsOnTime', $('jobs-total').textContent) : panel.querySelector('.panel-count')?.textContent;
  let group = row.closest('.host-start') || row.previousElementSibling;
  while (group && !group.matches('.group-title, .host-start')) group = group.previousElementSibling;
  const owner = group?.querySelector('span')?.textContent;
  const context = document.createElement('div');
  context.className = 'destination';
  context.textContent = [!job && section, title && count ? `${title} · ${count}` : title, owner].filter(Boolean).join(' › ');
  row.firstElementChild.prepend(context);
}

function fragmentTarget(hash) {
  if (!hash) return;
  let fragment = hash.slice(1);
  try { fragment = decodeURIComponent(fragment); } catch { /* literal percent sign */ }
  return $(fragment);
}

// Reveal folded rows before native anchor navigation, even on repeat clicks.
function revealIncident(hash, { beforeNavigation = false, navigate = true } = {}) {
  const target = fragmentTarget(hash);
  if (!target || !$('dashboard').contains(target)) return;
  unfold(target);
  const details = target.closest('details');
  if (details) details.open = true;
  if (target.closest('#gateway-checks')) focusGatewayGroup(target);
  if (!beforeNavigation) markDestination();
  if (!beforeNavigation && navigate) {
    target.focus({ preventScroll: true });
    target.scrollIntoView({ behavior: 'instant' });
  }
}

$('dashboard').addEventListener('click', (event) => {
  const link = event.target.closest('#attention a, #gateway-overview a[href^="#"]');
  if (link && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) revealIncident(link.hash, { beforeNavigation: true });
});
window.addEventListener('hashchange', () => {
  if (location.hash.startsWith('#check-')) revealIncident(location.hash);
  else document.querySelector('.destination')?.remove();
});

function restoreFocus(previous, container, visibleJobIndex) {
  if (!container) return;
  let next;
  if (previous.id === container.id) next = container;
  else if (previous.hasAttribute('data-key')) {
    next = [...container.children].find((row) => row.dataset.key === previous.dataset.key);
    if (next && !next.matches('button')) next.tabIndex = -1;
  } else if (previous.matches('a')) {
    const matches = [...container.querySelectorAll('a')].filter((link) => link.href === previous.href);
    // Relative times inside incident links may change while the keyboard stays on them.
    next = matches.length === 1 ? matches[0] : matches.find((link) => link.textContent === previous.textContent);
  } else {
    next = container.querySelector(previous.matches('.more') ? '.more' : previous.tagName);
  }
  if (!next) return;
  if (next.matches('a') && next.closest('.alert-group')) next.closest('.alert-group').open = true;
  // A recovered row can sort into the folded part of its list.
  unfold(next);
  next.focus({ preventScroll: true });
  // Follow a focused row only when the new order moved it out of a view it was in.
  if (visibleJobIndex >= 0 && $('jobs-list').children[visibleJobIndex] !== next && !inView(next)) {
    next.scrollIntoView({ block: 'center', behavior: 'instant' });
  }
}

function showStatus() {
  $('refresh').hidden = false;
  renderClock();
  if (lastData) render(lastData);
  else if (failed) setHero('offline', t('offlineTitle'), t('offlineDetail'));
}

async function load() {
  try {
    const response = await fetch('/api/status', { cache: 'no-store', signal: AbortSignal.timeout(15_000) });
    if (!response.ok) throw new Error('Status unavailable');
    const data = await response.json();
    if (!Array.isArray(data?.targets) || !Array.isArray(data.services)) throw new Error('Invalid snapshot');
    // Quota never pages, so the server keeps these checks up. The page still lists a warning as needing attention.
    for (const check of data.gateway?.checks || []) if (check.advisory) check.up = !check.warning;
    lastData = data;
    receivedAt = Date.now();
    failed = false;
  } catch {
    failed = true;
  }
  showStatus();
}

$('lang-toggle').addEventListener('click', () => {
  lang = lang === 'en' ? ZH : 'en';
  store.set(LANG_KEY, lang);
  applyStaticText();
  if (lastData || failed) showStatus();
});
applyStaticText();

// Poll once a minute while the tab is visible; a hidden tab stops polling and
// refreshes immediately when it comes back.
let pollTimer = null;
let inflight = null;
function refresh() {
  inflight ||= load().finally(() => { inflight = null; });
  return inflight;
}
function stopPolling() {
  clearTimeout(pollTimer);
  pollTimer = null;
}
function schedule() {
  stopPolling();
  if (document.hidden) return;
  pollTimer = setTimeout(() => refresh().then(schedule), POLL_MS);
}
document.addEventListener('visibilitychange', () => {
  if (document.hidden) stopPolling();
  else refresh().then(schedule);
});
$('refresh').addEventListener('click', async () => {
  if ($('refresh').getAttribute('aria-disabled') === 'true') return;
  stopPolling();
  $('refresh').setAttribute('aria-disabled', 'true');
  $('refresh').lastElementChild.textContent = t('refreshing');
  await refresh();
  $('refresh').removeAttribute('aria-disabled');
  $('refresh').lastElementChild.textContent = t('retry');
  $('sync-status').textContent = t(failed ? 'cachedTitle' : outdated ? 'staleTitle' : 'synced');
  schedule();
});
refresh().then(schedule);
setInterval(() => { if (!document.hidden && renderClock() && lastData) render(lastData); }, 15_000);
