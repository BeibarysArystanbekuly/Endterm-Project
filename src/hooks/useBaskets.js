import { useContext, useEffect, useRef, useState } from 'react'
import { BasketsContext } from '../context/BasketsContext.js'
import * as api from '../services/baskets.js'

export function useBaskets() {
  const context = useContext(BasketsContext)
  if (!context) throw new Error('useBaskets requires BasketsProvider')
  return context
}

export function useBasketAction() {
  const { uid, reload } = useBaskets()
  const mounted = useRef(true)
  const currentUid = useRef(uid)
  currentUid.current = uid
  const pending = useRef(false)
  const retry = useRef(null)
  const [state, setState] = useState({ uid, pending: false, error: '', notice: '' })
  useEffect(() => { mounted.current = true; return () => { mounted.current = false } }, [])

  async function execute(type, args, notice) {
    if (pending.current || !uid) return null
    pending.current = true
    const signature = JSON.stringify([uid, type, args])
    if (retry.current?.signature !== signature) retry.current = { signature, id: crypto.randomUUID() }
    const operationId = retry.current.id
    setState({ uid, pending: true, error: '', notice: '' })
    try {
      const operation = api[type] || (await import('../services/shopping.js'))[type]
      const result = await operation(uid, ...args, operationId)
      retry.current = null
      if (!mounted.current || currentUid.current !== uid) return null
      if (mounted.current && currentUid.current === uid) {
        await reload()
        if (mounted.current && currentUid.current === uid) setState({ uid, pending: false, error: '', notice })
      }
      return mounted.current && currentUid.current === uid ? { result } : null
    } catch (error) {
      if (mounted.current && currentUid.current === uid) setState({ uid, pending: false, error: api.basketError(error), notice: '' })
      return null
    } finally { pending.current = false }
  }
  const visible = state.uid === uid ? state : { pending: false, error: '', notice: '' }
  return { ...visible, execute }
}
