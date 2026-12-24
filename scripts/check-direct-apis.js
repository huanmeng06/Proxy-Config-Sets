// Anonymous HTTPS reachability only. Never send credentials or store response bodies.
const fs = require('node:fs')
const { loadDomains, file } = require('./direct-apis')
const endpoint = 'https://api.globalping.io/v1/measurements'
const stateFile = 'direct-api-state.json'

async function request(url, options) {
  const response = await fetch(url, {
    ...options, signal: AbortSignal.timeout(15000), redirect: 'error',
    headers: { 'Content-Type': 'application/json', 'User-Agent': 'Proxy-Config-Sets/1.0 (GitHub Actions)' }
  })
  if (!response.ok) throw new Error('Globalping HTTP ' + response.status)
  return response.json()
}

async function measure(target) {
  const body = JSON.stringify({
    type: 'http', target, locations: [{ country: 'CN', limit: 30 }],
    measurementOptions: { protocol: 'HTTPS', request: { method: 'HEAD' } }
  })
  const { id } = await request(endpoint, { method: 'POST', body })
  if (!/^[a-z0-9_-]+$/i.test(id || '')) throw new Error('Invalid measurement id')
  for (let i = 0; i < 25; i++) {
    await new Promise(resolve => setTimeout(resolve, 1500))
    const data = await request(endpoint + '/' + id)
    if (data.status === 'finished' && data.target === target && Array.isArray(data.results)) return data.results
  }
  throw new Error('Measurement timed out')
}

function carrier(probe) {
  if (probe.country !== 'CN') return
  if (/chinanet|china telecom/i.test(probe.network)) return '电信'
  if (/china unicom/i.test(probe.network)) return '联通'
  if (/china mobile|mobile communications/i.test(probe.network)) return '移动'
}

function evaluate(results) {
  const counts = {}
  const cities = new Set()
  const regions = []
  let total = 0, up = 0
  for (const {probe, result} of results) {
    const isp = carrier(probe)
    if (!isp) continue
    // An HTTP response (even 401/403/404) proves connectivity, not API usability.
    const reachable = result.status === 'finished' && Number.isInteger(result.statusCode) &&
      result.statusCode >= 100 && result.statusCode <= 599
    if (!reachable && !(result.status === 'failed' && result.failureSource === 'target')) continue
    counts[isp] ??= { up: 0, total: 0 }
    counts[isp].total++
    total++
    if (reachable) { up++; counts[isp].up++ }
    if (probe.city) cities.add(probe.city)
    const city = String(probe.city || '?').replace(/[^a-zA-Z0-9 .'-]/g, '').slice(0, 48)
    regions.push(`${city} / ${isp} / ${reachable ? result.statusCode : '连接失败'}`)
  }
  const valid = total >= 10 && Object.keys(counts).length === 3
  return { counts, regions, cities: cities.size, total, up, valid, severe: valid && up * 10 < 3 * total }
}

function advance(previous, sample) {
  if (!sample.valid) return previous
  return sample.severe ? Math.min(previous + 1, 2) : 0
}

async function main() {
  const scheduled = process.env.GITHUB_EVENT_NAME === 'schedule'
  const old = scheduled && fs.existsSync(stateFile) ? JSON.parse(fs.readFileSync(stateFile, 'utf8')) : {}
  // Compare UTC calendar days so delays or a month boundary do not shorten the cycle.
  const day = Math.floor(Date.now() / 86400000)
  if (scheduled && day - old.day < 3) return console.log('尚未到下一轮检测日期')
  const domains = loadDomains()
  const state = { day, failures: {} }
  const remove = []
  const report = ['### 大陆 HTTPS 可达性', '', '仅检测公开域名根路径。HTTP 返回错误码也表示网络可达。', '']
  for (const domain of domains) {
    const previous = old.failures?.[domain] || 0
    let sample
    try {
      sample = evaluate(await measure(domain))
    } catch (e) {
      console.warn('Globalping unavailable:', e.message)
      state.failures[domain] = previous
      report.push('- ' + domain + ' 平台异常，本轮跳过')
      continue
    }
    const failures = advance(previous, sample)
    state.failures[domain] = failures
    if (sample.severe && failures >= 2) remove.push(domain)
    const detail = Object.entries(sample.counts).map(([isp, n]) => isp + ' ' + n.up + '/' + n.total).join('，')
    const label = !sample.valid ? '样本不足，跳过' : sample.severe ? '连续严重异常 ' + failures + ' 轮' :
      sample.up < sample.total ? '部分异常，仅记录' : '正常'
    report.push(`- ${domain}　${sample.up}/${sample.total} 可达，覆盖 ${sample.cities} 个城市（${detail}）。${label}`)
    if (sample.regions.length) report.push('', '<details><summary>各城市检测结果</summary>', '',
      ...sample.regions.sort().map(row => '- ' + row), '', '</details>', '')
  }
  console.log(report.join('\n'))
  if (process.env.GITHUB_STEP_SUMMARY) fs.appendFileSync(process.env.GITHUB_STEP_SUMMARY, report.join('\n') + '\n')
  if (!scheduled) return
  fs.writeFileSync(stateFile, JSON.stringify(state))
  if (remove.length) fs.writeFileSync(file, JSON.stringify(domains.filter(d => !remove.includes(d)), null, 2) + '\n')
  fs.appendFileSync(process.env.GITHUB_OUTPUT, 'checked=true\npropose=' + (remove.length > 0) + '\n')
}

module.exports = { evaluate, advance, measure }
if (require.main === module) main().catch(error => { console.error(error); process.exitCode = 1 })
