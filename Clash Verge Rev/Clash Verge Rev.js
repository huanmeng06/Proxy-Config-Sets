// Clash Verge Rev 全局扩展脚本。
// 常改的内容都在“常用设置”里；下面的分流、Claude 防泄漏和 DNS 部分一般不用动。
//
// - 不附带任何落地节点。额外节点名字里带 ISP 的会作为链式出口，改名为 🔗🇺🇸 美国 … [ISP]。
// - 链式出口经过 📡 链式入口（自动选第一跳，页面上隐藏），Claude 只能走链式出口。
// - 普通 DNS 跟随 🐟 漏网之鱼，Claude 的 DNS 跟随 Claude 的出口；节点自身的解析保留订阅设置。

function main(config, profileName) {
  // ==================== 常用设置 ====================

  // 自己的网站规则：只保存在本机，不进入 GitHub。
  // 格式：DOMAIN-SUFFIX,example.com,目标组；目标可以是下面任意一个组名或 DIRECT。
  const LOCAL_CUSTOM_RULES = [
    "DOMAIN-SUFFIX,deepl.com,🎯 全球直连",
    "DOMAIN-SUFFIX,ping0.cc,🎯 全球直连",
    "DOMAIN-SUFFIX,tjcn.org,🎯 全球直连",
    "DOMAIN-SUFFIX,canva.com,DIRECT",
    "DOMAIN-SUFFIX,canva.cn,DIRECT",
    // "DOMAIN-SUFFIX,example.com,🇺🇸 美国节点",
  ];

  // 代理页显示的组名。
  const GROUP = {
    node: "🚀 节点选择",
    manual: "🚀 手动切换",
    direct: "🎯 全球直连",
    chainEntry: "📡 链式入口",
    telegram: "📲 电报消息",
    github: "🐙 GITHUB",
    chatgpt: "🤖 ChatGPT",
    claude: "🧠 Claude",
    gemini: "✨ Google AI",
    foreignAi: "🌍 国外 AI",
    youtube: "📹 油管视频",
    microsoft: "Ⓜ️ 微软服务",
    apple: "🍎 苹果服务",
    games: "🎮 游戏平台",
    ads: "🛑 广告拦截",
    fallback: "🐟 漏网之鱼",
    otherRegions: "🌐 其他地区",
    saver: "💰 省流优先",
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
  const regionGroups = REGIONS
    .map(region => ({
      name: `${region.flag} ${region.name}节点`,
      nodes: airportNames.filter(name => region.match.test(name) && !isHomeNode(name))
    }))
    .filter(region => region.nodes.length > 0)
    .map(region => autoGroup("url-test", region.name, region.nodes, { interval: 3600, tolerance: 50, lazy: true }));
  const otherNames = airportNames.filter(name => !findRegion(name) && !isHomeNode(name) && !isLowRateNode(name));
  if (otherNames.length > 0) regionGroups.push(selectGroup(GROUP.otherRegions, otherNames));

  const regionChoices = regionGroups.map(group => group.name);
  const lowRateChoice = lowRateNames.length > 0 ? [GROUP.download] : [];
  const HK_GROUP = "🇭🇰 香港节点";
  const hkChoice = regionChoices.filter(name => name === HK_GROUP);

  // 省流优先：平时走低倍率，连不上时依次回退到香港、狮城，恢复后自动切回。
  // 没有低倍率节点时不创建，相关服务组默认走香港。
  const saverMembers = lowRateNames.length > 0
    ? [GROUP.download, ...[HK_GROUP, "🇸🇬 狮城节点"].filter(name => regionChoices.includes(name))]
    : [];
  const saverChoice = saverMembers.length > 0 ? [GROUP.saver] : [];

  // AI 组直接选节点，排除香港和低倍率，避免服务返回“地区不支持”。
  const aiNames = airportNames.filter(name => !/(香港|Hong Kong|\bHK\b|🇭🇰)/i.test(name) && !isLowRateNode(name));
  const aiChoices = aiNames.length > 0 ? aiNames : ["REJECT"];
  // Google AI 可手动选香港；香港节点排在最后，默认仍是其他地区。
  const googleAiNames = unique([...aiNames, ...airportNames.filter(name => !isLowRateNode(name))]);
  // Claude 只能走设置了 dialer-proxy 的 ISP 出口，没有就拒绝。
  const claudeNames = preferFirst(ispProxies.map(isp => isp.name), /纽约|New\s*York/i);

  // 国外组不直接放 DIRECT，避免业务走代理而 DNS 却回到本地网络。
  const proxyChoices = [GROUP.node, GROUP.manual, ...regionChoices, ...lowRateChoice];
  const serviceChoices = [...hkChoice, GROUP.node, GROUP.manual, GROUP.direct, ...regionChoices, ...lowRateChoice];

  const proxyGroups = [
    selectGroup(GROUP.node, [...regionChoices, ...lowRateChoice, GROUP.manual, ...chainNames]),
    selectGroup(GROUP.manual, airportNames.length > 0 ? preferFirst(airportNames, /香港\s*0?1/i) : ["DIRECT"]),
    // 可切换的 DIRECT 包装组；备选只用机场节点，避免绕回链式入口。
    selectGroup(GROUP.direct, ["DIRECT", GROUP.manual])
  ];

  // 链式入口自动选第一跳，不需要手动点，所以在页面上隐藏。
  if (chainNames.length > 0) {
    proxyGroups.push(autoGroup("fallback", GROUP.chainEntry, [
      ...lowRateChoice,
      ...airportNames.filter(name => !isLowRateNode(name)),
      GROUP.direct
    ], { interval: 120, lazy: false, hidden: true }));
  }
  ispProxies.forEach(isp => { isp["dialer-proxy"] = GROUP.chainEntry; });

  proxyGroups.push(
    selectGroup(GROUP.telegram, serviceChoices),
    selectGroup(GROUP.github, [...hkChoice, ...proxyChoices]),
    selectGroup(GROUP.chatgpt, [...aiChoices, GROUP.direct]),
    selectGroup(GROUP.claude, claudeNames.length > 0 ? claudeNames : ["REJECT"]),
    selectGroup(GROUP.gemini, googleAiNames.length > 0 ? googleAiNames : ["REJECT"]),
    selectGroup(GROUP.foreignAi, aiChoices),
    // 流量大的服务默认省流。
    ...[GROUP.youtube, GROUP.microsoft, GROUP.apple, GROUP.games]
      .map(name => selectGroup(name, [...saverChoice, ...serviceChoices])),
    selectGroup(GROUP.ads, ["REJECT", "DIRECT"]),
    selectGroup(GROUP.fallback, [...proxyChoices, GROUP.direct, ...chainNames]),
    ...regionGroups
  );
  if (saverMembers.length > 0) {
    proxyGroups.push(autoGroup("fallback", GROUP.saver, saverMembers, { interval: 120, lazy: false }));
  }
  if (lowRateNames.length > 0) {
    proxyGroups.push(autoGroup("url-test", GROUP.download, lowRateNames, { interval: 120, tolerance: 100, lazy: false }));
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
    "GitHub": `${RULES_BASE}/github.list`,
    "GoogleFCM": `${RULES_BASE}/google-fcm.list`,
    "MicrosoftStore": `${RULES_BASE}/microsoft-store.list`,
    "Bing": `${RULES_BASE}/microsoft-bing.list`,
    "OneDrive": `${RULES_BASE}/microsoft-drive.list`,
    "Microsoft": `${RULES_BASE}/microsoft.list`,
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

  const claudeSuffixes = [
    "anthropic.com",
    "claude.ai",
    "claude.app",
    "claude.com",
    "clau.de",
    "claudemcpclient.com",
    "claudemcpcontent.com",
    "claudeusercontent.com",
    "sentry.io",
    "statsigapi.net",
    "statsig.com",
    "featureassets.org",
    "prodregistryv2.org",
    "datadoghq.com",
    "datadoghq.eu",
    "ddog-gov.com",
    "intercom.io",
    "intercomcdn.com",
    // Stripe checkout geolocates currency from this IP. Keep it on Claude's US exit.
    "stripe.com",
    "stripecdn.com",
    "stripe.network",
    "link.com",
    "hcaptcha.com",
    // Proton Mail / SimpleLogin hide-my-email: same US exit as Claude.
    "proton.me",
    "protonmail.com",
    "protonmail.ch",
    "pm.me",
    "protonweb.com",
    "protonstatus.com",
    "protontech.ch",
    "simplelogin.io",
    "simplelogin.co",
    "simplelogin.com",
    "simplelogin.fr",
    "slmail.me",
    "passmail.com",
    "passmail.net",
    "passinbox.com",
    "passfwd.com",
    "aleeas.com",
    "silomails.com",
    "slmails.com",
    "dralias.com",
    // Sift fraud SDK suffix; wide sift/datadog keywords live in claude.list.
    "sift.com",
    "siftscience.com",
    // Persona shares Claude US exit. Coffee test sites stay outside business routing.
    "withpersona.com",
    "persona.com"
  ];
  const claudeExactDomains = [
    "servd-anthropic-website.b-cdn.net",
    "anthropic.com.cdn.cloudflare.net",
    "anthropic.auth0.com",
    "anthropic-com.ghost.io",
    "browser-intake-us5-datadoghq.com",
    "browser-intake-us3-datadoghq.com",
    "browser-intake-ap1-datadoghq.com",
    "browser-intake-datadoghq.com",
    "cdn.usefathom.com"
  ];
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
  // 进程规则优先于域名，不能把 Codex 塞进 Claude，否则 chatgpt.com 会被整进程劫持。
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
    `DOMAIN-SUFFIX,luckincoffeecdn.com,DIRECT`,
    `DOMAIN-SUFFIX,luckincoffee.com,DIRECT`,

    // Claude/Anthropic: UDP/QUIC 强制失败回落到 TCP；进程规则只覆盖 Claude，不覆盖 ChatGPT/Codex。
    ...claudeSuffixes.map(domain => `AND,((DOMAIN-SUFFIX,${domain}),(NETWORK,udp)),REJECT`),
    ...claudeExactDomains.map(domain => `AND,((DOMAIN,${domain}),(NETWORK,udp)),REJECT`),
    `AND,((GEOSITE,anthropic),(NETWORK,udp)),REJECT`,
    `AND,((DOMAIN-KEYWORD,sift),(NETWORK,udp)),REJECT`,
    `AND,((DOMAIN-KEYWORD,datadoghq),(NETWORK,udp)),REJECT`,
    `AND,((DOMAIN-KEYWORD,datadog),(NETWORK,udp)),REJECT`,
    `AND,((PROCESS-PATH-REGEX,(?i)/Claude\\.app/),(NETWORK,udp)),REJECT`,
    ...claudeProcessNames.map(name => `AND,((PROCESS-NAME,${name}),(NETWORK,udp)),REJECT`),
    `PROCESS-PATH-REGEX,(?i)/Claude\\.app/,${GROUP.claude}`,
    `PROCESS-PATH-REGEX,(?i)/ChatGPT\\.app/,${GROUP.chatgpt}`,
    ...claudeProcessNames.map(name => `PROCESS-NAME,${name},${GROUP.claude}`),
    ...chatgptProcessNames.map(name => `PROCESS-NAME,${name},${GROUP.chatgpt}`),
    ...LOCAL_CUSTOM_RULES,
    // ChatGPT / Claude 有意放在共享规则最前，优先命中专用组。
    // ChatGPT / Claude 域名走远端 RULE-SET，避免规则页再展开几十条 DomainSuffix。
    // UDP REJECT、进程名、nameserver-policy 仍由本脚本生成。
    `RULE-SET,ChatGPT,${GROUP.chatgpt}`,
    `GEOSITE,anthropic,${GROUP.claude}`,
    `RULE-SET,Claude,${GROUP.claude}`,
    `IP-CIDR,160.79.104.0/21,${GROUP.claude},no-resolve`,

    `RULE-SET,BanAD,${GROUP.ads}`,
    `RULE-SET,BanProgramAD,${GROUP.ads}`,
    `RULE-SET,Reject,REJECT`,
    // `DOMAIN,codex-reset.com,REJECT`,

    `RULE-SET,Gemini,${GROUP.gemini}`,
    `RULE-SET,Grok,${GROUP.foreignAi}`,
    `RULE-SET,DomesticAI,${GROUP.direct}`,
    `RULE-SET,ForeignAI,${GROUP.foreignAi}`,
    `RULE-SET,GitHub,${GROUP.github}`,
    `RULE-SET,GoogleFCM,${GROUP.node}`,

    // 商店、Bing、OneDrive 和通用 Microsoft 规则统一进入微软服务组。
    `RULE-SET,MicrosoftStore,${GROUP.microsoft}`,
    `RULE-SET,Bing,${GROUP.microsoft}`,
    `RULE-SET,OneDrive,${GROUP.microsoft}`,
    `RULE-SET,Microsoft,${GROUP.microsoft}`,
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
  const directChinaDns = [
    "https://223.5.5.5/dns-query#DIRECT",
    "https://1.12.12.12/dns-query#DIRECT"
  ].map(withQtypeDrop);
  const asList = (value) => value == null ? [] : (Array.isArray(value) ? value : [value]);
  const inheritedProxyServerNS = unique(asList(inheritedDns["proxy-server-nameserver"]));
  // 未分类国外域名跟随“漏网之鱼”当前选择；选 ISP 节点时，DNS 也走同一条链。
  const ordinaryDns = dnsForGroup(GROUP.fallback);
  const inheritedFakeIpFilter = Array.isArray(inheritedDns["fake-ip-filter"])
    ? inheritedDns["fake-ip-filter"]
    : [];

  // 每个业务组的 DNS 使用同名业务组作为出站选择；业务组已去掉 DIRECT。
  const claudeDns = dnsForGroup(GROUP.claude);
  const claudeNameserverPolicy = Object.fromEntries([
    ...claudeSuffixes.map(domain => [`+.${domain}`, claudeDns]),
    ...claudeExactDomains.map(domain => [domain, claudeDns]),
    ["+.withpersona.com", claudeDns],
    ["+.persona.com", claudeDns],
    ["+.datadoghq.com", claudeDns]
  ]);
  const googleAiDns = dnsForGroup(GROUP.gemini);
  const googleAiDnsPolicy = Object.fromEntries([
    "gemini.google.com", "+.gemini.google.com", "ai.google.dev", "aistudio.google.com", "+.generativelanguage.googleapis.com",
    "antigravity.google", "+.antigravity.google",
    "antigravity.google.com", "+.antigravity.google.com",
    "antigravity-unleash.goog", "+.antigravity-unleash.goog",
    "antigravity-hub-auto-updater-974169037036.us-central1.run.app",
    "cloudcode-pa.googleapis.com", "daily-cloudcode-pa.googleapis.com", "daily-cloudcode-pa.sandbox.googleapis.com",
    "aicode.googleapis.com", "businessaicode.googleapis.com", "aiplatform.googleapis.com", "feedback-pa.googleapis.com",
    "jules.google.com", "labs.google", "+.labs.google",
    "accounts.google.com", "oauth2.googleapis.com", "www.googleapis.com", "apis.google.com",
  ].map(domain => [domain, googleAiDns]));
  const dnsDomainsByGroup = {
    [GROUP.github]: ["github.com", "+.github.com", "+.githubusercontent.com", "+.githubassets.com", "raw.githubusercontent.com"],
    [GROUP.telegram]: ["telegram.org", "+.telegram.org", "t.me", "telegram.me"],
    [GROUP.chatgpt]: ["chatgpt.com", "+.chatgpt.com", "+.openai.com", "+.oaiusercontent.com"],
    [GROUP.claude]: claudeSuffixes.map(domain => `+.${domain}`).concat(claudeExactDomains),
    [GROUP.direct]: ["deepseek.com", "+.deepseek.com", "deepseeksvc.com", "+.deepseeksvc.com", "kimi.com", "+.kimi.com", "platform.kimi.ai", "qwen.ai", "+.qwen.ai", "yuanbao.tencent.com", "+.yuanbao.tencent.com", "bigmodel.cn", "+.bigmodel.cn"],
    [GROUP.foreignAi]: ["perplexity.ai", "+.perplexity.ai", "mistral.ai", "+.mistral.ai", "cursor.com", "+.cursor.com", "cursor.sh", "+.cursor.sh", "api.groq.com", "api.together.xyz",
      "x.ai", "+.x.ai", "x.com", "+.x.com", "+.twitter.com"],
    [GROUP.node]: ["fcm.googleapis.com", "+.googleapis.com", "+.gstatic.com", "bahamut.com.tw", "+.bahamut.com.tw",
      "spotify.com", "+.spotify.com", "twitch.tv", "+.twitch.tv", "soundcloud.com", "+.soundcloud.com"],
    [GROUP.youtube]: ["youtube.com", "+.youtube.com", "youtu.be", "+.googlevideo.com", "+.ytimg.com", "+.ggpht.com"],
    [GROUP.microsoft]: ["microsoft.com", "+.microsoft.com", "+.microsoftstore.com", "bing.com", "+.bing.com", "onedrive.com", "+.onedrive.com", "live.com", "+.live.com", "+.office.com", "+.office365.com"],
    [GROUP.apple]: ["apple.com", "+.apple.com", "+.icloud.com"],
    [GROUP.games]: ["steampowered.com", "+.steampowered.com", "epicgames.com", "+.epicgames.com"]
  };
  const serviceDnsPolicy = {};
  for (const [group, domains] of Object.entries(dnsDomainsByGroup)) {
    const resolver = dnsForGroup(group);
    for (const domain of domains) serviceDnsPolicy[domain] = resolver;
  }
  const domesticServiceDnsPolicy = {};
  for (const domain of [
    "bilibili.com", "+.bilibili.com", "+.bilivideo.com", "+.hdslb.com"
  ]) domesticServiceDnsPolicy[domain] = directChinaDns;

  // 保留订阅 policy，但移除与 Claude 重叠、与 Google AI 同名，以及由脚本统一置末的 geosite:gfw / ChinaMax 条目。
  const inheritedPolicy = inheritedDns["nameserver-policy"] && typeof inheritedDns["nameserver-policy"] === "object"
    ? inheritedDns["nameserver-policy"]
    : {};
  const claudePolicyKeys = [...claudeSuffixes, ...claudeExactDomains].map(domain => String(domain).toLowerCase());
  const policyKeyOverlapsClaude = (key) => {
    const normalized = String(key || "").toLowerCase().replace(/^\+\./, "");
    if (!normalized || normalized.includes(":") || normalized.includes("/")) return false;
    return claudePolicyKeys.some(domain => {
      const candidate = domain.replace(/^\+\./, "");
      return normalized === candidate || normalized.endsWith(`.${candidate}`) || candidate.endsWith(`.${normalized}`);
    });
  };
  const compatibleInheritedPolicy = Object.fromEntries(
    Object.entries(inheritedPolicy).filter(([key]) =>
      key !== "rule-set:ChinaMaxDomain" && key !== "geosite:gfw" && !policyKeyOverlapsClaude(key) && !Object.hasOwn(googleAiDnsPolicy, key.toLowerCase())
    )
  );

  // 本地自定义 DOMAIN / DOMAIN-SUFFIX 必须和流量规则使用同一目标组解析。
  // 其他规则类型（IP-CIDR、PROCESS 等）无法仅凭域名生成 DNS policy，因此不自动转换。
  const customDnsPolicy = {};
  for (const entry of LOCAL_CUSTOM_RULES) {
    const parts = String(entry).split(",").map(part => part.trim());
    const [kind, domain, target] = parts;
    if (!domain || !target || !["DOMAIN", "DOMAIN-SUFFIX"].includes(kind)) continue;
    const policyKey = kind === "DOMAIN-SUFFIX" ? `+.${domain}` : domain;
    customDnsPolicy[policyKey] = target === "DIRECT" ? directChinaDns : dnsForGroup(target);
  }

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
    "nameserver-policy": {
      // mihomo 按批次检查 DNS policy；Google AI 要先于 geosite 等宽泛匹配器。
      ...googleAiDnsPolicy,
      ...compatibleInheritedPolicy,
      // 其余国内域名走直连国内加密 DNS。
      "geosite:cn": directChinaDns,
      ...serviceDnsPolicy,
      ...domesticServiceDnsPolicy,
      ...claudeNameserverPolicy,
      ...customDnsPolicy,
      // geosite / rule-set 会切断 mihomo 的域名批次并按顺序首个命中；
      // gfw 收录 claude.ai、chatgpt.com 等，必须排在全部业务/自定义策略之后。
      "geosite:gfw": dnsForGroup(GROUP.fallback),
      // 只补国内 DNS 兜底，不抢先匹配明确的业务/自定义 DNS 策略。
      "rule-set:ChinaMaxDomain": directChinaDns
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
