import { Link, useParams } from 'react-router'
import useShoppingRecord from '../hooks/useShoppingRecord.js'
import ShoppingQuote from '../components/ShoppingQuote.jsx'
import LoadingState from '../components/LoadingState.jsx'
import '../styles/shopping.css'

export default function PurchaseDetailsPage() {
  const { id } = useParams()
  const record = useShoppingRecord('purchase', id)
  return <div className="baskets-page shopping-page"><Link className="button" to="/purchases">All purchase records</Link>
    {record.status === 'loading' ? <LoadingState>Loading purchase record…</LoadingState> : record.status !== 'success' ? <section className="panel state"><h1>{record.status === 'missing' ? 'Purchase record not found' : 'Could not load purchase record'}</h1><p role="alert">{record.error}</p><button onClick={record.reload}>Retry</button></section> : <>
      <div className="page-heading"><div><p className="eyebrow">Purchase recorded</p><h1>{record.data.snapshot.basketName}</h1><p className="intro">Recorded {record.data.purchasedAt.toDate().toLocaleString('en-GB')}.</p></div></div>
      <ShoppingQuote plan={record.data.snapshot} />
      <p className="basket-muted">This record contains the quantities and prices saved at confirmation.</p>
    </>}
  </div>
}
