import { useState } from 'react'
import { useBasketAction } from '../hooks/useBaskets.js'
import BasketFeedback from './BasketFeedback.jsx'

export default function BasketForm({ basket, onSaved }) {
  const [name, setName] = useState(basket?.name || '')
  const [budget, setBudget] = useState(basket?.budget ?? '')
  const [notes, setNotes] = useState(basket?.notes || '')
  const action = useBasketAction()
  const prefix = basket ? 'edit-basket' : 'create-basket'
  async function submit(event) {
    event.preventDefault()
    const values = { name, budget, notes }
    const saved = basket
      ? await action.execute('updateBasket', [basket.id, { type: 'details', values }], 'Basket details saved.')
      : await action.execute('createBasket', [values], 'Basket created.')
    if (saved) onSaved?.(basket?.id || saved.result)
  }
  return <form className="basket-form" onSubmit={submit} noValidate>
    <fieldset disabled={action.pending}>
      <legend>{basket ? 'Edit basket details' : 'Create a basket'}</legend>
      <label htmlFor={`${prefix}-name`}>Basket name</label>
      <input id={`${prefix}-name`} value={name} onChange={(event) => setName(event.target.value)} maxLength={80} required placeholder="Weekly groceries" />
      <label htmlFor={`${prefix}-budget`}>Budget (KZT, optional)</label>
      <input id={`${prefix}-budget`} type="number" min="0" max="1000000000" step="0.01" value={budget} onChange={(event) => setBudget(event.target.value)} />
      <label htmlFor={`${prefix}-notes`}>Notes (optional)</label>
      <textarea id={`${prefix}-notes`} rows={3} maxLength={1000} value={notes} onChange={(event) => setNotes(event.target.value)} />
      <BasketFeedback action={action} />
      <button className="primary" type="submit">{action.pending ? 'Saving…' : basket ? 'Save basket details' : 'Create basket'}</button>
    </fieldset>
  </form>
}
