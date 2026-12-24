const fs = require('node:fs')
const path = require('node:path')
const file = path.join(__dirname, '../manifest/direct-apis.json')

function loadDomains() {
  const domains = JSON.parse(fs.readFileSync(file, 'utf8'))
  const hostname = /^(?:[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?\.)+[a-z]{2,63}$/
  if (!Array.isArray(domains) || new Set(domains).size !== domains.length ||
      domains.some(d => typeof d !== 'string' || d.length > 253 || !hostname.test(d))) {
    throw new Error('Expected unique public hostnames without URLs or credentials')
  }
  return domains
}
module.exports = { file, loadDomains }
