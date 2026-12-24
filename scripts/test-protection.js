// Run after generate-rule-refs.js. No network or real subscription required.
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const read = file => fs.readFileSync(path.join(__dirname, "..", file), "utf8");
const main = vm.runInNewContext(read("Clash Verge Rev/Clash Verge Rev.js") + "\nmain");
const rules = read("Rules/claude.list").split("\n").map(s => s.trim()).filter(s => s && !s.startsWith("#"));
const claude = "🧠 Claude";
const domestic = "🇨🇳 国内 AI 及直连 API";
const direct = "🎯 全球直连";
const conflicts = ["api.anthropic.com", "+.stripe.com", "*.CLAUDE.AI", "auth0.com", "browser-intake-us3-datadoghq.com"];
const inherited = Object.fromEntries([...conflicts, "example.org", "+.deepseek.com"].map(k => [k, "system"]));
for (const names of [[], ["香港 01"], ["日本", "低倍率", "美国 ISP"]]) {
  const config = JSON.parse(JSON.stringify(main({
    proxies: names.map(name => ({ name })), dns: { "nameserver-policy": inherited }
  })));
  const group = name => config["proxy-groups"].find(g => g.name === name).proxies;
  assert.deepEqual(group(domestic), [direct, ...group("🐙 GITHUB").filter(n => n !== direct)]);
  const isp = config.proxies.filter(p => p["dialer-proxy"] === "📡 链式入口");
  assert.equal(isp.length, Number(names.includes("美国 ISP")));
  assert.deepEqual(group(claude), isp.length ? isp.map(p => p.name) : ["REJECT"]);
  const local = config["rule-providers"].ClaudeLocal;
  assert.equal(local.type, "inline");
  assert.deepEqual(local.payload, rules);
  const policy = config.dns["nameserver-policy"];
  for (const key of conflicts) assert.equal(policy[key], undefined, key);
  assert.equal(policy["example.org"], "system");
  assert(policy["rule-set:ClaudeLocal,Claude"].every(v => v.includes("#" + claude + "&")));
  const keys = Object.keys(policy);
  for (const key of ["+.deepseek.com", "geosite:cn"]) {
    assert(keys.indexOf("rule-set:DomesticAI") < keys.indexOf(key));
  }
  assert(policy["rule-set:DomesticAI"].every(v => /^https:\/\/(223\.5\.5\.5|1\.12\.12\.12)\/dns-query#🇨🇳 国内 AI 及直连 API&/.test(v)));
  const index = rule => {
    const i = config.rules.indexOf(rule);
    assert(i >= 0, rule);
    return i;
  };
  const route = index("RULE-SET,ClaudeLocal," + claude);
  assert(index("AND,((RULE-SET,ClaudeLocal),(NETWORK,udp)),REJECT") < route);
  assert(route < index("RULE-SET,DomesticAI," + domestic));
}
const android = read("Clash Meta for Android/Clash Meta for Android.yaml");
const shadow = read("Shadowrocket/Shadowrocket.conf");
assert(android.includes("RULE-SET,ClaudeLocal," + claude));
assert(android.includes("AND,((RULE-SET,ClaudeLocal),(NETWORK,udp)),REJECT"));
assert(android.includes('"rule-set:ClaudeLocal,Claude":'));
assert(android.indexOf('"rule-set:DomesticAI":') < android.indexOf('"geosite:cn":'));
assert(shadow.includes("/ai-domestic.list," + domestic));
for (const rule of rules) {
  assert(android.includes("      - " + JSON.stringify(rule)));
  if (rule.startsWith("DOMAIN")) {
    assert(shadow.includes("\n" + rule + "," + claude + "\n"));
    assert(shadow.includes("AND,((" + rule + "),(PROTOCOL,UDP)),REJECT"));
  }
}
console.log("Protection checks passed:", rules.length, "local rules");
