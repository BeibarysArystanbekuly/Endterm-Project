// Compare the public deployment with the local tested build, without credentials.
import assert from 'node:assert/strict'
import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises'
import { createHash } from 'node:crypto'
const origin = process.env.BASKETWISE_TEST_ORIGIN || 'https://endterm-project-c0b1a.web.app'
assert.equal(new URL(origin).protocol, 'https:')
const root = new URL('../dist/', import.meta.url)
const files = []
async function walk(directory, prefix = '') {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const relative = prefix + entry.name
    if (entry.isDirectory()) await walk(new URL(entry.name + '/', directory), relative + '/')
    else files.push(relative)
  }
}
await walk(root)
const failures = [], verified = []
let next = 0
async function worker() {
  while (next < files.length) {
    const file = files[next++]
    let lastError
    for (let attempt = 0; attempt < 3; attempt++) {
      try {
        const response = await fetch(new URL(file, origin + '/'), { cache: 'no-store', signal: AbortSignal.timeout(20000) })
        assert.equal(response.status, 200, `${file}: HTTP status`)
        const remote = Buffer.from(await response.arrayBuffer())
        const local = await readFile(new URL(file, root))
        const hash = (bytes) => createHash('sha256').update(bytes).digest('hex')
        assert.equal(hash(remote), hash(local), `${file}: SHA-256 mismatch`)
        if (file === 'sw.js') assert.match(response.headers.get('cache-control') || '', /no-store/)
        if (file.startsWith('api/public/')) assert.match(response.headers.get('content-type') || '', /application\/json/)
        verified.push(file)
        lastError = null
        break
      } catch (error) { lastError = error }
    }
    if (lastError) failures.push({ file, message: lastError.message })
  }
}
await Promise.all(Array.from({ length: 4 }, worker))
const report = { origin, checkedAt: new Date().toISOString(), verified: verified.sort(), failures }
await mkdir(new URL('../test-results/', import.meta.url), { recursive: true })
await writeFile(new URL('../test-results/deployment-verification.json', import.meta.url), JSON.stringify(report, null, 2))
assert.deepEqual(failures, [])
console.log(`Verified ${verified.length} deployed files against the tested build (SHA-256), including service-worker and public API headers.`)
