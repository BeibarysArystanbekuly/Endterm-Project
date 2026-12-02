export default function BasketFeedback({ action }) {
  return <>
    {action.error && <p className="error" role="alert">{action.error}</p>}
    {action.notice && <p className="basket-success" role="status">{action.notice}</p>}
  </>
}
