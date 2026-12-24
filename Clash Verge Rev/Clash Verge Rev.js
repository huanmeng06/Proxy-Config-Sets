// Clash Verge Rev 全局扩展脚本。
// 网站规则都在仓库的 Rules/*.list 里改；组名和地区在“常用设置”里改。
// 下面的分流、Claude 防泄漏和 DNS 部分一般不用动。
//
// - 不附带任何落地节点。额外节点名字里带 ISP 的会作为链式出口，改名为 🔗🇺🇸 美国 … [ISP]。
// - 链式出口经过 📡 链式入口（自动选第一跳），Claude 只能走链式出口。
// - 普通 DNS 跟随 🐟 漏网之鱼，Claude 的 DNS 跟随 Claude 的出口；节点自身的解析保留订阅设置。

function main(config, profileName) {
  // ==================== 常用设置 ====================

  // 代理页显示的组名。
  const GROUP = {
    node: "🚀 节点选择",
    manual: "🚀 手动切换",
    saver: "💰 省流优先",
    direct: "🎯 全球直连",
    chainEntry: "📡 链式入口",
    telegram: "📲 电报消息",
    github: "🐙 GITHUB",
    chatgpt: "🤖 ChatGPT",
    claude: "🧠 Claude",
    gemini: "✨ Google AI",
    foreignAi: "🌍 国外 AI 及非直连 API",
    domesticAi: "🇨🇳 国内 AI 及直连 API",
    youtube: "📹 油管视频",
    microsoft: "Ⓜ️ 微软服务",
    appleMusic: "🎵 Apple Music",
    apple: "🍎 苹果服务",
    games: "🎮 游戏平台",
    ads: "🛑 广告拦截",
    fallback: "🐟 漏网之鱼",
    otherRegions: "🌐 其他地区",
    download: "⏬ 低倍率"
  };

  // 常用地区：每个地区一个自动测速组，按这里的顺序显示；其余国家都放进 🌐 其他地区。
  const REGIONS = [
    { flag: "🇭🇰", name: "香港", match: /香港|Hong ?Kong|\bHK\b|深港|沪港|京港/i },
    { flag: "🇸🇬", name: "狮城", match: /新加坡|[狮獅]城|Singapore|\bSG\b/i },
    { flag: "🇯🇵", name: "日本", match: /日本|东京|大阪|名古屋|埼玉|福冈|川日|泉日|沪日|深日|Japan|\bJP\b/i },
    { flag: "🇨🇳", name: "台湾", match: /[台臺][湾灣北]?|新[北竹]|彰化|高雄|Taiwan|\bTW\b/i },
    { flag: "🇺🇸", name: "美国", match: /美[国國]?|纽约|洛杉矶|硅谷|旧金山|圣何塞|西雅图|芝加哥|达拉斯|华盛顿|凤凰城|拉斯维加斯|波特兰|亚特兰大|迈阿密|United States|\bUSA?\b/i }
  ];

  // 测速地址与 YepFast 对齐，只用于显示延迟。
  const TEST_URL = "http://cp.cloudflare.com/generate_204";
  const RULES_BASE = "https://raw.githubusercontent.com/huanmeng06/Proxy-Config-Sets/refs/heads/main/Rules";

  // ==================== 节点整理 ====================

  // 即使订阅为空也生成拒绝链式出口，避免沿用订阅中的机场直出策略。
  if (!Array.isArray(config.proxies)) config.proxies = [];

  // 过滤订阅说明、流量统计、到期提醒等非代理节点。
  const excludeRegex = /(Data Left|Remain:|Traffic:|Expir[ey]|Reset|(\d[\d.]*\s*[MG]B[^\dA-Za-z]+|[:：]\s*)\d[\d.]*\s*GB(?![\dA-Za-z])|剩[余餘]流量|流量：|[到过過效]期|[时時][间間]|重置|分割线|残り使用容量|残りデータ通信量|有効期限|リセット|🔰 (ID|HSD|SNI):|📝 Gói:|最新[网網][站址]|官[网方]|获取|地址|群|更新)/i;
  config.proxies = config.proxies.filter(p => !excludeRegex.test(p.name));

  // 家宽节点不参与地区测速，只在手动切换和 AI 组里单独选。
  // 缩写仅用起始 \b + 结尾禁跟字母，避免漏掉 "HKBN01" 这类紧跟数字的命名。
  const homeRegex = /(🏠|家[宽寬]|家庭|住宅|民用|宽[带帶]|\b(?:Broadband|Residential|Home|HKBN|HGC|WTT|NTT|OCN|NURO|HiNet|Comcast|Xfinity|Spectrum|Verizon|Frontier|CenturyLink|Telstra|Optus)(?![A-Za-z]))/i;
  const lowRateRegex = /(下[载載]|download|省流|低倍率?|大流量|0\.[0-9]+\s*[xX×]|\.[0-9]+\s*[xX×]|0\.[0-9]+\s*倍)/i;
  const isHomeNode = (name) => homeRegex.test(name);
  const isLowRateNode = (name) => lowRateRegex.test(name);
  const findRegion = (name) => REGIONS.find(region => region.match.test(name));
  // 取出订阅原名里自带的国旗；国旗由两个区域指示符组成。
  const originalFlag = (name) => [...name].filter(ch => ch >= "\u{1F1E6}" && ch <= "\u{1F1FF}").slice(0, 2).join("");

  // 链式出口：名字带 ISP 的额外节点，以及订阅里明确写了“链式”的节点。
  const isIspProxy = (proxy) => /ISP/i.test(proxy.name);
  const isChainProxy = (proxy) => isIspProxy(proxy) || /链式/.test(proxy.name);

  const formatIspName = (raw) => {
    const region = findRegion(raw);
    let rest = raw.replace(/ISP/ig, " ").replace(/[^一-龥a-zA-Z0-9\s\-._]/g, " ");
    if (region) rest = rest.replace(region.match, " ").split(region.name).join(" ");
    const body = [region ? region.name : "", ...rest.split(/\s+/)].filter(Boolean).join(" ");
    return `🔗${region ? region.flag : originalFlag(raw)} ${body ? `${body} ` : ""}[ISP]`;
  };

  // 统一节点名：家宽 🏠、国旗、低倍率 ⏬ 按需叠加在最前面。重名时追加序号。
  // 整理名称时可能移除城市名，先按原名记录纽约出口。
  const newYorkIsps = config.proxies.filter(proxy => isIspProxy(proxy) && /纽约|New\s*York/i.test(proxy.name));
  const nameCounts = new Map();
  config.proxies.forEach(proxy => {
    const raw = String(proxy.name || "");
    let name;
    if (isIspProxy({ name: raw })) {
      name = formatIspName(raw);
    } else {
      const clean = raw.replace(/[^一-龥a-zA-Z0-9\s\-\.\_\(\)\[\]\|×]/g, "").trim();
      const region = findRegion(clean);
      const lowRate = isLowRateNode(clean);
      const flag = region ? region.flag : (lowRate ? "" : originalFlag(raw));
      const badges = `${isHomeNode(clean) ? "🏠" : ""}${flag}${lowRate ? "⏬" : ""}`;
      name = [badges, clean].filter(Boolean).join(" ") || "未命名节点";
    }
    const count = (nameCounts.get(name) || 0) + 1;
    nameCounts.set(name, count);
    proxy.name = count === 1 ? name : `${name} (${count})`;
  });

  const newYorkNames = newYorkIsps.map(proxy => proxy.name);
  const ispProxies = config.proxies.filter(isIspProxy);
  const chainNames = config.proxies.filter(isChainProxy)
    .sort((a, b) => Number(isIspProxy(a)) - Number(isIspProxy(b)))
    .map(proxy => proxy.name);
  const airportNames = config.proxies.filter(proxy => !isChainProxy(proxy)).map(proxy => proxy.name);
  const lowRateNames = airportNames.filter(isLowRateNode);

  // ==================== 策略组 ====================

  const unique = (items) => [...new Set((items || []).filter(item => item != null && item !== ""))];
  // 把第一个匹配的候选提到最前面，作为默认选择。
  const preferFirst = (choices, pattern) => {
    const match = choices.find(choice => pattern.test(choice));
    return match ? unique([match, ...choices]) : choices;
  };
  const selectGroup = (name, proxies) => ({ name, type: "select", proxies: unique(proxies) });
  const autoGroup = (type, name, proxies, options) => ({
    name,
    type,
    url: TEST_URL,
    timeout: 3000,
    "expected-status": 204,
    "max-failed-times": 3,
    ...options,
    proxies
  });

  // 地区组按实际节点生成，没有节点的地区不显示。
  // 只归类一次。AI 手选保留家宽，地区测速排除家宽，两者均排除低倍率。
  const byRegion = new Map(REGIONS.map(region => [`${region.flag} ${region.name}节点`, []]));
  byRegion.set(GROUP.otherRegions, []);
  for (const name of airportNames) {
    if (isLowRateNode(name)) continue;
    const region = REGIONS.find(item => name.includes(item.flag)) || findRegion(name);
    const group = region ? `${region.flag} ${region.name}节点` : GROUP.otherRegions;
    byRegion.get(group).push(name);
  }
  const regionGroups = [];
  for (const [group, names] of byRegion) {
    const nodes = names.filter(name => !isHomeNode(name));
    if (!nodes.length) continue;
    regionGroups.push(group === GROUP.otherRegions
      ? selectGroup(group, nodes)
      : autoGroup("url-test", group, nodes, { interval: 3600, tolerance: 50, lazy: true }));
  }

  const regionChoices = regionGroups.map(group => group.name);
  const HK_GROUP = "🇭🇰 香港节点";
  const hkChoice = regionChoices.filter(name => name === HK_GROUP);

  // 没有低倍率节点时，不创建省流优先和低倍率，相关服务组默认走香港。
  const hasLowRate = lowRateNames.length > 0;
  const lowRateChoice = hasLowRate ? [GROUP.download] : [];
  const saverChoice = hasLowRate ? [GROUP.saver] : [];

  // AI 和链式入口共用地区顺序。其他地区只展开单节点。
  const regionalChoices = (order) => ({
    groups: order.filter(group => group !== GROUP.otherRegions && regionChoices.includes(group)),
    nodes: order.flatMap(group => byRegion.get(group))
  });
  const regions = regionalChoices([...byRegion.keys()]);
  const chatgptRegions = regionalChoices(preferFirst([...byRegion.keys()].filter(group => group !== HK_GROUP), /台湾节点/));
  const aiChoices = ({ groups, nodes }) => {
    // 无地区测速组时避免将纽约 ISP 变成默认出口。
    const prefix = !groups.length && (newYorkNames.length || !nodes.length) ? ["REJECT"] : groups;
    return [...prefix, ...newYorkNames, GROUP.direct, ...nodes];
  };
  // Claude 只能走设置了 dialer-proxy 的 ISP 出口，没有就拒绝。
  const claudeNames = preferFirst(ispProxies.map(isp => isp.name), /纽约|New\s*York/i);

  // 每组的第一项是默认值；后面先排功能项，再排地区，低倍率最后。
  // 国外组不直接放 DIRECT，避免业务走代理而 DNS 却回到本地网络。
  const serviceCore = [...(hasLowRate ? saverChoice : hkChoice), GROUP.node, GROUP.manual, GROUP.direct, ...regionChoices];
  const serviceChoices = [...serviceCore, ...newYorkNames, ...lowRateChoice];
  // 国内 AI 使用独立可切换组；全球直连置首，作为默认出口。
  const domesticAiChoices = unique([GROUP.direct, ...serviceChoices]);

  const proxyGroups = [
    selectGroup(GROUP.node, [...regionChoices, GROUP.manual, ...chainNames, ...lowRateChoice]),
    selectGroup(GROUP.manual, airportNames.length > 0 ? preferFirst(airportNames, /香港\s*0?1/i) : ["DIRECT"])
  ];

  // 省流优先平时走低倍率，连不上时依次回退到香港、狮城，恢复后自动切回。
  if (hasLowRate) {
    proxyGroups.push(autoGroup("fallback", GROUP.saver, [
      GROUP.download,
      ...[HK_GROUP, "🇸🇬 狮城节点"].filter(name => regionChoices.includes(name))
    ], { interval: 120, lazy: false }));
  }

  // 可切换的 DIRECT 包装组；备选只用机场节点，避免绕回链式入口。
  proxyGroups.push(selectGroup(GROUP.direct, ["DIRECT", GROUP.manual]));

  // 第一跳按低倍率、地区组、全球直连、单节点回退。不能引用依赖本组的 ISP 出口。
  if (chainNames.length > 0) {
    proxyGroups.push(autoGroup("fallback", GROUP.chainEntry, [
      ...lowRateChoice,
      ...regions.groups,
      GROUP.direct,
      ...regions.nodes
    ], { interval: 120, lazy: false }));
  }
  ispProxies.forEach(isp => { isp["dialer-proxy"] = GROUP.chainEntry; });

  proxyGroups.push(
    selectGroup(GROUP.chatgpt, aiChoices(chatgptRegions)),
    selectGroup(GROUP.claude, claudeNames.length > 0 ? claudeNames : ["REJECT"]),
    selectGroup(GROUP.gemini, aiChoices(regions)),
    selectGroup(GROUP.foreignAi, aiChoices(regions)),
    selectGroup(GROUP.domesticAi, domesticAiChoices),
    selectGroup(GROUP.telegram, serviceChoices),
    selectGroup(GROUP.github, serviceChoices),
    selectGroup(GROUP.appleMusic, [GROUP.direct, ...serviceChoices]),
    ...[GROUP.youtube, GROUP.microsoft, GROUP.apple, GROUP.games]
      .map(name => selectGroup(name, serviceChoices)),
    selectGroup(GROUP.ads, ["REJECT", "DIRECT"]),
    selectGroup(GROUP.fallback, [GROUP.node, ...saverChoice, GROUP.manual, GROUP.direct, ...regionChoices, ...chainNames, ...lowRateChoice]),
    ...regionGroups
  );
  if (hasLowRate) {
    proxyGroups.push(autoGroup("url-test", GROUP.download, lowRateNames, { interval: 120, tolerance: 100, lazy: false }));
  }
  // 内置图标不依赖 CSS。固定到包含五张 PNG 的提交，合并前也能下载。
  const iconBase = "https://raw.githubusercontent.com/huanmeng06/Proxy-Config-Sets/cc9d75198e964115706c4b8ab8f42d0031a96c43/Clash%20Verge%20Rev/icons";
  const sections = new Map([
    [GROUP.node, "base"],
    [GROUP.chatgpt, "ai"],
    [GROUP.telegram, "apps"],
    [GROUP.ads, "rules"],
    [regionGroups.length ? regionGroups[0].name : GROUP.download, "regions"]
  ]);
  let section;
  for (const group of proxyGroups) {
    section = sections.get(group.name) || section;
    group.icon = `${iconBase}/${section}.png`;
  }
  config["proxy-groups"] = proxyGroups;

  config["unified-delay"] = true;
  config["tcp-concurrent"] = true;
  config["keep-alive-idle"] = 30;
  config["keep-alive-interval"] = 30;
  config["disable-keep-alive"] = false;
  config["find-process-mode"] = "always";
  delete config["global-client-fingerprint"];
  const utlsTypes = new Set(["vmess", "vless", "trojan", "anytls"]);
  config.proxies.forEach(proxy => {
    if (!proxy || proxy["client-fingerprint"]) return;
    const type = String(proxy.type || "").toLowerCase();
    if (utlsTypes.has(type) || proxy.tls === true || proxy["reality-opts"]) {
      proxy["client-fingerprint"] = "chrome";
    }
  });
  config.profile = {
    ...(config.profile || {}),
    "store-selected": true,
    "store-fake-ip": true
  };

  // 规则集统一走仓库根目录 Rules，确保 Clash 与 QX/Shadowrocket 使用同一批分流。
  const ruleProviderUrls = {
    // BEGIN GENERATED RULE PROVIDERS
    "ChatGPT": `${RULES_BASE}/chatgpt.list`,
    "Claude": `${RULES_BASE}/claude.list`,
    "BanAD": `${RULES_BASE}/ads.list`,
    "BanProgramAD": `${RULES_BASE}/app-clean.list`,
    "Reject": `${RULES_BASE}/reject.list`,
    "Gemini": `${RULES_BASE}/gemini.list`,
    "Grok": `${RULES_BASE}/grok.list`,
    "DomesticAI": `${RULES_BASE}/ai-domestic.list`,
    "ForeignAI": `${RULES_BASE}/ai-foreign.list`,
    "OpenAIFallback": `${RULES_BASE}/openai-fallback.list`,
    "GitHub": `${RULES_BASE}/github.list`,
    "GoogleFCM": `${RULES_BASE}/google-fcm.list`,
    "MicrosoftStore": `${RULES_BASE}/microsoft-store.list`,
    "Bing": `${RULES_BASE}/microsoft-bing.list`,
    "OneDrive": `${RULES_BASE}/microsoft-drive.list`,
    "Microsoft": `${RULES_BASE}/microsoft.list`,
    "AppleMusic": `${RULES_BASE}/apple-music.list`,
    "Apple": `${RULES_BASE}/apple.list`,
    "ICloudStorage": `${RULES_BASE}/icloud-storage.list`,
    "BilibiliHMT": `${RULES_BASE}/bilibili.list`,
    "Bahamut": `${RULES_BASE}/bahamut.list`,
    "YouTube": `${RULES_BASE}/youtube.list`,
    "ProxyMedia": `${RULES_BASE}/global-media.list`,
    "ChinaMedia": `${RULES_BASE}/domestic-media.list`,
    "Telegram": `${RULES_BASE}/telegram.list`,
    "Games": `${RULES_BASE}/games.list`,
    "DirectGroup": `${RULES_BASE}/direct.list`,
    "ProxyGFWlist": `${RULES_BASE}/proxy.list`
    // END GENERATED RULE PROVIDERS
  };

  const inheritedRuleProviders = config["rule-providers"] && typeof config["rule-providers"] === "object"
    ? config["rule-providers"]
    : {};
  config["rule-providers"] = { ...inheritedRuleProviders };
  const getRuleProviderPath = (name) => `./rulesets/Proxy-Config-Sets/${name}.list`;

  for (const [name, url] of Object.entries(ruleProviderUrls)) {
    config["rule-providers"][name] = {
      type: "http",
      behavior: "classical",
      format: "text",
      path: getRuleProviderPath(name),
      url: url,
      interval: 86400
    };
  }

  // ChinaMax 是生成区之外的第三方国内兜底。
  const chinaMaxBase = "https://raw.githubusercontent.com/blackmatrix7/ios_rule_script/master/rule/Clash/ChinaMax";
  for (const [name, file, behavior] of [
    ["ChinaMax", "ChinaMax.yaml", "classical"],
    ["ChinaMaxDomain", "ChinaMax_Domain.yaml", "domain"],
    ["ChinaMaxIP", "ChinaMax_IP.yaml", "ipcidr"]
  ]) {
    config["rule-providers"][name] = {
      type: "http",
      behavior,
      format: "yaml",
      path: `./rulesets/Proxy-Config-Sets/${name}.yaml`,
      url: `${chinaMaxBase}/${file}`,
      interval: 86400
    };
  }

  // 不依赖远端下载或缓存；保留核心域名的额外显式保护。
  const claudeLocal = [
    // BEGIN GENERATED CLAUDE LOCAL
    "DOMAIN-KEYWORD,anthropic",
    "DOMAIN-KEYWORD,claude",
    "DOMAIN-SUFFIX,anthropic.com",
    "DOMAIN-SUFFIX,claude.ai",
    "DOMAIN-SUFFIX,claude.com",
    "DOMAIN-SUFFIX,claude.app",
    "DOMAIN-SUFFIX,clau.de",
    "DOMAIN-SUFFIX,claudemcpclient.com",
    "DOMAIN-SUFFIX,claudemcpcontent.com",
    "DOMAIN-SUFFIX,claudeusercontent.com",
    "DOMAIN,servd-anthropic-website.b-cdn.net",
    "DOMAIN,anthropic.com.cdn.cloudflare.net",
    "DOMAIN,anthropic.auth0.com",
    "DOMAIN,anthropic-com.ghost.io",
    "DOMAIN-SUFFIX,sentry.io",
    "DOMAIN-SUFFIX,statsigapi.net",
    "DOMAIN-SUFFIX,statsig.com",
    "DOMAIN-SUFFIX,featureassets.org",
    "DOMAIN-SUFFIX,prodregistryv2.org",
    "DOMAIN-SUFFIX,intercom.io",
    "DOMAIN-SUFFIX,intercomcdn.com",
    "DOMAIN,browser-intake-us5-datadoghq.com",
    "DOMAIN,cdn.usefathom.com",
    "DOMAIN-SUFFIX,ddog-gov.com",
    "DOMAIN-KEYWORD,datadoghq",
    "DOMAIN-KEYWORD,datadog",
    "DOMAIN-SUFFIX,sift.com",
    "DOMAIN-SUFFIX,siftscience.com",
    "DOMAIN-KEYWORD,sift",
    "DOMAIN,fcmtoken.googleapis.com",
    "DOMAIN-SUFFIX,stripe.com",
    "DOMAIN-SUFFIX,stripecdn.com",
    "DOMAIN-SUFFIX,stripe.network",
    "DOMAIN-SUFFIX,link.com",
    "DOMAIN-SUFFIX,hcaptcha.com",
    "DOMAIN-SUFFIX,proton.me",
    "DOMAIN-SUFFIX,protonmail.com",
    "DOMAIN-SUFFIX,protonmail.ch",
    "DOMAIN-SUFFIX,pm.me",
    "DOMAIN-SUFFIX,protonweb.com",
    "DOMAIN-SUFFIX,protonstatus.com",
    "DOMAIN-SUFFIX,protontech.ch",
    "DOMAIN-SUFFIX,simplelogin.io",
    "DOMAIN-SUFFIX,simplelogin.co",
    "DOMAIN-SUFFIX,simplelogin.com",
    "DOMAIN-SUFFIX,simplelogin.fr",
    "DOMAIN-SUFFIX,slmail.me",
    "DOMAIN-SUFFIX,passmail.com",
    "DOMAIN-SUFFIX,passmail.net",
    "DOMAIN-SUFFIX,passinbox.com",
    "DOMAIN-SUFFIX,passfwd.com",
    "DOMAIN-SUFFIX,aleeas.com",
    "DOMAIN-SUFFIX,silomails.com",
    "DOMAIN-SUFFIX,slmails.com",
    "DOMAIN-SUFFIX,dralias.com",
    "DOMAIN-SUFFIX,withpersona.com",
    "DOMAIN-SUFFIX,persona.com",
    "IP-CIDR,160.79.104.0/21,no-resolve",
    "IP-CIDR6,2607:6bc0::/32,no-resolve",
    "IP-ASN,399358,no-resolve",
    "IP-CIDR,34.8.0.0/16,no-resolve",
    // END GENERATED CLAUDE LOCAL
  ];
  config["rule-providers"].ClaudeLocal = { type: "inline", behavior: "classical", payload: claudeLocal };
  const CLAUDE_CORE = ["anthropic.com", "claude.ai", "claude.com", "claudeusercontent.com"];
  const claudeProcessNames = [
    "Claude",
    "Claude Helper",
    "Claude Helper (GPU)",
    "Claude Helper (Plugin)",
    "Claude Helper (Renderer)",
    "claude",
    "Claude Code",
    "Proton Mail",
    "Proton Mail Bridge"
  ];
  // ChatGPT.app 内置 Codex CLI，进程名是 Codex/codex。
  // 先匹配官方域名和已知 API，最后用 ChatGPT 路径和进程名兜底。
  const chatgptProcessNames = [
    "ChatGPT",
    "ChatGPT Helper",
    "ChatGPT Helper (GPU)",
    "ChatGPT Helper (Plugin)",
    "ChatGPT Helper (Renderer)",
    "Codex",
    "codex"
  ];

  // WebRTC 与 Claude 的拒绝规则必须先于相关的分流规则。
  config["rules"] = [
    // 内联覆盖截图中的 STUN 服务，不依赖远端规则缓存。
    `DOMAIN,stun.chat.bilibili.com,REJECT`,
    `DOMAIN,stun.miwifi.com,REJECT`,
    // 端口规则覆盖只剩目标 IP 的 STUN，也会影响使用这些端口的语音和游戏。
    `AND,((NETWORK,udp),(DST-PORT,3478)),REJECT`,
    `AND,((NETWORK,udp),(DST-PORT,19302)),REJECT`,
    `AND,((NETWORK,udp),(DST-PORT,19305)),REJECT`,

    `IP-CIDR,10.0.0.0/8,DIRECT,no-resolve`,
    `IP-CIDR,100.64.0.0/10,DIRECT,no-resolve`,
    `IP-CIDR,127.0.0.0/8,DIRECT,no-resolve`,
    `IP-CIDR,169.254.0.0/16,DIRECT,no-resolve`,
    `IP-CIDR,172.16.0.0/12,DIRECT,no-resolve`,
    `IP-CIDR,192.168.0.0/16,DIRECT,no-resolve`,
    // 微信无法区分主程序与小程序；按用户要求，微信及其 Helper 全部直连。
    `PROCESS-NAME,WeChat,DIRECT`,
    `PROCESS-NAME,WeChat Helper,DIRECT`,
    `PROCESS-PATH-REGEX,(?i)/WeChat\\.app/,DIRECT`,
    `DOMAIN-SUFFIX,weixin.qq.com,DIRECT`,
    `DOMAIN-SUFFIX,qq.com,DIRECT`,
    `DOMAIN-SUFFIX,wechat.com,DIRECT`,

    // Claude/Anthropic: UDP/QUIC 强制失败回落到 TCP；进程规则只覆盖 Claude，不覆盖 ChatGPT/Codex。
    `AND,((RULE-SET,ClaudeLocal),(NETWORK,udp)),REJECT`,
    `AND,((RULE-SET,Claude),(NETWORK,udp)),REJECT`,
    `AND,((GEOSITE,anthropic),(NETWORK,udp)),REJECT`,
    ...CLAUDE_CORE.map(domain => `AND,((DOMAIN-SUFFIX,${domain}),(NETWORK,udp)),REJECT`),
    `AND,((PROCESS-PATH-REGEX,(?i)/Claude\\.app/),(NETWORK,udp)),REJECT`,
    ...claudeProcessNames.map(name => `AND,((PROCESS-NAME,${name}),(NETWORK,udp)),REJECT`),
    `PROCESS-PATH-REGEX,(?i)/Claude\\.app/,${GROUP.claude}`,
    ...claudeProcessNames.map(name => `PROCESS-NAME,${name},${GROUP.claude}`),
    // ChatGPT / Claude 有意放在共享规则最前，优先命中专用组。
    `RULE-SET,ChatGPT,${GROUP.chatgpt}`,
    `GEOSITE,anthropic,${GROUP.claude}`,
    `RULE-SET,ClaudeLocal,${GROUP.claude}`,
    `RULE-SET,Claude,${GROUP.claude}`,
    `IP-CIDR,160.79.104.0/21,${GROUP.claude},no-resolve`,

    `RULE-SET,BanAD,${GROUP.ads}`,
    `RULE-SET,BanProgramAD,${GROUP.ads}`,
    `RULE-SET,Reject,REJECT`,
    // `DOMAIN,codex-reset.com,REJECT`,

    `RULE-SET,Gemini,${GROUP.gemini}`,
    `RULE-SET,Grok,${GROUP.foreignAi}`,
    `RULE-SET,DomesticAI,${GROUP.domesticAi}`,
    `RULE-SET,ForeignAI,${GROUP.foreignAi}`,
    `RULE-SET,OpenAIFallback,${GROUP.chatgpt}`,
    `PROCESS-PATH-REGEX,(?i)/ChatGPT\\.app/,${GROUP.chatgpt}`,
    ...chatgptProcessNames.map(name => `PROCESS-NAME,${name},${GROUP.chatgpt}`),
    `RULE-SET,GitHub,${GROUP.github}`,
    `RULE-SET,GoogleFCM,${GROUP.node}`,

    // 商店、Bing、OneDrive 和通用 Microsoft 规则统一进入微软服务组。
    `RULE-SET,MicrosoftStore,${GROUP.microsoft}`,
    `RULE-SET,Bing,${GROUP.microsoft}`,
    `RULE-SET,OneDrive,${GROUP.microsoft}`,
    `RULE-SET,Microsoft,${GROUP.microsoft}`,
    `RULE-SET,AppleMusic,${GROUP.appleMusic}`,
    `RULE-SET,Apple,${GROUP.apple}`,
    `RULE-SET,ICloudStorage,${GROUP.apple}`,
    `RULE-SET,BilibiliHMT,${GROUP.direct}`,
    `RULE-SET,Bahamut,${GROUP.node}`,
    `RULE-SET,YouTube,${GROUP.youtube}`,
    `RULE-SET,ProxyMedia,${GROUP.node}`,
    `RULE-SET,ChinaMedia,${GROUP.direct}`,
    `RULE-SET,Telegram,${GROUP.telegram}`,
    `RULE-SET,Games,${GROUP.games}`,

    // 共享规则先匹配专用组，再进入可切换的全球直连组。
    `RULE-SET,DirectGroup,${GROUP.direct}`,
    `RULE-SET,ProxyGFWlist,${GROUP.node}`,
    `RULE-SET,ChinaMax,${GROUP.direct}`,
    `RULE-SET,ChinaMaxDomain,${GROUP.direct}`,
    `RULE-SET,ChinaMaxIP,${GROUP.direct},no-resolve`,
    `GEOIP,CN,${GROUP.direct}`,
    `MATCH,${GROUP.fallback}`
  ];

  // 保留订阅专用节点 DNS；这些 DNS 服务自身的域名用 IP 地址 DoH 启动解析。
  // 普通 DNS 经机场加密解析，只有 Claude DNS 使用落地 ISP。
  // TUN 堆栈和严格路由由应用设置管理，不再添加网段排除。
  config.ipv6 = false;

  const inheritedTun = { ...(config.tun || {}) };
  delete inheritedTun.stack;

  config.tun = {
    ...inheritedTun,
    "auto-route": inheritedTun["auto-route"] !== false,
    "auto-detect-interface": inheritedTun["auto-detect-interface"] !== false,
    "strict-route": inheritedTun["strict-route"] === true,
    "ipv6": false,
    "dns-hijack": unique([
      ...(Array.isArray(inheritedTun["dns-hijack"]) ? inheritedTun["dns-hijack"] : []),
      "any:53", "tcp://any:53"
    ]),
    "route-exclude-address": []
  };

  const inheritedDns = config.dns || {};
  // DoH 丢弃 SVCB/HTTPS（TYPE64/65），避免 Claude 从 DNS 学到 h3/ECH。
  // mihomo 的写法是加在 nameserver URL 的 # 后面，不是 dns 根级字段。
  const QTYPE_DROP = "disable-qtype-64=true&disable-qtype-65=true";
  const withQtypeDrop = (server) => server.includes("#") ? `${server}&${QTYPE_DROP}` : `${server}#${QTYPE_DROP}`;
  // 普通查询跟随漏网之鱼当前出口；国内和业务 policy 在后面显式覆盖。
  // Claude 与相关服务仍通过链式 DoH，与落地出口对齐。
  // 节点自身的域名解析仍使用独立 bootstrap DNS，避免代理建立前出现循环依赖。
  const dnsForGroup = (group) => [
    `https://1.1.1.1/dns-query#${group}`,
    `https://8.8.8.8/dns-query#${group}`
  ].map(withQtypeDrop);
  const chinaDnsForGroup = group => [
    `https://223.5.5.5/dns-query#${group}`,
    `https://1.12.12.12/dns-query#${group}`
  ].map(withQtypeDrop);
  const directChinaDns = chinaDnsForGroup("DIRECT");
  const asList = (value) => value == null ? [] : (Array.isArray(value) ? value : [value]);
  const inheritedProxyServerNS = unique(asList(inheritedDns["proxy-server-nameserver"]));
  // 未分类国外域名跟随“漏网之鱼”当前选择；选 ISP 节点时，DNS 也走同一条链。
  const ordinaryDns = dnsForGroup(GROUP.fallback);
  const inheritedFakeIpFilter = Array.isArray(inheritedDns["fake-ip-filter"])
    ? inheritedDns["fake-ip-filter"]
    : [];

  // 域名走哪个组，就用哪个组解析。域名一律引用 Rules 里的规则集，不在这里另写；顺序和分流规则一致。
  const claudeDns = dnsForGroup(GROUP.claude);
  const priorityDnsPolicy = {
    ...Object.fromEntries(CLAUDE_CORE.map(domain => [`+.${domain}`, claudeDns])),
    "geosite:anthropic": claudeDns,
    "rule-set:ChatGPT": dnsForGroup(GROUP.chatgpt),
    "rule-set:ClaudeLocal,Claude": claudeDns,
    "rule-set:Gemini": dnsForGroup(GROUP.gemini),
    "rule-set:AppleMusic": chinaDnsForGroup(GROUP.appleMusic),
    "rule-set:DomesticAI": chinaDnsForGroup(GROUP.domesticAi)
  };
  // 已知 API 先于 OpenAI 关键词，两者均优先于订阅自带的 DNS。
  Object.assign(priorityDnsPolicy, {
    "rule-set:Grok,ForeignAI": dnsForGroup(GROUP.foreignAi),
    "rule-set:OpenAIFallback": dnsForGroup(GROUP.chatgpt)
  });
  const serviceDnsPolicy = {
    // 国内域名走直连国内加密 DNS。
    "geosite:cn": directChinaDns,
    "rule-set:GitHub": dnsForGroup(GROUP.github),
    "rule-set:GoogleFCM": dnsForGroup(GROUP.node),
    "rule-set:MicrosoftStore,Bing,OneDrive,Microsoft": dnsForGroup(GROUP.microsoft),
    "rule-set:Apple,ICloudStorage": dnsForGroup(GROUP.apple),
    "rule-set:BilibiliHMT": directChinaDns,
    "rule-set:Bahamut": dnsForGroup(GROUP.node),
    "rule-set:YouTube": dnsForGroup(GROUP.youtube),
    "rule-set:ProxyMedia": dnsForGroup(GROUP.node),
    "rule-set:Telegram": dnsForGroup(GROUP.telegram),
    "rule-set:Games": dnsForGroup(GROUP.games),
    "rule-set:ProxyGFWlist": dnsForGroup(GROUP.node),
    // 兜底：gfw 收录 claude.ai、chatgpt.com 等，必须排在全部业务策略之后。
    "geosite:gfw": ordinaryDns,
    "rule-set:ChinaMaxDomain": directChinaDns
  };
  // 保留订阅自带的 policy，同名条目以脚本为准。
  const inheritedPolicy = inheritedDns["nameserver-policy"] && typeof inheritedDns["nameserver-policy"] === "object"
    ? inheritedDns["nameserver-policy"]
    : {};
  // 清除父域、子域、通配符及关键词冲突，避免订阅覆盖专用 DNS。
  const protectedDomains = claudeLocal.filter(rule => /^DOMAIN(-SUFFIX|-KEYWORD)?,/.test(rule))
    .map(rule => rule.split(","));
  const overlapsClaude = key => key.toLowerCase().split(",").some(raw => {
    const domain = raw.trim().replace(/^[+*.]+|\.+$/g, "");
    if (!domain || domain.includes(":") || domain.includes("/")) return false;
    return protectedDomains.some(([type, value]) => type === "DOMAIN-KEYWORD"
      ? domain.includes(value)
      : domain === value || domain.endsWith("." + value) || value.endsWith("." + domain));
  });
  const compatibleInheritedPolicy = Object.fromEntries(
    Object.entries(inheritedPolicy).filter(([key]) => !overlapsClaude(key) &&
      !Object.hasOwn(priorityDnsPolicy, key) && !Object.hasOwn(serviceDnsPolicy, key))
  );

  config.dns = {
    ...inheritedDns,
    "enable": true,
    "ipv6": false,
    "prefer-h3": false,
    "use-hosts": inheritedDns["use-hosts"] !== false,
    "use-system-hosts": inheritedDns["use-system-hosts"] !== false,
    // DNS 不跟随 DIRECT 规则：否则 Claude/境外域命中直连后会回落到本地/国内 DNS，造成泄漏。
    "respect-rules": false,
    "enhanced-mode": inheritedDns["enhanced-mode"] || "fake-ip",
    "fake-ip-range": inheritedDns["fake-ip-range"] || "198.18.0.1/16",
    "fake-ip-filter-mode": inheritedDns["fake-ip-filter-mode"] || "blacklist",
    // 使用加密 DNS 启动解析，避免依赖系统 TUN 占位 DNS。
    // 这里只解析节点 DNS 服务自身的域名；不承载网站查询。
    "default-nameserver": directChinaDns,
    // 完整保留订阅节点 DNS；缺省时使用国内 DoH 启动解析。
    "proxy-server-nameserver": inheritedProxyServerNS.length > 0
      ? inheritedProxyServerNS
      : directChinaDns,
    // 明确覆盖订阅中的普通/直连/fallback DNS，失败也不回退国内或系统 DNS。
    // 官方节点 DNS 不改，不写死历史节点入口 IP。
    "nameserver": ordinaryDns,
    "direct-nameserver": ordinaryDns,
    "direct-nameserver-follow-policy": true,
    "fallback": [],
    // mihomo 按顺序匹配：Claude 和 AI 先于订阅自带的条目，其余业务在后。
    "nameserver-policy": {
      ...priorityDnsPolicy,
      ...compatibleInheritedPolicy,
      ...serviceDnsPolicy
    },
    "fake-ip-filter": unique([
      ...inheritedFakeIpFilter,
      "*.lan",
      "*.localdomain",
      "*.example",
      "*.invalid",
      "*.localhost",
      "*.test",
      "*.local",
      "*.home.arpa",
      "time.*.com",
      "time.*.gov",
      "time.*.edu.cn",
      "time.*.apple.com",
      "time-ios.apple.com",
      "time1.*.com",
      "time2.*.com",
      "time3.*.com",
      "time4.*.com",
      "time5.*.com",
      "time6.*.com",
      "time7.*.com",
      "ntp.*.com",
      "ntp.*.org",
      "pool.ntp.org",
      "+.srv.nintendo.net",
      "+.igwf.netease.com",
      "stun.qq.com",
      "dns.alidns.com",
      "doh.pub",
      "dns.google",
      "cloudflare-dns.com"
    ]).filter(item => {
      const value = String(item);
      const isStun = /(^|\.)stun\./i.test(value);
      const keepGameStun = /nintendo|playstation|xbox|qq\.com|igwf\.netease/i.test(value);
      if (isStun && !keepGameStun) return false;
      return true;
    })
  };

  const inheritedSniffer = config.sniffer || {};
  const inheritedSkipDomain = Array.isArray(inheritedSniffer["skip-domain"])
    ? inheritedSniffer["skip-domain"]
    : [];
  const inheritedSniff = inheritedSniffer.sniff || {};
  config.sniffer = {
    ...inheritedSniffer,
    "enable": true,
    "force-dns-mapping": true,
    "parse-pure-ip": inheritedSniffer["parse-pure-ip"] !== false,
    "override-destination": false,
    "sniff": {
      "HTTP": inheritedSniff.HTTP || {
        "ports": [80, 8080],
        "override-destination": false
      },
      "TLS": inheritedSniff.TLS || {
        "ports": [443, 8443]
      },
      "QUIC": {
        "ports": []
      }
    },
    "skip-domain": unique([
      ...inheritedSkipDomain,
      "Mijia Cloud",
      "dlg.io.mi.com",
      "+.apple.com",
      "+.gstatic.com",
      "www.gstatic.com"
    ])
  };

  return config;
}
