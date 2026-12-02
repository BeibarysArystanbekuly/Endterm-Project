import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from '../hooks/useAuth.js'
import { listBaskets, basketError } from '../services/baskets.js'
import { BasketsContext } from './BasketsContext.js'

export default function BasketsProvider({ children }) {
  const { user, initializing } = useAuth()
  const uid = user?.uid || null
  const generation = useRef(0)
  const [request, setRequest] = useState({ uid: null, status: 'idle', baskets: [] })
  const reload = useCallback(async () => {
    const started = ++generation.current
    if (!uid) { setRequest({ uid: null, status: 'idle', baskets: [] }); return }
    setRequest((previous) => ({ uid, status: previous.uid === uid && previous.status === 'success' ? 'success' : 'loading', refreshing: true, baskets: previous.uid === uid ? previous.baskets : [] }))
    try {
      const baskets = await listBaskets(uid)
      if (generation.current === started) setRequest({ uid, status: 'success', baskets })
    } catch (error) {
      if (generation.current === started) setRequest({ uid, status: 'error', baskets: [], error: basketError(error) })
    }
  }, [uid])
  useEffect(() => {
    if (!initializing) reload()
    return () => { generation.current += 1 }
  }, [reload, initializing])
  const current = request.uid === uid ? request : { uid, status: 'loading', baskets: [] }
  return <BasketsContext.Provider value={{ ...current, uid, reload }}>{children}</BasketsContext.Provider>
}
