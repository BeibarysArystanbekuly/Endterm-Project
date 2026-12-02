import { publicCatalogData } from '../src/api/publicCatalogData.js'

const listPath = '/api/public/items.json'
const files = new Map([
  [listPath, { data: publicCatalogData.map(({ id, name, category, description }) => ({ id, name, category, description })), total: publicCatalogData.length }],
  ...publicCatalogData.map((item) => [`/api/public/items/${item.id}.json`, item]),
])

function middleware(request, response, next) {
  const path = new URL(request.url, 'http://localhost').pathname
  if (!path.startsWith('/api/public/')) return next()
  const value = files.get(path)
  response.statusCode = value ? 200 : 404
  response.setHeader('Content-Type', 'application/json; charset=utf-8')
  response.setHeader('Cache-Control', value ? 'public, max-age=0, must-revalidate' : 'no-store')
  response.end(JSON.stringify(value || { message: 'Public catalog item not found.' }))
}

export default function publicCatalogPlugin() {
  return {
    name: 'endterm-project-public-catalog',
    configureServer(server) { server.middlewares.use(middleware) },
    configurePreviewServer(server) { server.middlewares.use(middleware) },
    generateBundle() {
      for (const [path, value] of files) {
        this.emitFile({ type: 'asset', fileName: path.slice(1), source: JSON.stringify(value, null, 2) })
      }
    },
  }
}
