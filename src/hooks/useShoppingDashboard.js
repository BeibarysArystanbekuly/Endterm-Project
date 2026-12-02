import { useMemo } from 'react'
import { useBaskets } from './useBaskets.js'
import useShoppingRecord from './useShoppingRecord.js'
import { shoppingDashboard } from '../services/shoppingDashboard.js'

export default function useShoppingDashboard(selection) {
  const baskets = useBaskets()
  const purchases = useShoppingRecord('history')
  const { period, store } = selection
  const data = useMemo(() => baskets.status === 'success' && purchases.status === 'success'
    ? shoppingDashboard(baskets.baskets, purchases.data, { period, store }) : null,
  [baskets.status, baskets.baskets, purchases.status, purchases.data, period, store])
  const error = baskets.error || purchases.error
  const status = baskets.status === 'error' || purchases.status === 'error' ? 'error' : data ? 'success' : 'loading'
  function reload() { baskets.reload(); purchases.reload() }
  return { data, error, status, reload, refreshing: Boolean(baskets.refreshing) }
}
