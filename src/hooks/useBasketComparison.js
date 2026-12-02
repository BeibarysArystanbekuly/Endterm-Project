import { useEffect, useMemo, useState } from 'react'
import { getPriceBook } from '../api/priceApi.js'
import { compareBasket } from '../services/shoppingModel.js'

export default function useBasketComparison(basket, settings) {
  const { travelPerStore, maxAgeDays } = settings
  const ids = basket?.items.map((item) => item.productId).join(',') || ''
  const [attempt, setAttempt] = useState(0)
  const [request, setRequest] = useState({ key: null, status: 'loading' })
  useEffect(() => {
    if (!ids) return
    let active = true
    getPriceBook(ids.split(',')).then(
      (book) => { if (active) setRequest({ key: ids, status: 'success', book }) },
      (error) => { if (active) setRequest({ key: ids, status: 'error', error: error.message }) },
    )
    return () => { active = false }
  }, [ids, attempt])
  const calculation = useMemo(() => {
    if (!basket || !ids || request.key !== ids || request.status !== 'success') return {}
    try { return { comparison: compareBasket(basket, request.book, { travelPerStore, maxAgeDays }) } }
    catch (error) { return { error: error.message } }
  }, [basket, ids, request, travelPerStore, maxAgeDays])
  return { ...calculation, error: calculation.error || request.error, status: request.key === ids ? request.status : 'loading', reload: () => { setRequest({ key: null, status: 'loading' }); setAttempt((value) => value + 1) } }
}
