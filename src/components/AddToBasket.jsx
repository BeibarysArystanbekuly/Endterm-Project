import { useState } from 'react'
import { Link, useLocation } from 'react-router'
import { useBaskets, useBasketAction } from '../hooks/useBaskets.js'
import BasketFeedback from './BasketFeedback.jsx'
import '../styles/baskets.css'

export default function AddToBasket({ product }) {
  const { uid, baskets: allBaskets, status, error, reload } = useBaskets()
  const baskets = allBaskets.filter((basket) => basket.status !== 'purchased')
  const location = useLocation()
  const [basketId, setBasketId] = useState(new URLSearchParams(location.search).get('basket') || '')
  const [quantity, setQuantity] = useState('1')
  const action = useBasketAction()
  const selected = baskets.some((basket) => basket.id === basketId) ? basketId : ''
  return <section className="panel basket-add" aria-labelledby="add-basket-title">
    <h2 id="add-basket-title">Add to a private basket</h2>
    {!uid ? <p><Link to="/login" state={{ from: { pathname: location.pathname, search: location.search } }}>Sign in</Link> to save this product in your basket.</p> : status === 'loading' ? <p role="status">Loading your baskets…</p> : status === 'error' ? <><p className="error" role="alert">{error}</p><button onClick={reload}>Retry baskets</button></> : baskets.length === 0 ? <p><Link to="/baskets">Create your first basket</Link> before adding products.</p> : <form onSubmit={(event) => {
      event.preventDefault()
      if (selected) action.execute('updateBasket', [selected, { type: 'add', product, quantity }], 'Product added to your basket.')
    }}>
      <label>Choose a basket<select aria-label="Choose a basket" value={selected} required disabled={action.pending} onChange={(event) => setBasketId(event.target.value)}><option value="">Select a basket</option>{baskets.map((basket) => <option key={basket.id} value={basket.id}>{basket.name}</option>)}</select></label>
      <label>Number of packages<input type="number" min="1" max="999" step="1" value={quantity} disabled={action.pending} onChange={(event) => setQuantity(event.target.value)} /></label>
      <button className="primary" disabled={action.pending || !selected}>{action.pending ? 'Adding…' : 'Add to basket'}</button>
      <BasketFeedback action={action} />
      {selected && <Link className="button" to={`/baskets/${selected}`}>Open selected basket</Link>}
    </form>}
  </section>
}
