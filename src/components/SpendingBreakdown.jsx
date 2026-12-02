import { useId } from 'react'
import { Link } from 'react-router'
import { minorPrice } from './ShoppingQuote.jsx'

export default function SpendingBreakdown({ title, entries, totalMinor, getLink }) {
  const heading = useId()
  return <section className="panel dashboard-breakdown" aria-labelledby={heading}>
    <div className="section-heading"><div><h2 id={heading}>{title}</h2><p className="dashboard-muted">Product cost only; travel is shown separately.</p></div></div>
    {entries.length ? <ul className="breakdown-list">{entries.map((entry) => <li key={entry.id}>
      <Link to={getLink(entry.id)}><span className="breakdown-label"><strong>{entry.name}</strong><span>{minorPrice(entry.amountMinor)}</span></span>
        <span className="breakdown-label dashboard-muted">{entry.packages} packages · {totalMinor ? Math.round(entry.amountMinor / totalMinor * 100) : 0}% of product cost</span>
        <span className="breakdown-track" aria-hidden="true"><span style={{ width: `${totalMinor ? entry.amountMinor / totalMinor * 100 : 0}%` }} /></span>
      </Link></li>)}</ul> : <p className="dashboard-muted">No purchases in this selection.</p>}
  </section>
}
