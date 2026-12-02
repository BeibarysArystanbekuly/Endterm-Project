import { useCallback, useMemo } from 'react'
import { useSearchParams } from 'react-router'
import { normalizeProductQuery } from '../api/productModel.js'
import useDebounce from './useDebounce.js'

export default function useProductQuery() {
  const [params, setParams] = useSearchParams()
  const rawSearch = params.get('search') || ''
  const debouncedSearch = useDebounce(rawSearch)
  const query = normalizeProductQuery(params)
  const serialized = params.toString()
  const queryString = useMemo(() => {
    const request = new URLSearchParams(serialized)
    request.set('search', debouncedSearch)
    return request.toString()
  }, [serialized, debouncedSearch])
  const changeQuery = useCallback((changes, options = {}) => {
    setParams((previous) => {
      const next = new URLSearchParams(previous)
      for (const [field, value] of Object.entries(changes)) {
        if (value === '') next.delete(field)
        else next.set(field, String(value))
      }
      return next
    }, options)
  }, [setParams])
  return { query, rawSearch, queryString, changeQuery, isDebouncing: rawSearch !== debouncedSearch }
}
