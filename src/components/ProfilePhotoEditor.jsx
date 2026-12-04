import { useEffect, useRef, useState } from 'react'
import useProfilePhoto from '../hooks/useProfilePhoto.js'
import { prepareProfilePhoto } from '../services/prepareProfilePhoto.js'

export default function ProfilePhotoEditor({ user }) {
  const profile = useProfilePhoto()
  const input = useRef(null)
  const generation = useRef(0)
  const [draft, setDraft] = useState(null)
  const [processing, setProcessing] = useState(false)
  const [feedback, setFeedback] = useState({ error: '', notice: '' })
  const [failedPhoto, setFailedPhoto] = useState(null)
  useEffect(() => () => { generation.current++ }, [])
  const photo = draft || profile.photo
  const busy = processing || profile.pending
  async function choose(event) {
    const file = event.target.files?.[0]
    event.target.value = ''
    if (!file) return
    const started = ++generation.current
    setProcessing(true); setFeedback({ error: '', notice: '' })
    try {
      const value = await prepareProfilePhoto(file)
      if (generation.current === started) setDraft(value)
    } catch (error) { if (generation.current === started) setFeedback({ error: error.message, notice: '' }) }
    finally { if (generation.current === started) setProcessing(false) }
  }
  async function save(value) {
    setFeedback({ error: '', notice: '' })
    if (await profile.save(value)) { setDraft(null); setFeedback({ error: '', notice: value ? 'Profile picture saved.' : 'Profile picture removed.' }) }
  }
  const error = feedback.error || profile.error
  return <>
    <div className="profile-identity">
      <div className="profile-avatar" aria-busy={profile.status === 'loading' || busy}>
        {photo && photo !== failedPhoto ? <img src={photo} alt="Your profile picture" referrerPolicy="no-referrer" onError={() => setFailedPhoto(photo)} /> : <span aria-label="Default profile picture">{(user.displayName || user.email || 'B').slice(0, 1).toUpperCase()}</span>}
      </div>
      <div className="profile-identity-copy"><h2>{user.displayName || 'Your shopping account'}</h2><p className="profile-email">{user.email || 'No email provided'}</p>
        <div className="profile-photo-actions">
          <input className="sr-only" type="file" accept="image/jpeg,image/png,image/webp" aria-label="Choose profile picture" ref={input} onChange={choose} disabled={busy || profile.status !== 'success'} />
          <button type="button" disabled={busy || profile.status !== 'success'} onClick={() => input.current?.click()}>{processing ? 'Preparing…' : 'Change picture'}</button>
          {profile.photo && !draft && <button type="button" className="photo-remove" disabled={busy} onClick={() => save(null)}>Remove</button>}
        </div>
      </div>
    </div>
    {profile.status === 'loading' && <p className="profile-photo-feedback" role="status">Loading your picture…</p>}
    {draft && <div className="profile-photo-review"><p>Preview shown above. Your image is cropped to a square.</p><div><button className="primary" disabled={busy} onClick={() => save(draft)}>{profile.pending ? 'Saving…' : 'Save picture'}</button><button disabled={busy} onClick={() => { setDraft(null); setFeedback({ error: '', notice: '' }) }}>Cancel</button></div></div>}
    {error && <p className="profile-photo-feedback error" role="alert">{error}{profile.status === 'error' && <> <button onClick={profile.reload}>Retry picture</button></>}</p>}
    {feedback.notice && <p className="profile-photo-feedback" role="status">{feedback.notice}</p>}
  </>
}
