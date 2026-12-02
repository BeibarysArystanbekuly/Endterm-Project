import { DATA_KEY } from '../api/settings.js'
import { isOffline } from './connection.js'

export const OFFLINE_DATA_KEY = 'endterm-project-offline-collection-v1'
export const OFFLINE_DATA_TTL = 7 * 24 * 60 * 60 * 1000
export const OFFLINE_DATA_LIMIT = 50
const MAX_BYTES = 2 * 1024 * 1024
let generation = 0

// These are snapshots of this browser's local collection, never shared HTTP
// CacheStorage entries. No authentication state, response headers or tokens.
function revision() {
  return localStorage.getItem(DATA_KEY)
}

function validValue(entry) {
  const value = entry.value
  if (!value || typeof value !== 'object') return false
  const item = (record) => record && typeof record === 'object' &&
    Number.isSafeInteger(record.id) && record.id > 0 && typeof record.name === 'string'
  if (entry.key.startsWith('item:')) return item(value)
  return Array.isArray(value.data) && value.data.every(item) &&
    Number.isFinite(value.total) && value.total >= 0 &&
    Number.isFinite(value.totalPages) && value.totalPages >= 0
}

function readEntries() {
  try {
    const entries = JSON.parse(localStorage.getItem(OFFLINE_DATA_KEY) || '[]')
    if (!Array.isArray(entries)) return []
    const current = revision()
    return entries.filter((entry) => entry && typeof entry.key === 'string' &&
      Number.isFinite(entry.savedAt) && entry.savedAt <= Date.now() &&
      Date.now() - entry.savedAt < OFFLINE_DATA_TTL && entry.revision === current && validValue(entry))
      .slice(-OFFLINE_DATA_LIMIT)
  } catch { return [] }
}

function writeEntries(entries) {
  try {
    entries = entries.slice(-OFFLINE_DATA_LIMIT)
    let serialized = JSON.stringify(entries)
    while (serialized.length * 2 > MAX_BYTES && entries.length) {
      entries.shift()
      serialized = JSON.stringify(entries)
    }
    localStorage.setItem(OFFLINE_DATA_KEY, serialized)
  } catch { /* Storage restrictions or quota must not break a successful read. */ }
}

export function clearOfflineData() {
  generation++
  try { localStorage.removeItem(OFFLINE_DATA_KEY) } catch { /* Optional storage. */ }
}

export async function readWithOfflineFallback(key, load) {
  const started = generation
  let startedRevision
  try { startedRevision = revision() } catch { /* Storage unavailable. */ }
  try {
    if (isOffline()) {
      throw Object.assign(new Error("You're offline and this data hasn't been saved yet. Reconnect and try again."), { code: 'OFFLINE_UNAVAILABLE' })
    }
    const value = await load()
    if (value && generation === started) {
      try {
        if (revision() === startedRevision) {
          const entries = readEntries().filter((entry) => entry.key !== key)
          entries.push({ key, savedAt: Date.now(), revision: startedRevision, value })
          writeEntries(entries)
        }
      } catch { /* Keep using the provider result. */ }
    }
    return value
  } catch (error) {
    // Never resurrect a deleted/missing item or hide a permission failure.
    const status = error?.status
    if ((status >= 400 && status < 500) || /^(auth\/|permission-denied|unauthenticated)/.test(error?.code || '') ||
        error?.code === 'ITEM_NOT_FOUND' || error?.code === 'INVALID_ITEM_ID') {
      writeEntries(readEntries().filter((entry) => entry.key !== key))
      throw error
    }
    const entries = readEntries()
    writeEntries(entries)
    const entry = entries.find((candidate) => candidate.key === key)
    if (generation !== started || !entry) throw error
    return { ...entry.value, cacheInfo: { source: 'offline', savedAt: entry.savedAt } }
  }
}
