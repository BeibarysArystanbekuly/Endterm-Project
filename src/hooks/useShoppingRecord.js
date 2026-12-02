import { useCallback, useEffect, useState } from 'react'
import { useAuth } from './useAuth.js'
import { getShoppingPlan, getPurchase, listPurchases } from '../services/shopping.js'
import { basketError } from '../services/baskets.js'

export default function useShoppingRecord(kind, id = '') {
  const { user } = useAuth()
  const uid = user?.uid || null
  const key = JSON.stringify([uid, kind, id])
  const [attempt, setAttempt] = useState(0)
  const [request, setRequest] = useState({ key: null, status: 'loading' })
  useEffect(() => {
    if (!uid) return
    let active = true
    const operation = kind === 'plan' ? getShoppingPlan(uid, id) : kind === 'purchase' ? getPurchase(uid, id) : listPurchases(uid)
    operation.then(
      (data) => { if (active) setRequest({ key, data, status: 'success' }) },
      (error) => { if (active) setRequest({ key, status: error.status === 404 ? 'missing' : 'error', error: basketError(error) }) },
    )
    return () => { active = false }
  }, [uid, kind, id, key, attempt])
  const reload = useCallback(() => { setRequest({ key: null, status: 'loading' }); setAttempt((value) => value + 1) }, [])
  return { ...(request.key === key && uid ? request : { status: 'loading' }), reload }
}
