import { useEffect, useState } from 'react'
import { CATALOG_CHANGED, PRODUCT_STORAGE_KEY } from '../api/productApi.js'
import { canonicalProductQuery } from '../api/productModel.js'
import { getProducts, getProduct, invalidateProducts } from '../services/products.js'

// The request key and cleanup guard keep older responses out of the active view.
export function useProducts(queryString, enabled = true) {
  const key = canonicalProductQuery(queryString)
  const [attempt, setAttempt] = useState(0)
  const [request, setRequest] = useState({ key: null, status: 'loading' })
  useEffect(() => {
    if (!enabled) return
    let active = true
    getProducts(key).then(
      (data) => { if (active) setRequest({ key, data, status: 'success' }) },
      (error) => { if (active) setRequest({ key, error: error.message, status: 'error' }) },
    )
    return () => { active = false }
  }, [key, attempt, enabled])
  useEffect(() => {
    const refresh = (event) => {
      if (event.type === 'storage' && event.key !== null && event.key !== PRODUCT_STORAGE_KEY) return
      invalidateProducts()
      setRequest({ key: null, status: 'loading' })
      setAttempt((value) => value + 1)
    }
    window.addEventListener(CATALOG_CHANGED, refresh)
    window.addEventListener('storage', refresh)
    return () => {
      window.removeEventListener(CATALOG_CHANGED, refresh)
      window.removeEventListener('storage', refresh)
    }
  }, [])
  const reload = () => {
    invalidateProducts()
    setRequest({ key: null, status: 'loading' })
    setAttempt((value) => value + 1)
  }
  return { ...request, status: enabled && request.key === key ? request.status : 'loading', reload }
}

export function useProduct(id) {
  const [attempt, setAttempt] = useState(0)
  const [request, setRequest] = useState({ id: null, status: 'loading' })
  useEffect(() => {
    let active = true
    getProduct(id, { force: attempt > 0 }).then(
      (data) => { if (active) setRequest({ id, data, status: 'success' }) },
      (error) => { if (active) setRequest({ id, error: error.message, status: error.status === 404 ? 'missing' : 'error' }) },
    )
    return () => { active = false }
  }, [id, attempt])
  return { ...request, status: request.id === id ? request.status : 'loading', reload: () => {
    setRequest({ id: null, status: 'loading' })
    setAttempt((value) => value + 1)
  } }
}
