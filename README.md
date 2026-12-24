# Proxy-Config-Sets

自用代理配置与远程分流规则集，维护 Quantumult X、Shadowrocket、Clash Verge Rev 和 Clash Meta for Android 四端配置。

本仓库的核心目标是：**四端共用同一批远程分流规则，策略组仍按各客户端特性手动维护**。大多数分流规则改动只需更新 `Rules/*.list`。

## 目录说明

- `Rules/`：四端共用的远程分流规则。规则文件只写规则本体，不写最终策略组。
- `Quantumult X/Quantumult X.conf`：主配置，配套资源解析器为 `Quantumult X Resource Parser.js`。
- `Shadowrocket/Shadowrocket.conf`：公开配置，可在 App 内为私有 ISP 设置代理通过。
- `Clash Verge Rev/Clash Verge Rev.js`：全局扩展脚本，支持可选的 Claude 链式出口。
- `Clash Meta for Android/Clash Meta for Android.yaml`：公开 YAML，私有 ISP 可通过 `dialer-proxy` 共用 `📡 链式入口`。
- `manifest/rules.json`：三端远程规则引用的统一清单。
- `scripts/generate-rule-refs.js`：根据 `manifest/rules.json` 自动生成三端远程规则引用区。

旧配置链接随旧文件移除后不能再更新。请按 Shadowrocket、Clash Verge Rev、Clash Meta for Android、Quantumult X 的顺序切换到新文件；私有节点和订阅仍只保存在设备上。

## Raw 路径

GitHub Raw 路径大小写敏感，本仓库规则目录使用 `Rules/`：

```text
https://raw.githubusercontent.com/huanmeng06/Proxy-Config-Sets/refs/heads/main/Rules/github.list
```

## 规则文件

当前公共规则位于 `Rules/`：

```text
ads.list                 ai-domestic.list
ai-foreign.list          app-clean.list
apple.list               bahamut.list
bilibili.list            chatgpt.list
claude.list              domestic-media.list
games.list               gemini.list
github.list              global-media.list
google-fcm.list          grok.list
microsoft-bing.list      microsoft-drive.list
microsoft-store.list     microsoft.list
proxy.list               reject.list
telegram.list            youtube.list
direct.list              icloud-storage.list
```

兼容说明：仓库仍保留旧版 `ai.list`、`deepseek.list`、`netflix.list`、`netease-music.list`、`leak.list`，仅供历史配置读取；它们不在当前 `manifest/rules.json`，也不会进入当前生成的三端配置。

`claude.list` 现在包含 Anthropic 核心域，以及必须同出口的 Stripe / Proton Mail / SimpleLogin / Sift / Datadog / Persona；coffee 测试站点不进入正式分流。Clash Verge Rev 和 CMFA 的分流、UDP 拦截和 DNS 都引用这个文件，同时使用内嵌的 `ClaudeLocal` 快照兜底；Shadowrocket 的 UDP 拦截和域名分流兜底由它生成，改完 `claude.list` 要运行一次 `node scripts/generate-rule-refs.js`。`chatgpt.list` 含 `codexradar.com`。不要把 `protonvpn.com` 写进 Claude。 微软商店规则仍保留在 `microsoft-store.list`，但用户可见策略统一为 `Ⓜ️ 微软服务`；测试站点不进入正式规则，硬 REJECT 使用 `reject.list`。自己常用的直连网站（`deepl.com`、`canva.com` 等）写在 `direct.list` 顶部。进程名、校园认证仍写在客户端。

`✨ Google AI`（原 Gemini 策略组）让 Gemini、Antigravity、Jules、Google Labs 和 Google 共用登录域名走同一出口；Gmail、YouTube、Play 登录也会使用该组。Antigravity 的 CLI 下载仍走 `🚀 节点选择`。改名后各客户端不会保留该组的手动选择，导入或更新配置后请重新选一次节点。`gemini.list` 订阅地址和 `Gemini.png` 图标不变。

Clash Verge Rev 的 ChatGPT 优先台湾并排除香港，Google AI 和国外 AI 优先香港。三组均排除低倍率和下载单节点，可独立选择纽约 ISP、全球直连和普通单节点。其他客户端沿用原有的香港和低倍率过滤规则。Clash 的 `nameserver-policy` 中 `geosite:gfw` 排在全部业务 DNS 策略之后，否则会抢走 claude.ai、chatgpt.com 等域名的专用 DNS。

`icloud-storage.list` 收录 iCloud 文件数据使用的 Google Cloud Storage 上传 / 下载域名，归 `🍎 苹果服务`。这些域名并非 Apple 专用，所以不放进 `apple.list`；Quantumult X 的苹果服务默认直连，因此该列表在 Quantumult X 仍走 `🚀 节点选择`。

公共规则建议只使用四端兼容格式：

```text
DOMAIN,example.com
DOMAIN-SUFFIX,example.com
DOMAIN-KEYWORD,example
IP-CIDR,1.2.3.0/24,no-resolve
```

不建议放入公共规则：

```text
IP-CIDR6 / IP6-CIDR / PROCESS-NAME / URL-REGEX / RULE-SET / FINAL / MATCH / SCRIPT
```

共享规则按首命中排序：ChatGPT / Claude → 广告 / 净化 / REJECT → AI / GitHub / FCM → 微软 / Apple Music / 苹果 → 哔哩哔哩 / 巴哈姆特 / 油管 → 国外媒体 / 国内媒体 → 电报 / 游戏 → `direct.list` / `proxy.list`。各客户端的本地例外保留。`global-media.list` 不再重复收录旧 AI、油管或巴哈姆特规则；通用 `amazonaws.com` 由 `proxy.list` 接管，Prime Video 专用域名仍归国外媒体。

### 第三方国内兜底

直接引用 blackmatrix7 ChinaMax 作为国内兜底，顺序在 `proxy.list` 之后、`GEOIP,CN` 之前，命中进 `🎯 全球直连`（Quantumult X 为 `direct`）。如果 ChinaMax 不可用，流量回到原有的 GEOIP 和最终兜底规则。

## 策略组

Clash Verge Rev、CMFA 和 Shadowrocket 共用精简分组。Quantumult X 保留独立的分组结构。下表和后文中，`🇨🇳 国内 AI` 和 `🌍 国外 AI` 分别是四端实际组名 `🇨🇳 国内 AI 及直连 API` 和 `🌍 国外 AI 及非直连 API` 的简称。

| 类别 | 策略组 |
| --- | --- |
| 基础 | `🚀 节点选择`、`🚀 手动切换`、`💰 省流优先`、`🎯 全球直连`、`📡 链式入口`、`🐟 漏网之鱼` |
| AI | `🇨🇳 国内 AI`、`🤖 ChatGPT`、`🧠 Claude`、`✨ Google AI`、`🌍 国外 AI`（含 Grok） |
| 服务 | `📲 电报消息`、`🐙 GITHUB`、`📹 油管视频`、`Ⓜ️ 微软服务`、`🍎 苹果服务`、`🎵 Apple Music`、`🎮 游戏平台` |
| 地区 | 香港、狮城、日本、台湾、美国（自动测速），`🌐 其他地区`（手动选） |
| 其他 | `🛑 广告拦截`（含应用净化）、低倍率（排在最后） |

各业务沿用共享规则，所以改一次 `Rules/*.list` 四端都生效：

- 国内 AI → 独立的 `🇨🇳 国内 AI` 组（默认 `🎯 全球直连`，也可选择省流、节点或地区出口）；国内媒体、哔哩哔哩仍走 `🎯 全球直连`。
- `🎵 Apple Music` 在 Clash Verge Rev 默认跟随 `🎯 全球直连`，其他客户端默认 DIRECT，可手动切换代理。音乐专用域名优先于苹果通用规则。Clash 两端使用国内加密 DNS，查询出口跟随音乐组。共用的登录、封面和存储域名保持原分流，不能保证所有流量都直连。
- 国外媒体（Netflix、Disney+ 等）、巴哈姆特 → `🚀 节点选择`。
- 家宽节点不再建地区组，在 AI 组或 `🚀 手动切换` 里直接选。

各端差异：

- `📢 谷歌FCM` 只在 CMFA 保留；Clash Verge Rev 和 Shadowrocket 的 FCM 跟随 `🚀 节点选择`。
- `📡 链式入口` 在 Clash Verge Rev 自动选第一跳；手机上要手动选。
- Clash Verge Rev 和 CMFA 可在 `🚀 节点选择`、`🐟 漏网之鱼` 里直接选 ISP 节点；Shadowrocket 仍通过 `🔗 链式节点` 选。

## 省流优先

Clash Verge Rev、CMFA 和 Shadowrocket 提供 `💰 省流优先`（fallback）：低倍率 → 香港 → 狮城。低倍率检测不通时自动回退，恢复后自动切回。低倍率组按节点名里的关键词匹配（低倍率、下载、省流、0.x 倍）。

- 默认走省流优先：`📹 油管视频`、`Ⓜ️ 微软服务`、`🍎 苹果服务`、`🎮 游戏平台`、`🐙 GITHUB`、`📲 电报消息`。
- 可以手动选省流优先，默认不变：`🐟 漏网之鱼`。
- 服务组的选项顺序：省流优先、节点选择、手动切换、全球直连，然后是各地区，低倍率最后。第一项是默认值。
- ChatGPT / Google AI / 国外 AI 不提供省流优先和低倍率，避免选中下载线路。国内 AI 组按服务组顺序提供这些出口，全球直连默认。
- 检测间隔：Clash Verge Rev 为 120 秒，CMFA 和 Shadowrocket 为 600 秒。
- 只能识别连不上，不能识别速度慢或流媒体未解锁，这些情况需要手动切换节点。
- 客户端可能保留更新前的手动选择，更新后请检查这些组。

## 怎么维护

### 自定义网站

网站规则只写在 `Rules/*.list`，不写进客户端配置：想直连的加到 `direct.list` 顶部，想走代理的加到 `proxy.list`，属于某个服务的加到对应的 list。推到 main 后各端更新规则集即可生效；这些文件是公开的。

### 只新增一条规则

只改对应的 `Rules/*.list`，不用改 manifest，也不用跑生成脚本（`claude.list` 例外，见上文）。

例如给 GitHub 加一条：

```text
Rules/github.list
```

加入：

```text
DOMAIN-SUFFIX,example.github-domain.com
```

提交并推送后，四端下次更新远程规则即可生效。

### 新增一个分流文件

比如新增：

```text
Rules/download.list
```

先写规则：

```text
DOMAIN-SUFFIX,example-download.com
DOMAIN-KEYWORD,download-example
```

再编辑 `manifest/rules.json`，加入类似内容：

```json
{
  "id": "download",
  "file": "download.list",
  "policy": {
    "quantumultX": "⏬ 下载专用",
    "shadowrocket": "⏬ 低倍率"
  },
  "clashProviders": [
    "Download"
  ]
}
```

然后生成三端引用：

```bash
node scripts/generate-rule-refs.js
```

如果本机 `node` 被拒绝，可以用 Codex bundled Node：

```powershell
& 'C:\Users\Huan_meeng\.cache\codex-runtimes\codex-primary-runtime\dependencies\node\bin\node.exe' scripts\generate-rule-refs.js
```

### 修改策略归属

如果要把某个 list 指向别的策略组，改 `manifest/rules.json` 里的：

```json
"policy": {
  "quantumultX": "🐙 GITHUB",
  "shadowrocket": "🐙 GITHUB"
}
```

改完运行：

```bash
node scripts/generate-rule-refs.js
```

### 修改 Clash provider

Clash 的 provider 名称在 `clashProviders`：

```json
"clashProviders": [
  "Epic",
  "Origin",
  "Steam"
]
```

同一个 `Rules/*.list` 可以对应多个 Clash provider。

## generated block

更新 `claude.list` 后运行 `node scripts/generate-rule-refs.js` 和 `node scripts/test-protection.js`。远程与本地规则取并集；删除规则也要更新客户端配置，否则旧快照仍会匹配。Clash 本地快照包含共享地址段 `34.8.0.0/16`，可能影响非 Claude 的 UDP。Shadowrocket 只生成域名兜底，不接管系统 DNS。

生成脚本更新以下区域：

```text
Quantumult X/Quantumult X.conf
; BEGIN GENERATED RULES
; END GENERATED RULES

Shadowrocket/Shadowrocket.conf
# BEGIN GENERATED RULES
# END GENERATED RULES
# BEGIN GENERATED CLAUDE UDP
# END GENERATED CLAUDE UDP

Clash Meta for Android/Clash Meta for Android.yaml
# BEGIN GENERATED CLAUDE LOCAL
# END GENERATED CLAUDE LOCAL

Clash Verge Rev/Clash Verge Rev.js
// BEGIN GENERATED RULE PROVIDERS
// END GENERATED RULE PROVIDERS
// BEGIN GENERATED CLAUDE LOCAL
// END GENERATED CLAUDE LOCAL
```

不要手改 block 中间的内容，下次生成会覆盖。

策略组、手动规则、`GEOIP`、`FINAL`、`MATCH` 仍然手写维护。

## DNS 防泄露

各端使用原生 DNS 选项，不直接复制彼此的字段：

- Clash Verge Rev：`fake-ip`、TUN DNS 劫持、国内直连 DoH、境外代理 DoH，并关闭 IPv6。
- Quantumult X：`no-system`、`no-ipv6` 与 IP 形式的 DoH 端点。
- Shadowrocket：保留系统 DNS 回退与校园网例外；代理 DNS 使用 DoH，并关闭 IPv6。

Clash Verge Rev 需要开启 TUN 模式；同时不要把 `🚀 节点选择` 设为 `DIRECT`，否则境外 DoH 不会经过代理。

## WebRTC 防泄漏

Clash Verge Rev、CMFA 和 Shadowrocket 优先拒绝 Bilibili、小米的 STUN 域名，并拦截 UDP 3478、19302、19305。端口规则也覆盖应用直接使用目标 IP 的请求。部分语音、视频或游戏也使用 UDP 3478，可能受影响。共享的 `Rules/reject.list` 继续覆盖已知的 Google、Cloudflare、Twilio 等 STUN 域名。

1. Clash Verge Rev 替换全局扩展脚本，重新生成配置，开启 TUN 并选规则模式。CMFA 更新当前配置，选规则模式，启动 VPN，并确认浏览器未被排除。Shadowrocket 更新配置，开启 VPN，全局路由选「配置」。Shadowrocket 还可开启「禁用 STUN」，覆盖其他端口上的 STUN。
2. 断开再连接客户端，用同一个浏览器重新检测。Bilibili、小米等测试节点可能显示「不可用」。确认结果里没有出现本地公网 IP，并在客户端连接日志里核对相关请求命中 `REJECT`。

其他域名或端口仍可能承载 WebRTC。若要求浏览器本身禁止非代理 UDP，Chrome 或 Edge 可使用 `WebRtcIPHandling` 策略的 `disable_non_proxied_udp` 值。

## 常用检查

检查旧路径：

```bash
rg "main/rules|refs/heads/main/rules"
```

检查旧 ACL4SSR 引用：

```bash
rg "ACL4SSR|raw.githubusercontent.com/ACL4SSR"
```

检查公共规则是否混入不推荐格式：

```bash
rg "^(IP-CIDR6|IP6-CIDR|PROCESS-NAME|URL-REGEX|RULE-SET|FINAL|MATCH|SCRIPT)," Rules
```

检查脚本语法：

```bash
node --check scripts/generate-rule-refs.js
node --check "Clash Verge Rev/Clash Verge Rev.js"
```

查看改动：

```bash
git status -sb
git diff --stat
```

## 安全提醒

提交前确认不要包含：

```text
机场订阅 URL
私有节点
token / cookie
MITM ca-p12
MITM ca-passphrase
私有 hostname
```

## 中转 API 分流和定期复测

- 已知国内服务及直连 API 进入 `🇨🇳 国内 AI 及直连 API`，默认跟随全球直连。Quantumult X 使用内置 direct。其他第三方 AI 规则进入 `🌍 国外 AI 及非直连 API`。
- OpenAI 官方域名优先走 ChatGPT，宽泛的 openai 关键词排在明确的 AI 域名之后。能识别进程时，未命中前置规则的 ChatGPT / Codex 请求由 ChatGPT 组兜底。Quantumult X 和无法识别进程的平台继续按普通规则处理未知域名。Claude 进程和专用保护规则保持优先。
- 改名和顺序调整需要更新客户端配置。之后新增直连中转站时，将小写完整域名写入 [清单](manifest/direct-apis.json)，运行 `node scripts/generate-rule-refs.js` 并提交清单和生成的 `Rules/ai-domestic.list`。不要写入协议、路径、令牌或私有地址。新域名由人工确认，脚本不会推断后继域名。
- [GitHub Actions](.github/workflows/direct-api-health.yml) 在 main 每天 UTC 02:23 检查是否到期，每隔 3 个 UTC 日发起一轮 [Globalping](https://globalping.io/) 匿名 HTTPS HEAD 检测，结果见运行摘要。手动运行只生成报告。平台能看到公开域名，不提交凭据。每个域名最多 30 个大陆节点，匿名额度不足时跳过并记录。
- 根据节点网络名称统计电信、联通、移动。收到 HTTP 状态码即视为网络可达，包括 401、403、404，并不保证 API 能正常推理。只把平台标记为 target 的失败算入分母。平台故障、解析器异常和无效节点不计。有效节点少于 10 个或缺运营商时保留上次计数。有效轮次达到 30% 即清零。
- 连续两轮有效样本低于 30% 时，机器人仅提议移除相应的精确直连域名，保留人工审核。待审期间不覆盖旧 PR。合并移除后，能识别进程的 Codex 按兜底规则走代理。检测日期和计数保存到独立的 `automation/direct-api-state` 分支。禁止自动批准或合并。
- 使用仓库自带的 GitHub 令牌，需要允许 Actions 创建 PR。公开仓库长期无活动时需注意 GitHub [定时工作流暂停规则](https://docs.github.com/en/actions/reference/events-that-trigger-workflows#schedule)。
- 离线验证可运行 `node scripts/test-direct-apis.js`、`node scripts/test-protection.js` 和 `node scripts/test-verge-groups.js`。
