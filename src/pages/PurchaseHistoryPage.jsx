import { Link } from 'react-router'
import useShoppingRecord from '../hooks/useShoppingRecord.js'
import LoadingState from '../components/LoadingState.jsx'
import { minorPrice } from '../components/ShoppingQuote.jsx'
import '../styles/shopping.css'

export default function PurchaseHistoryPage() {
  const record = useShoppingRecord('history')
  return <div className="baskets-page shopping-page"><div className="page-heading"><div><p className="eyebrow">BasketWise</p><h1>Purchase history</h1><p className="intro">Your recorded shopping trips and their saved price snapshots.</p></div><button onClick={record.reload} disabled={record.status === 'loading'}>Refresh history</button></div>
    {record.status === 'loading' ? <LoadingState>Loading purchase history…</LoadingState> : record.status !== 'success' ? <section className="panel state"><p role="alert">{record.error}</p><button onClick={record.reload}>Try again</button></section> : record.data.length === 0 ? <section className="panel state"><h2>No purchases recorded yet.</h2><Link to="/baskets">Choose a basket to compare</Link></section> : <ul className="basket-grid">{record.data.map((purchase) => <li key={purchase.id}><Link className="panel basket-card" to={`/purchases/${purchase.id}`}><h2>{purchase.snapshot.basketName}</h2><p>{minorPrice(purchase.snapshot.totalMinor)}</p><p>{purchase.snapshot.lines.length} products · {purchase.snapshot.storeIds.length} stores</p><p>{purchase.purchasedAt.toDate().toLocaleDateString('en-GB')}</p><p className="basket-muted">{purchase.snapshot.lines.every((line) => line.source === 'demo') ? 'Demonstration price snapshot' : 'Recorded price snapshot'}</p><span>View purchase record</span></Link></li>)}</ul>}
  </div>
}
