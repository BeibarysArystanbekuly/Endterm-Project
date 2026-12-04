import { useState } from 'react'
import { Link, Navigate, useLocation } from 'react-router'
import { useAuth } from '../hooks/useAuth.js'
import { authErrorMessage } from '../utils/authErrorMessage.js'
import '../styles/pages.css'
import { passwordRequirementError } from '../services/passwords.js'

export default function AuthForm({ creatingAccount = false }) {
  const location = useLocation()
  const destination = location.state?.from
  const returnTo = destination?.pathname?.startsWith('/') && !destination.pathname.startsWith('//') ? destination : '/profile'
  const { user, loading, initializing, error, clearError, signup, login, loginWithGoogle } = useAuth()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [validationError, setValidationError] = useState('')
  const [pending, setPending] = useState('')
  const busy = loading || Boolean(pending)

  async function submit(action) {
    if (busy) return
    clearError()
    setValidationError('')
    if (action === 'email') {
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email.trim())) {
        setValidationError('Enter a valid email address.')
        return
      }
      if (!password) {
        setValidationError('Enter your password.')
        return
      }
      if (creatingAccount && passwordRequirementError(password)) {
        setValidationError('Use at least 8 characters, one number, and one special character.')
        return
      }
      if (creatingAccount && password !== confirmation) {
        setValidationError('Passwords do not match.')
        return
      }
    }
    setPending(action)
    try {
      if (action === 'google') await loginWithGoogle()
      else if (creatingAccount) await signup(email.trim(), password)
      else await login(email.trim(), password)
      setPassword('')
      setConfirmation('')
    } catch {
      // AuthProvider exposes Firebase errors for the alert below.
    } finally {
      setPending('')
    }
  }

  if (!initializing && user) return <Navigate to={returnTo} replace />

  const message = validationError || (error ? authErrorMessage(error) : '')

  return (
    <section className="panel login-layout" aria-labelledby="login-title">
      <div className="login-introduction">
        <span className="brand-mark" aria-hidden="true">B</span>
        <p className="eyebrow">Your shopping account</p>
        <h2>A plan for every basket.</h2>
        <p>Save your baskets, compare shopping trips, and keep your purchase history together.</p>
        <p className="login-aside-note">Shop with a plan.</p>
      </div>
      <div className="login-content" aria-busy={busy}>
        <h1 id="login-title">{creatingAccount ? 'Create account' : 'Login'}</h1>
        {message && <p className="auth-error" role="alert">{message}</p>}
        {initializing ? <p className="intro" role="status">Restoring your session…</p> : (
          <>
            <p className="intro">{creatingAccount ? 'Create your account with an email and password.' : 'Welcome back. Sign in to your account.'}</p>
            <form className="login-form" aria-label={creatingAccount ? 'Signup' : 'Login'} noValidate onSubmit={(event) => { event.preventDefault(); submit('email') }}>
              <fieldset disabled={busy}>
                <legend className="sr-only">{creatingAccount ? 'Create account' : 'Sign in'} with email</legend>
                <label htmlFor="login-email">Email</label>
                <input id="login-email" type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" />
                <label htmlFor="login-password">Password</label>
                <input id="login-password" type="password" autoComplete={creatingAccount ? 'new-password' : 'current-password'} required minLength={creatingAccount ? 8 : undefined} value={password} onChange={(event) => setPassword(event.target.value)} />
                {creatingAccount && <>
                  <p className="login-note">Use at least 8 characters, one number, and one special character.</p>
                  <label htmlFor="signup-confirmation">Confirm password</label>
                  <input id="signup-confirmation" type="password" autoComplete="new-password" required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} />
                </>}
                <button className="primary" type="submit" disabled={busy}>{pending === 'email' ? 'Please wait…' : creatingAccount ? 'Create account' : 'Sign in'}</button>
              </fieldset>
            </form>
            {!creatingAccount && <>
              <p className="auth-divider">or</p>
              <button className="auth-wide" type="button" disabled={busy} onClick={() => submit('google')}>
                {pending === 'google' ? 'Opening Google...' : 'Continue with Google'}
              </button>
            </>}
            <Link className="auth-switch" to={creatingAccount ? '/login' : '/signup'} onClick={() => { clearError(); setValidationError('') }}>
              {creatingAccount ? 'Already have an account? Sign in' : 'New here? Create an account'}
            </Link>
          </>
        )}
        <p className="login-note">Your private baskets stay with your account after you sign out.</p>
        <Link className="inline-link" to="/products">Continue to products <span aria-hidden="true">→</span></Link>
      </div>
    </section>
  )
}
