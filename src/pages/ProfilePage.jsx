import { Link } from 'react-router'
import { useAuth } from '../hooks/useAuth.js'
import { useBaskets } from '../hooks/useBaskets.js'
import LogoutButton from '../components/LogoutButton.jsx'
import '../styles/pages.css'

export default function ProfilePage() {
  const { user } = useAuth()
  const { baskets, status, error, reload } = useBaskets()
  return (
    <section className="panel content-panel profile-panel" aria-labelledby="profile-title">
      <p className="eyebrow">Your account</p><h1 id="profile-title">Profile</h1>
      <p className="intro">Your account and private shopping activity.</p>
      <dl className="profile-details"><div><dt>Email</dt><dd>{user.email || 'No email provided'}</dd></div><div><dt>UID</dt><dd>{user.uid}</dd></div></dl>
      <h2>My shopping activity</h2>
      {status === 'loading' ? <p role="status">Loading your baskets…</p> : status === 'error' ? <><p role="alert">{error}</p><button onClick={reload}>Retry baskets</button></> : <p>{baskets.length} private baskets · {baskets.reduce((total, basket) => total + basket.items.length, 0)} product entries</p>}
      <p><Link className="button" to="/baskets">Manage my baskets</Link></p>
      <p><Link className="button" to="/dashboard">View shopping dashboard</Link></p>
      <p><Link className="button" to="/purchases">View purchase history</Link></p>
      <p className="login-note">Your baskets are saved to your account and available after you sign in again.</p>
      <LogoutButton className="primary" />
    </section>
  )
}
