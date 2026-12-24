const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const { evaluate, advance } = require('./check-direct-apis')
const { loadDomains } = require('./direct-apis')
const read = name => fs.readFileSync(name, 'utf8')
const carriers = ['CHINANET', 'China Mobile', 'China Unicom']
function sample(up, total = 10, networks = carriers) {
  return Array.from({ length: total }, (_, i) => ({
    probe: { country: 'CN', network: networks[i % networks.length], city: 'City ' + i },
    result: i < up ? { status: 'finished', statusCode: [401, 403, 404][i % 3] }
      : { status: 'failed', failureSource: 'target' }
  }))
}
const bad = evaluate(sample(2))
assert.equal(advance(0, bad), 1)
assert.equal(advance(1, bad), 2)
assert.equal(advance(1, evaluate(sample(3))), 0)
assert.equal(evaluate(sample(10)).up, 10)
for (const rows of [sample(0, 9), sample(0, 10, carriers.slice(1)), []]) {
  assert.equal(evaluate(rows).valid, false)
  assert.equal(advance(1, evaluate(rows)), 1)
}
for (const failureSource of ['internal', 'resolver', undefined]) {
  const rows = sample(0)
  rows[0].result.failureSource = failureSource
  assert.equal(evaluate(rows).valid, false)
}
const domains = loadDomains()
const rules = read('Rules/ai-domestic.list')
assert.deepEqual(rules.split('# BEGIN GENERATED DIRECT APIS')[1].split('# END GENERATED')[0]
  .trim().split('\n').filter(Boolean), domains.map(d => 'DOMAIN,' + d))
const domestic = '🇨🇳 国内 AI 及直连 API'
const foreign = '🌍 国外 AI 及非直连 API'
const main = vm.runInNewContext(read('Clash Verge Rev/Clash Verge Rev.js') + '\nmain')
const config = main({ proxies: [{name:'台湾 01'}] })
const android = read('Clash Meta for Android/Clash Meta for Android.yaml')
const shadow = read('Shadowrocket/Shadowrocket.conf')
const qx = read('Quantumult X/Quantumult X.conf')
function ordered(text, ...parts) {
  let prev = -1
  for (const part of parts) {
    const at = text.indexOf(part)
    assert(at > prev, 'Missing or out of order: ' + part)
    prev = at
  }
}
for (const [text, processRule] of [[config.rules.join('\n'), 'PROCESS-PATH-REGEX,(?i)/ChatGPT'],
  [android, 'PROCESS-NAME,com.openai.chatgpt,']]) {
  ordered(text, 'RULE-SET,ChatGPT,🤖 ChatGPT', 'RULE-SET,ClaudeLocal,🧠 Claude',
    'RULE-SET,DomesticAI,' + domestic, 'RULE-SET,ForeignAI,' + foreign,
    'RULE-SET,OpenAIFallback,🤖 ChatGPT', processRule, 'RULE-SET,GitHub,')
}
for (const text of [Object.keys(config.dns['nameserver-policy']).join('\n'), android]) {
  ordered(text, 'rule-set:ChatGPT', 'rule-set:DomesticAI', 'rule-set:Grok,ForeignAI', 'rule-set:OpenAIFallback', 'geosite:cn')
}
for (const text of [shadow, qx]) {
  ordered(text, '/chatgpt.list,', '/ai-domestic.list,', '/ai-foreign.list,', '/openai-fallback.list,')
  assert(text.includes(domestic) && text.includes(foreign))
}
ordered(shadow, '/openai-fallback.list,', 'PROCESS-NAME,Codex,🤖 ChatGPT', '/github.list,')
assert(qx.includes('static=' + domestic + ', direct,'))
assert(!read('Rules/chatgpt.list').includes('DOMAIN-KEYWORD,openai'))
assert(read('Rules/openai-fallback.list').includes('DOMAIN-KEYWORD,openai'))
console.log('Direct API health thresholds and client routing checks passed')
