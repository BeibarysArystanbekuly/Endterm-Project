import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import { useBaskets, useBasketAction } from '../hooks/useBaskets.js'
import useBasketComparison from '../hooks/useBasketComparison.js'
import BasketFeedback from '../components/BasketFeedback.jsx'
import LoadingState from '../components/LoadingState.jsx'
import ShoppingQuote, { minorPrice } from '../components/ShoppingQuote.jsx'
import '../styles/shopping.css'

export default function CompareBasketPage() {
  const { id } = useParams()
  const navigate = useNavigate()
  const { baskets, status, error, reload } = useBaskets()
  const basket = baskets.find((record) => record.id === id)
  const [travelPerStore, setTravelPerStore] = useState('0')
  const [maxAgeDays, setMaxAgeDays] = useState('30')
  const [choice, setChoice] = useState('')
  const quote = useBasketComparison(basket, { travelPerStore, maxAgeDays })
  const action = useBasketAction()
  const selected = quote.comparison?.options.find((option) => option.optionId === choice && option.complete)
  async function save() {
    if (!selected) return
    const result = await action.execute('saveShoppingPlan', [id, { optionId: selected.optionId, fingerprint: selected.fingerprint, travelPerStore, maxAgeDays, basketRevision: basket.revision }], 'Shopping plan saved.')
    if (result) navigate(`/shopping-plans/${result.result}`)
  }
  return <div className="baskets-page shopping-page">
    <Link className="button" to={`/baskets/${id}`}>Back to basket</Link>
    <div className="page-heading"><div><p className="eyebrow">BasketWise comparison</p><h1>Compare your shopping trip.</h1><p className="intro">Compare the complete basket and include the cost of visiting each store.</p></div></div>
    {status === 'loading' ? <LoadingState>Loading your basket…</LoadingState> : status === 'error' ? <section className="panel state"><p role="alert">{error}</p><button onClick={reload}>Retry basket</button></section> : !basket ? <section className="panel state"><h2>Basket not found</h2></section> : basket.status === 'purchased' ? <section className="panel state"><h2>This basket has been purchased.</h2><Link to={`/purchases/${basket.purchaseId}`}>View its purchase record</Link></section> : !basket.items.length ? <section className="panel state"><h2>Add products before comparing.</h2><Link to={`/products?basket=${id}`}>Browse products</Link></section> : <>
      <section className="panel shopping-settings"><h2>{basket.name}</h2><p>Seeded prices are fictional KZT examples. Travel cost is charged once per store actually visited.</p><div className="shopping-controls">
        <label>Travel cost per store (KZT)<input type="number" min="0" max="1000000" step="0.01" value={travelPerStore} disabled={action.pending} onChange={(event) => { setTravelPerStore(event.target.value); setChoice('') }} /></label>
        <label>Price observation age<select aria-label="Comparison price observation age" value={maxAgeDays} disabled={action.pending} onChange={(event) => { setMaxAgeDays(event.target.value); setChoice('') }}><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option><option value="0">Any past date</option></select></label>
        <button disabled={action.pending} onClick={() => { setChoice(''); quote.reload(); reload() }}>Refresh comparison</button>
      </div></section>
      {quote.status === 'loading' ? <LoadingState>Comparing prices…</LoadingState> : quote.error ? <section className="panel state"><p role="alert">{quote.error}</p><button onClick={quote.reload}>Retry prices</button></section> : quote.comparison && <>
        <div className="shopping-options" role="group" aria-label="Shopping options">{quote.comparison.options.map((option) => <section className="panel shopping-option" key={option.optionId}>
          <h2>{option.title}</h2><p>{option.coveredCount} of {option.itemCount} products priced</p>
          {option.complete ? <><strong className="shopping-option-total">{minorPrice(option.totalMinor)}</strong><p>Includes {minorPrice(option.travelMinor)} travel</p>{quote.comparison.bestId === option.optionId && <p className="shopping-recommendation">Lowest complete trip total</p>}<button aria-pressed={choice === option.optionId} disabled={action.pending} onClick={() => setChoice(option.optionId)}>{choice === option.optionId ? 'Selected' : `Choose ${option.kind === 'split' ? 'split-store plan' : option.title}`}</button></> : <><p><strong>Incomplete basket</strong></p><p>Partial product subtotal {minorPrice(option.subtotalMinor)}</p><p>Missing prices for {option.missing.map((item) => item.name).join(', ')}.</p></>}
        </section>)}</div>
        {!quote.comparison.bestId && <p className="error" role="alert">No complete shopping plan is available. Every basket product needs a usable price.</p>}
        {selected && <ShoppingQuote plan={selected} />}
        <section className="panel shopping-settings"><BasketFeedback action={action} /><button className="primary" disabled={!selected || action.pending} onClick={save}>{action.pending ? 'Saving plan…' : 'Save selected shopping plan'}</button><p className="basket-muted">The saved plan retains the quantities, stores, price dates and travel cost shown here.</p></section>
      </>}
    </>}
  </div>
}
