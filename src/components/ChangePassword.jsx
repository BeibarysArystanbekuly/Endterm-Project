import { useEffect, useId, useRef, useState } from 'react'
import { changeOwnPassword, hasPasswordProvider, passwordChangeValidation, passwordChangeError, PASSWORD_REQUIREMENTS } from '../services/passwords.js'
import '../styles/password.css'

export default function ChangePassword({ user }) {
  const dialog = useRef(null)
  const trigger = useRef(null)
  const active = useRef(true)
  const busy = useRef(false)
  const headingId = useId()
  const rulesId = useId()
  const [current, setCurrent] = useState('')
  const [next, setNext] = useState('')
  const [confirmation, setConfirmation] = useState('')
  const [pending, setPending] = useState(false)
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  useEffect(() => { active.current = true; return () => { active.current = false } }, [])
  function clearFields() { setCurrent(''); setNext(''); setConfirmation(''); setError('') }
  function open() { clearFields(); setNotice(''); dialog.current.showModal() }
  function close() { if (!busy.current) dialog.current.close() }
  async function submit(event) {
    event.preventDefault()
    if (busy.current) return
    const message = passwordChangeValidation(current, next, confirmation)
    if (message) { setError(message); return }
    busy.current = true; setPending(true); setError('')
    try {
      await changeOwnPassword(current, next, confirmation)
      if (!active.current) return
      clearFields()
      setNotice('Password changed. Use your new password next time you sign in.')
      dialog.current.close()
    } catch (failure) { if (active.current) setError(passwordChangeError(failure)) }
    finally { busy.current = false; if (active.current) setPending(false) }
  }
  const passwordAccount = hasPasswordProvider(user)
  const googleAccount = user.providerData?.some((provider) => provider.providerId === 'google.com')
  return <div className="profile-password">
    <button ref={trigger} type="button" onClick={open}>Change password</button>
    {notice && <p className="profile-password-notice" role="status">{notice}</p>}
    <dialog className="password-dialog" ref={dialog} aria-labelledby={headingId} onCancel={(event) => { if (busy.current) event.preventDefault() }} onClose={() => { if (active.current) { clearFields(); trigger.current?.focus() } }}>
      <div className="password-dialog-heading"><div><p className="eyebrow">Account security</p><h2 id={headingId}>Change password</h2></div><button type="button" aria-label="Close password settings" disabled={pending} onClick={close}>×</button></div>
      {passwordAccount ? <form onSubmit={submit} noValidate aria-label="Change password"><p className="password-dialog-intro">Confirm your current password to choose a new one.</p><fieldset disabled={pending}>
        <legend className="sr-only">Your passwords</legend>
        <label>Current password<input type="password" autoComplete="current-password" required value={current} onChange={(event) => setCurrent(event.target.value)} /></label>
        <label>New password<input type="password" autoComplete="new-password" required minLength={8} aria-describedby={rulesId} value={next} onChange={(event) => setNext(event.target.value)} /></label>
        <p id={rulesId} className="password-rules">{PASSWORD_REQUIREMENTS}</p>
        <label>Confirm new password<input type="password" autoComplete="new-password" required value={confirmation} onChange={(event) => setConfirmation(event.target.value)} /></label>
        {error && <p role="alert" className="password-error">{error}</p>}
        <div className="password-dialog-actions"><button type="button" onClick={close}>Cancel</button><button type="submit" className="primary">{pending ? 'Changing password…' : 'Save new password'}</button></div>
      </fieldset></form> : <div className="password-provider-info"><p>{googleAccount ? 'You sign in with Google. Your Google password is managed in your Google Account.' : 'Your password is managed by your sign-in provider. Change it in that account’s security settings.'}</p>{googleAccount && <a className="button primary" href="https://myaccount.google.com/security" target="_blank" rel="noreferrer">Open Google security settings</a>}<button onClick={close}>Close</button></div>}
    </dialog>
  </div>
}
