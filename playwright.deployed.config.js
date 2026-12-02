import process from 'node:process'
import config from './playwright.config.js'

const origin = process.env.BASKETWISE_TEST_ORIGIN || 'https://endterm-project-c0b1a.web.app'
const url = new URL(origin)
if (url.protocol !== 'https:' || ['localhost', '127.0.0.1'].includes(url.hostname)) throw new Error('Deployed verification requires a public HTTPS origin.')
process.env.PWA_AUDIT_ORIGIN = origin
export default {
  ...config,
  testDir: './tests/mobile',
  timeout: 90000,
  retries: 1,
  expect: { ...config.expect, timeout: 30000 },
  outputDir: './test-results/deployed',
  use: { ...config.use, baseURL: origin },
  webServer: undefined,
  reporter: [['list'], ['json', { outputFile: './test-results/deployed-report.json' }]],
}
