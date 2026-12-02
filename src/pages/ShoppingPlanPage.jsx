import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import useShoppingRecord from '../hooks/useShoppingRecord.js'
import { useBaskets, useBasketAction } from '../hooks/useBaskets.js'
import BasketFeedback from '../components/BasketFeedback.jsx'
import LoadingState from '../components/LoadingState.jsx'
import ShoppingQuote from '../components/ShoppingQuote.jsx'
import '../styles/shopping.css'

export default function ShoppingPlanPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const record = useShoppingRecord('plan', id)
  const { baskets, status, error, reload } = useBaskets()
  const action = useBasketAction()
  const [confirming, setConfirming] = useState(false)
  const plan = record.data
  const basket = baskets.find((item) => item.id === plan?.basketId)
  const current = basket?.status !== 'purchased' && basket?.savedPlanId === id && basket?.revision === plan?.basketRevision
  async function purchase() {
    const result = await action.execute('confirmPurchase', [plan.basketId, id], 'Purchase recorded.')
    if (result) navigate(`/purchases/${result.result}`, { replace: true })
  }
  return <div className="baskets-page shopping-page"><Link className="button" to="/baskets">My baskets</Link>
    {record.status === 'loading' ? <LoadingState>Loading saved shopping plan…</LoadingState> : record.status !== 'success' ? <section className="panel state"><h1>{record.status === 'missing' ? 'Shopping plan not found' : 'Could not load shopping plan'}</h1><p role="alert">{record.error}</p><button onClick={record.reload}>Retry</button></section> : <>
      <div className="page-heading"><div><p className="eyebrow">Saved shopping plan</p><h1>{plan.basketName}</h1></div></div>
      <ShoppingQuote plan={plan} />
      <section className="panel shopping-settings"><BasketFeedback action={action} />
        {status === 'loading' ? <LoadingState>Checking the current basket…</LoadingState> : status === 'error' ? <><p role="alert">{error || 'Could not check the current basket.'}</p><button onClick={reload}>Retry basket check</button></> : basket?.status === 'purchased' ? <p>This basket has a purchase record. <Link to={`/purchases/${basket.purchaseId}`}>View purchase record</Link></p> : !current ? <><p>This plan is out of date or its basket was removed.</p><Link to={`/baskets/${plan.basketId}/compare`}>Compare the current basket</Link><button onClick={reload}>Refresh baskets</button></> : confirming ? <><p>Record this shopping plan in your purchase history and mark the basket purchased?</p><div className="basket-actions"><button className="primary" disabled={action.pending} onClick={purchase}>{action.pending ? 'Recording purchase…' : 'Confirm purchase record'}</button><button disabled={action.pending} onClick={() => setConfirming(false)}>Keep planning</button></div></> : <button className="primary" onClick={() => setConfirming(true)}>Record purchase</button>}
      </section>
    </>}
  </div>
}
