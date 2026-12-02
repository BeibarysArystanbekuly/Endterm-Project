import { useEffect, useRef, useState } from 'react'
import { useBasketAction } from '../hooks/useBaskets.js'
import BasketFeedback from './BasketFeedback.jsx'

export default function BasketLine({ item, basketId, readOnly = false }) {
  const [quantity, setQuantity] = useState(String(item.quantity))
  const savedQuantity = useRef(item.quantity)
  useEffect(() => {
    const previous = String(savedQuantity.current)
    setQuantity((draft) => draft === previous ? String(item.quantity) : draft)
    savedQuantity.current = item.quantity
  }, [item.quantity])
  const action = useBasketAction()
  return <li className="basket-line">
    <div><h3>{item.name}</h3><p>{item.brand || 'Brand unspecified'} · {item.packageLabel || 'Package size unspecified'}</p><p className="basket-muted">{item.category}</p></div>
    {readOnly ? <p>{item.quantity} packages purchased</p> : <form onSubmit={async (event) => {
      event.preventDefault()
      await action.execute('updateBasket', [basketId, { type: 'quantity', productId: item.productId, quantity }], 'Package quantity saved.')
    }} noValidate>
      <label>Packages for {item.name}<input type="number" min="1" max="999" step="1" value={quantity} disabled={action.pending} onChange={(event) => setQuantity(event.target.value)} /></label>
      <div className="basket-actions"><button type="submit" disabled={action.pending}>{action.pending ? 'Saving?' : 'Update quantity'}</button><button type="button" disabled={action.pending} onClick={() => action.execute('updateBasket', [basketId, { type: 'remove', productId: item.productId }], 'Product removed.')}>Remove product</button></div>
      <BasketFeedback action={action} />
    </form>}
  </li>
}
