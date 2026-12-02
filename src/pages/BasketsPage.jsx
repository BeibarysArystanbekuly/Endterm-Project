import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router'
import { useBaskets } from '../hooks/useBaskets.js'
import BasketForm from '../components/BasketForm.jsx'
import LoadingState from '../components/LoadingState.jsx'
import { formatPrice } from '../api/productModel.js'
import '../styles/baskets.css'

export default function BasketsPage() {
  const { baskets, status, error, reload } = useBaskets()
  const navigate = useNavigate()
  const packages = useMemo(() => baskets.filter((basket) => basket.status !== 'purchased').reduce((total, basket) => total + basket.items.reduce((count, item) => count + item.quantity, 0), 0), [baskets])
  return <div className="baskets-page">
    <div className="page-heading"><div><p className="eyebrow">BasketWise</p><h1>My baskets</h1><p className="intro">Your grocery lists stay with your account across devices.</p></div><button onClick={reload} disabled={status === 'loading'}>Refresh baskets</button></div>
    <section className="panel basket-panel"><BasketForm onSaved={(id) => navigate(`/baskets/${id}`, { state: { notice: 'Basket created.' } })} /></section>
    {status === 'loading' ? <LoadingState>Loading private baskets…</LoadingState> : status === 'error' ? <section className="panel state"><p className="error" role="alert">{error}</p><button onClick={reload}>Try again</button></section> : <>
      <p role="status">{baskets.length} baskets · {packages} packages in draft baskets</p>
      {baskets.length === 0 ? <section className="panel state"><h2>Your first shopping list starts here.</h2><p>Create a basket, then add products from the catalog.</p></section> : <ul className="basket-grid">{baskets.map((basket) => <li key={basket.id}><Link className="panel basket-card" to={`/baskets/${basket.id}`}><h2>{basket.name}</h2><p>{basket.status === 'purchased' ? 'Purchased' : 'Draft'}</p><p>{basket.items.length} different products</p><p>{basket.budget === null ? 'No budget set' : `Budget ${formatPrice(basket.budget)}`}</p>{basket.notes && <p className="basket-muted">{basket.notes}</p>}<span>Open basket</span></Link></li>)}</ul>}
    </>}
    <p className="basket-muted">An internet connection is needed to load and save private baskets.</p>
  </div>
}
