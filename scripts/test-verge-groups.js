const assert = require('node:assert/strict')
const fs = require('node:fs')
const vm = require('node:vm')
const source = fs.readFileSync(__dirname + '/../Clash Verge Rev/Clash Verge Rev.js', 'utf8')
const main = vm.runInNewContext(source + '\nmain')
const pool = ['台湾 03', '香港 01', '新加坡 02', '日本 01', '台湾 01 HiNet', '台湾 0.5x',
  '美国 纽约 ISP', '马来西亚 01', '日本 ISP', '链式 英国', '美国 01']
for (let mask = 0; mask < 2 ** pool.length; mask++) {
  const proxies = pool.filter((_, i) => mask & (1 << i)).map(name => ({ name }))
  const config = main({ proxies })
  const groups = config['proxy-groups']
  const choices = new Map(groups.map(g => [g.name, Array.from(g.proxies)]))
  const valid = new Set([...choices.keys(), ...proxies.map(p => p.name), 'REJECT', 'DIRECT'])
  for (const [name, list] of choices) {
    assert(list.length && list.every(x => valid.has(x)), name)
    assert.equal(new Set(list).size, list.length)
    if (name.endsWith('节点')) assert(!list.some(x => /0.5x|HiNet/.test(x)))
  }
  const music = '🎵 Apple Music'
  const media = '🌍 国外媒体'
  assert.equal(choices.get(music)[0], '🎯 全球直连')
  assert(!choices.get(music).includes('DIRECT'))
  assert.equal(choices.get(media)[0], '🚀 节点选择')
  const index = config.rules.indexOf('RULE-SET,AppleMusic,' + music)
  assert(index >= 0 && index < config.rules.indexOf('RULE-SET,Apple,🍎 苹果服务'))
  assert(config.rules.includes('RULE-SET,ProxyMedia,' + media))
  const dns = config.dns['nameserver-policy']
  assert(dns['rule-set:AppleMusic'][0].includes('223.5.5.5/dns-query#' + music))
  assert(dns['rule-set:ProxyMedia'][0].includes('#' + media))
  const direct = '🎯 全球直连'
  assert.equal(choices.get('🇨🇳 国内 AI')[0], direct)
  for (const name of ['📲 电报消息','🐙 GITHUB','📹 油管视频','Ⓜ️ 微软服务','🍎 苹果服务','🎮 游戏平台','🇨🇳 国内 AI']) {
    assert.equal(choices.get(name).filter(x => x.includes('ISP')).length, Number(!!(mask & 64)))
  }
  for (const name of ['🤖 ChatGPT','✨ Google AI','🌍 国外 AI']) {
    const list = choices.get(name)
    assert(!list.some(x => /其他地区|0.5x/.test(x)))
    if (name === '🤖 ChatGPT') {
      assert(!list.some(x => x.includes('香港')))
      if (mask & 1) assert.equal(list[0], '🇨🇳 台湾节点')
    } else if (mask & 2) assert.equal(list[0], '🇭🇰 香港节点')
    assert(list.includes(direct))
    if (mask & 64) assert.match(list[list.indexOf(direct)-1], /纽约.*ISP/)
    if (mask & 128) assert(list.some(x => x.includes('马来西亚')))
  }
  const entry = choices.get('📡 链式入口')
  if (entry) {
    assert(!entry.some(x => /链式|ISP|其他地区/.test(x)))
    if (mask & 32) assert.equal(entry[0], '⏬ 低倍率')
    if (mask & 1024) assert.equal(entry[entry.indexOf(direct)-1], '🇺🇸 美国节点')
  }
}
console.log('2048 group combinations passed')
