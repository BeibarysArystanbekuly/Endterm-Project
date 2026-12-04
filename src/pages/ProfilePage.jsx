import { Link } from 'react-router'
import { useAuth } from '../hooks/useAuth.js'
import { useBaskets } from '../hooks/useBaskets.js'
import LogoutButton from '../components/LogoutButton.jsx'
import ProfilePhotoEditor from '../components/ProfilePhotoEditor.jsx'
import ChangePassword from '../components/ChangePassword.jsx'
import '../styles/pages.css'
import '../styles/profile.css'

export default function ProfilePage() {
  const { user } = useAuth()
  const { baskets, status, error, reload } = useBaskets()
  return <div className="profile-page">
    <div className="profile-heading"><div><p className="eyebrow">Your account</p><h1 id="profile-title">Profile</h1></div><LogoutButton /></div>
    <section className="panel profile-card" aria-labelledby="profile-title">
      <ProfilePhotoEditor key={user.uid} user={user} />
      <div className="profile-activity"><h2>My shopping activity</h2>
        {status === 'loading' ? <p role="status">Loading your baskets…</p> : status === 'error' ? <div><p role="alert">{error}</p><button onClick={reload}>Retry baskets</button></div> : <dl className="profile-stats"><div><dd>{baskets.length}</dd><dt>Private baskets</dt></div><div><dd>{baskets.reduce((total, basket) => total + basket.items.length, 0)}</dd><dt>Product entries</dt></div></dl>}
      </div>
      <nav className="profile-shortcuts" aria-label="Your shopping activity">
        <Link to="/baskets"><span aria-hidden="true">01</span>My baskets<span aria-hidden="true">↗</span></Link>
        <Link to="/dashboard"><span aria-hidden="true">02</span>Dashboard<span aria-hidden="true">↗</span></Link>
        <Link to="/purchases"><span aria-hidden="true">03</span>Purchase history<span aria-hidden="true">↗</span></Link>
      </nav>
      <div className="profile-security-row"><p className="profile-note">Your picture and shopping lists stay with your account across devices.</p><ChangePassword key={user.uid} user={user} /></div>
    </section>
  </div>
}
