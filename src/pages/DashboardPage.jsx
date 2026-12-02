import { Link, useSearchParams } from 'react-router'
import LoadingState from '../components/LoadingState.jsx'
import SpendingBreakdown from '../components/SpendingBreakdown.jsx'
import { minorPrice } from '../components/ShoppingQuote.jsx'
import useShoppingDashboard from '../hooks/useShoppingDashboard.js'
import { dashboardSelection, purchaseDate } from '../services/shoppingDashboard.js'
import '../styles/dashboard.css'

export default function DashboardPage() {
  const [params, setParams] = useSearchParams()
  const selection = dashboardSelection(params)
  const { data, status, error, reload, refreshing } = useShoppingDashboard(selection)
  function query(changes) {
    const next = new URLSearchParams(params)
    for (const [key, value] of Object.entries(changes)) { if (value && value !== 'all') next.set(key, value); else next.delete(key) }
    return next
  }
  const statistics = data?.statistics
  const cards = statistics ? [
    ['Recorded trips', statistics.trips, 'Purchases matching the selected period and store'],
    ['Total recorded cost', minorPrice(statistics.totalMinor), 'Products plus travel across matching trips'],
    ['Packages purchased', statistics.packages, 'Whole product packages across matching trips'],
    ['Travel cost', minorPrice(statistics.travelMinor), 'Saved travel assumptions across matching trips'],
    ['Net savings vs baseline', minorPrice(statistics.savingsMinor), `${statistics.baselineCount} trips with a complete single-store baseline; negative means extra cost`],
    ['Current draft baskets', statistics.draftBaskets, 'All current drafts, independent of purchase filters'],
  ] : []
  return <div className="shopping-dashboard">
    <div className="page-heading"><div><p className="eyebrow">BasketWise insights</p><h1>Shopping dashboard</h1><p className="intro">See where your shopping budget goes, using your recorded purchase snapshots.</p></div><Link className="button primary" to="/baskets">Plan a shopping trip</Link></div>
    <section className="panel dashboard-controls shopping-dashboard-controls" aria-labelledby="dashboard-filters-title">
      <div className="section-heading"><h2 id="dashboard-filters-title">Explore your shopping</h2><button onClick={reload} disabled={status === 'loading' || refreshing}>Refresh statistics</button></div>
      <div className="shopping-dashboard-filters">
        <label>Purchase period<select aria-label="Purchase period" value={selection.period} onChange={(event) => setParams(query({ period: event.target.value }))}><option value="all">All time</option><option value="7">Last 7 days</option><option value="30">Last 30 days</option><option value="90">Last 90 days</option></select></label>
        <label>Trips visiting store<select aria-label="Trips visiting store" value={selection.store} onChange={(event) => setParams(query({ store: event.target.value }))}><option value="">All stores</option>{data?.stores.map((store) => <option key={store.id} value={store.id}>{store.name}</option>)}{selection.store && !data?.stores.some((store) => store.id === selection.store) && <option value={selection.store}>{selection.store}</option>}</select></label>
        {(selection.period !== 'all' || selection.store) && <button onClick={() => setParams({})}>Clear dashboard filters</button>}
      </div>
      <p className="dashboard-filter-note">Dates use UTC. Store selection includes whole trips that visit that store. Costs describe recorded quotes; seeded store prices are fictional demonstrations.</p>
    </section>
    <div aria-busy={status === 'loading'}>{status === 'loading' ? <LoadingState>Loading shopping statistics…</LoadingState> : status === 'error' ? <section className="panel state"><h2>Could not load shopping statistics</h2><p role="alert">{error}</p><button onClick={reload}>Try again</button></section> : <>
      <p className="dashboard-scope" role="status">{data.start ? `${data.start} to ${data.today} (UTC)` : 'All recorded purchases through today (UTC)'} · {statistics.trips} matching trips</p>
      <dl className="dashboard-statistics">{cards.map(([label, value, hint]) => <div className="panel statistic-card" role="group" aria-label={label} key={label}><dt>{label}</dt><dd className="statistic-value">{value}</dd><dd className="statistic-hint">{hint}</dd></div>)}</dl>
      {!statistics.trips && <section className="panel dashboard-empty"><h2>No purchases in this selection</h2><p>Record a purchase from a saved shopping plan to see your costs here.</p><Link className="button primary" to="/baskets">Open my baskets</Link></section>}
      <div className="dashboard-breakdowns">
        <SpendingBreakdown title="Product cost by store" entries={data.byStore} totalMinor={statistics.totalMinor - statistics.travelMinor} getLink={(store) => ({ pathname: '/dashboard', search: `?${query({ store })}` })} />
        <SpendingBreakdown title="Product cost by category" entries={data.byCategory} totalMinor={statistics.totalMinor - statistics.travelMinor} getLink={(category) => ({ pathname: '/products', search: `?${new URLSearchParams({ category })}` })} />
      </div>
      <section className="panel dashboard-preview" aria-labelledby="recent-purchases-title"><div className="section-heading"><h2 id="recent-purchases-title">Recent matching purchases</h2><Link className="button" to="/purchases">Full purchase history</Link></div>
        {data.records.length ? <ul className="dashboard-purchases">{data.records.slice(0, 8).map((purchase) => <li key={purchase.id}><Link to={`/purchases/${purchase.id}`}><strong>{purchase.snapshot.basketName}</strong><span>{purchaseDate(purchase)} · {minorPrice(purchase.snapshot.totalMinor)}</span></Link></li>)}</ul> : <p className="dashboard-muted">Your recorded shopping trips will appear here.</p>}
      </section>
    </>}</div>
  </div>
}
