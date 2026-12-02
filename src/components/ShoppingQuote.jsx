import { formatPrice } from '../api/productModel.js'

export function minorPrice(value) { return value === null || value === undefined ? 'Unavailable' : formatPrice(value / 100) }

export default function ShoppingQuote({ plan }) {
  return <section className="panel shopping-quote">
    <h2>{plan.title}</h2>
    <p className="shopping-source">{plan.lines.every((line) => line.source === 'demo') ? 'Demonstration prices from fictional stores' : 'Recorded price observations'} · comparison dated {plan.asOf}</p>
    <dl className="shopping-totals">
      <div><dt>Products</dt><dd>{minorPrice(plan.subtotalMinor)}</dd></div>
      <div><dt>Travel · {plan.storeIds.length} stores</dt><dd>{minorPrice(plan.travelMinor)}</dd></div>
      <div><dt>Total</dt><dd>{minorPrice(plan.totalMinor)}</dd></div>
      <div><dt>Compared with cheapest complete single-store trip</dt><dd>{plan.savingsMinor === null ? 'No complete baseline' : plan.savingsMinor >= 0 ? `${minorPrice(plan.savingsMinor)} savings` : `${minorPrice(-plan.savingsMinor)} additional cost`}</dd></div>
      <div><dt>Budget</dt><dd>{plan.budgetMinor === null ? 'No budget set' : minorPrice(plan.budgetMinor)}</dd></div>
      <div><dt>Budget difference</dt><dd>{plan.budgetRemainingMinor === null ? 'No budget set' : plan.budgetRemainingMinor >= 0 ? `${minorPrice(plan.budgetRemainingMinor)} remaining` : `${minorPrice(-plan.budgetRemainingMinor)} over budget`}</dd></div>
    </dl>
    <ul className="shopping-lines">{plan.lines.map((line) => <li key={line.productId}>
      <h3>{line.name}</h3><p>{line.brand || 'Brand unspecified'} · {line.packageLabel || 'Package size unspecified'}</p>
      <p>{line.quantity} packages × {minorPrice(line.packagePriceMinor)} = <strong>{minorPrice(line.lineTotalMinor)}</strong></p>
      <p>{line.storeName} · observed {line.observedAt} · {line.source === 'demo' ? 'Demonstration' : line.source}</p>
      <p className="basket-muted">{line.packageQuantity && ['g', 'ml'].includes(line.packageUnit) ? `${minorPrice(Math.round(line.packagePriceMinor / line.packageQuantity * 1000))} / ${line.packageUnit === 'g' ? 'kg' : 'L'}` : 'Unit price unavailable because package size is unspecified'}</p>
    </li>)}</ul>
  </section>
}
