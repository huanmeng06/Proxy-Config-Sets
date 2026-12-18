# Clash Verge Rev

`Clash Verge Rev.js` 是唯一的全局扩展脚本，包含日常分流、可选的 Claude 链式出口和 DNS 配置。策略组一览见[主说明](../README.md#策略组)。

常改的内容都在脚本最上面的“常用设置”：组名（`GROUP`）和常用地区（`REGIONS`）。想多一个自动测速的国家，就在 `REGIONS` 里照样加一行；没有列出的国家都放进 `🌐 其他地区`。自己的网站规则写在 `Rules/*.list`，不写进脚本。

ChatGPT / Claude / Grok / 国内 AI / 国外 AI 的**域名分流**走远端 `Rules/*.list`。
Microsoft 分类规则进入同一个微软服务组；测试站点只用于人工验收，不进入正式规则。WebRTC 的本地规则优先拒绝 Bilibili、小米 STUN 域名和 UDP 3478、19302、19305；其他已知 STUN 域名维护在 `reject.list`。启用及复测步骤见[三端说明](../README.md#webrtc-防泄漏)。
Stripe / Proton Mail / SimpleLogin / Sift / Datadog / Persona 已写入 `Rules/claude.list`；coffee 测试站点不进入正式规则。

## 这份脚本怎么跑

Clash Verge 会**先跑全局 `Script.js`，再跑配置自己的扩展脚本**。

- 使用 `Clash Verge Rev.js` 替换全局扩展脚本，无需为 Claude 另设扩展。

## 本机 Clash Verge

替换全局脚本后需要**重新生成配置**，并在规则页检查 RuleSet 引用。

`🧠 Claude` 选择 ISP 落地出口；链路实际为“前置机场 → ISP 落地节点”。`📡 链式入口` 可手动选择第一跳，默认使用 `💰 省流优先`（低倍率 → 香港 → 狮城 → 日本 → 台湾 → 美国，跳过缺失地区）。每 120 秒检测，省流组超时 2 秒。没有低倍率时默认第一个地区测速组，没有地区测速组则默认手动切换。

手动指定地区后不再跨地区回退。若选择 `🎯 全球直连` 且该组为 DIRECT，则本机直接连接 ISP，最终出口仍为 ISP。只有 ISP、没有机场节点时，手动切换也只有 DIRECT。

Claude 只显示已由脚本设置 `dialer-proxy=📡 链式入口` 的 ISP 出口，找不到 ISP 时只有 `REJECT`。普通名称含“链式”的节点只出现在 `🚀 节点选择` 和 `🐟 漏网之鱼`，不会被误当成 Claude 的 ISP 落地。

链式 DNS 防泄漏边界：

- 默认 `nameserver` 经 `🐟 漏网之鱼`，Claude 专用 DoH 经 `🧠 Claude`，且 `respect-rules: false`。泄漏测试站点不由脚本专门分流。
- `geosite:cn` 与兜底 `rule-set:ChinaMaxDomain` 使用相同的 `223.5.5.5` / `1.12.12.12` `#DIRECT` 国内 DoH。ChinaMax DNS 兜底排在明确的业务和自定义 DNS 策略之后；不要改成全局国内 DNS。
- 上述业务 DoH 附加 `disable-qtype-64=true&disable-qtype-65=true`，丢掉 SVCB/HTTPS 记录，避免 Claude 从 DNS 学到 h3/ECH。这是 nameserver URL 片段，不要写成 `dns.disable-qtype-65`。YepFast `proxy-server-nameserver` 不改。

其他流量要走 ISP 时，在 `🚀 节点选择` 或 `🐟 漏网之鱼` 里直接选 ISP 节点。配置和脚本都**不自带**落地 ISP。需要时在 Clash Verge 的 Merge / 额外节点里自己加 SOCKS，**原名必须带 `ISP`**。脚本会改成 `🔗🇺🇸 美国 怀俄明州 夏延市 [ISP]` 这种格式，并设置 `dialer-proxy=📡 链式入口`；实际链路是“前置机场 → ISP 落地节点 → 目标网站”。不要打 ISP:80。

## 第三方国内兜底

直接引用 blackmatrix7 ChinaMax 作为国内兜底，顺序在 `proxy.list` 之后、`GEOIP,CN` 之前，命中进 `🎯 全球直连`。如果 ChinaMax 不可用，流量回到原有的 GEOIP 和最终兜底规则。

## 规则优先级

进程规则之后，ChatGPT / Claude 有意放在共享规则最前。广告 / 净化、AI 和媒体规则优先于 `direct.list`；哔哩哔哩、巴哈姆特和油管优先于通用媒体规则。部分原来直连的国内 App 统计或广告域名将被拦截。

## 本轮行为说明

- TUN 排除网段为空；不再生成校园网 DHCP DNS、认证页规则或旧域名清理逻辑。堆栈由客户端设置管理。
- 自定义网站规则统一写在 `Rules/*.list`，直连网站在 `direct.list` 顶部。
- Claude 使用远程规则与本地 `ClaudeLocal` 快照共同匹配 DNS、UDP 拦截和分流。与快照域名冲突的订阅 DNS 条目会被移除。其余订阅继承的 `nameserver-policy` 会继续保留，但排在 Claude 和 AI 之后；其他业务域名的 DNS 引用 `Rules/*.list`，走哪个组就用哪个组解析；`rule-set:ChinaMaxDomain` 由脚本置于末尾作为兜底，节点 DNS 不变。
- `🤖 ChatGPT` / `✨ Google AI` / `🌍 国外 AI`（含 Grok）直接列出机场节点，排除香港和低倍率/下载节点（Shadowrocket、Quantumult X、CMFA 使用同一套节点名过滤）；不再提供地区组、`🚀 手动切换` 或链式节点选项，节点失效时需手动切换。本脚本另外允许 `✨ Google AI` 手动选香港节点（排在最后），`🤖 ChatGPT` 可选 `🎯 全球直连`。
- `🇨🇳 国内 AI` 使用独立选择组，默认 `🎯 全球直连`，国内 DoH 跟随该组且优先于 `geosite:cn`；可按需改选省流优先、节点选择、手动切换或地区组。
- Netflix、网易云音乐、DeepSeek 独立组和泄漏测试站点不再作为正式分流。
