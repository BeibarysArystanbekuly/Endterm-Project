import { createHash } from 'node:crypto'
import { readdir, readFile, writeFile } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'
import path from 'node:path'

const root = fileURLToPath(new URL('../dist/', import.meta.url))
async function listFiles(directory) {
  const entries = await readdir(directory, { withFileTypes: true })
  const files = await Promise.all(entries.map((entry) => {
    const filename = path.join(directory, entry.name)
    return entry.isDirectory() ? listFiles(filename) : filename
  }))
  return files.flat()
}

const files = (await listFiles(root))
  .filter((file) => !file.endsWith('.map') && file !== path.join(root, 'sw.js'))
  .sort()
const template = await readFile(new URL('../pwa/sw.js', import.meta.url), 'utf8')
const hash = createHash('sha256').update(template)
const urls = []
for (const file of files) {
  const url = '/' + path.relative(root, file).split(path.sep).map(encodeURIComponent).join('/')
  // This endpoint proves server reachability and must never be precached.
  if (url !== '/connection-check.json' && !url.startsWith('/api/')) urls.push(url)
  hash.update(url).update(await readFile(file))
}
const version = hash.digest('hex').slice(0, 20)
const worker = template
  .replace('"__BUILD_VERSION__"', JSON.stringify(version))
  .replace('["__PRECACHE_URLS__"]', JSON.stringify(urls, null, 2))
await writeFile(path.join(root, 'sw.js'), worker)
console.log(`Service worker ${version}: ${urls.length} shell files precached`)
