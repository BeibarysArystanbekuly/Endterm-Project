import { useState } from 'react'
import { Link, useLocation, useNavigate, useParams } from 'react-router'
import { useBaskets, useBasketAction } from '../hooks/useBaskets.js'
import BasketForm from '../components/BasketForm.jsx'
import BasketLine from '../components/BasketLine.jsx'
import BasketFeedback from '../components/BasketFeedback.jsx'
import LoadingState from '../components/LoadingState.jsx'
import { formatPrice } from '../api/productModel.js'
import '../styles/baskets.css'

export default function BasketDetailsPage() {
  const { id } = useParams()
  const location = useLocation()
  const [notice, setNotice] = useState(location.state?.notice || '')
  const { baskets, status, error, reload } = useBaskets()
  const action = useBasketAction()
  const navigate = useNavigate()
  const [editing, setEditing] = useState(false)
  const [confirmDelete, setConfirmDelete] = useState(false)
  const basket = baskets.find((record) => record.id === id)
  async function remove() {
    const deleted = await action.execute('deleteBasket', [id], 'Basket deleted.')
    if (deleted) navigate('/baskets', { replace: true })
  }
  return <div className="baskets-page">
    <Link className="button" to="/baskets">All baskets</Link>
    {status === 'loading' ? <LoadingState>Loading your basket…</LoadingState> : status === 'error' ? <section className="panel state"><p className="error" role="alert">{error}</p><button onClick={reload}>Try again</button></section> : !basket ? <section className="panel state"><h1>Basket not found</h1><p>This basket may have been removed or belong to a different account.</p></section> : <>
      {notice && <p className="basket-success" role="status">{notice}</p>}
      <section className="panel basket-panel">
        <p className="eyebrow">Private shopping list</p><h1>{basket.name}</h1>
        <p>{basket.budget === null ? 'No budget set' : `Budget ${formatPrice(basket.budget)}`}</p>
        {basket.notes && <p>{basket.notes}</p>}
        <p className="basket-muted">{basket.items.length} different products · {basket.items.reduce((count, item) => count + item.quantity, 0)} packages</p>
        <div className="basket-actions"><button disabled={basket.status === 'purchased'} onClick={() => setEditing(!editing)}>{editing ? 'Close details editor' : 'Edit basket details'}</button>{basket.status !== 'purchased' && <><Link className="button primary" to={`/products?basket=${id}`}>Browse products to add</Link><Link className="button" to={`/baskets/${id}/compare`}>Compare shopping options</Link></>}</div>
        {editing && basket.status !== 'purchased' && <BasketForm key={id} basket={basket} onSaved={() => { setEditing(false); setNotice('Basket details saved.') }} />}
      </section>
      {basket.status === 'purchased' ? <p className="basket-success" role="status">Purchased · <Link to={`/purchases/${basket.purchaseId}`}>View purchase record</Link></p> : basket.savedPlanId && <p className="basket-success"><Link to={`/shopping-plans/${basket.savedPlanId}`}>Review saved shopping plan</Link></p>}
      {basket.items.length ? <ul className="basket-lines">{basket.items.map((item) => <BasketLine key={item.productId} item={item} basketId={id} readOnly={basket.status === 'purchased'} />)}</ul> : <section className="panel state"><h2>Your basket is empty.</h2><p>Choose products from the catalog and set how many packages you need.</p></section>}
      <section className="panel basket-panel">
        <BasketFeedback action={action} />
        {confirmDelete ? <><p>Delete “{basket.name}” and all its entries?</p><div className="basket-actions"><button className="danger" disabled={action.pending} onClick={remove}>{action.pending ? 'Deleting…' : 'Confirm delete basket'}</button><button disabled={action.pending} onClick={() => setConfirmDelete(false)}>Keep basket</button></div></> : <button className="text-danger" onClick={() => setConfirmDelete(true)}>Delete basket</button>}
      </section>
    </>}
  </div>
}
