import { isValidItemId } from '../utils/itemId.js'

async function publicRequest(path) {
  const controller = new AbortController()
  const timeout = setTimeout(() => controller.abort(), 7000)
  try {
    const response = await fetch(path, {
      credentials: 'omit', cache: 'no-cache', signal: controller.signal,
      headers: { Accept: 'application/json' },
    })
    if (response.status === 404) throw Object.assign(new Error('Public catalog item not found.'), { status: 404 })
    if (!response.ok) throw new Error('The public catalog is unavailable. Please try again.')
    if (!response.headers.get('Content-Type')?.includes('application/json')) {
      throw Object.assign(new Error('Public catalog item not found.'), { status: 404 })
    }
    const value = await response.json()
    const cacheInfo = response.headers.get('X-Endterm-Project-Data-Source') === 'cache'
      ? { source: 'offline', savedAt: Number(response.headers.get('X-Endterm-Project-Cached-At')) } : undefined
    return cacheInfo ? { ...value, cacheInfo } : value
  } catch (error) {
    if (error.status === 404) throw error
    throw Object.assign(new Error('The public catalog cannot be reached and no saved copy is available.'), { code: 'OFFLINE_UNAVAILABLE' })
  } finally { clearTimeout(timeout) }
}

export function getPublicCatalog() { return publicRequest('/api/public/items.json') }

export function getPublicCatalogItem(id) {
  if (!isValidItemId(id)) return Promise.reject(Object.assign(new Error('Public catalog item not found.'), { status: 404 }))
  return publicRequest(`/api/public/items/${id}.json`)
}
