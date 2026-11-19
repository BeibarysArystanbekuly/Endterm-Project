export default function CachedDataNotice({ info }) {
  if (!info) return null
  return (
    <p className="cached-data-notice" role="status">
      Showing cached data{info.savedAt ? ` saved ${new Date(info.savedAt).toLocaleString()}` : ''}.
      {' '}The latest data is unavailable. This saved copy may be out of date.
    </p>
  )
}
