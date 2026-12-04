import { useCallback, useEffect, useRef, useState } from 'react'
import { useAuth } from './useAuth.js'
import { getProfilePhoto, saveProfilePhoto, providerPhotoURL } from '../services/profilePhoto.js'

function photoError(error) {
  if (['permission-denied', 'unauthenticated'].includes(error.code)) return 'Sign in again to access your profile picture.'
  if (['unavailable', 'deadline-exceeded', 'unknown'].includes(error.code)) return 'Your picture is unavailable. Reconnect and try again.'
  return error.message || 'Your picture could not be saved. Try again.'
}

export default function useProfilePhoto() {
  const { user } = useAuth()
  const uid = user?.uid || null
  const activeUid = useRef(uid)
  activeUid.current = uid
  const alive = useRef(true)
  const saving = useRef(null)
  const [attempt, setAttempt] = useState(0)
  const [request, setRequest] = useState({ uid: null, status: 'loading' })
  const [action, setAction] = useState({ uid: null, pending: false, error: '' })
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  useEffect(() => {
    if (!uid) return
    let current = true
    getProfilePhoto(uid).then(
      (data) => { if (current) setRequest({ uid, status: 'success', ...data }) },
      (error) => { if (current) setRequest({ uid, status: 'error', error: photoError(error) }) },
    )
    return () => { current = false }
  }, [uid, attempt])
  const reload = useCallback(() => { setRequest({ uid: null, status: 'loading' }); setAttempt((value) => value + 1) }, [])
  const current = request.uid === uid && uid ? request : { status: 'loading' }
  async function save(photoData) {
    if (!uid || saving.current === uid) return false
    saving.current = uid
    setAction({ uid, pending: true, error: '' })
    try {
      const data = await saveProfilePhoto(uid, photoData)
      if (!alive.current || activeUid.current !== uid) return false
      setRequest({ uid, status: 'success', ...data })
      setAction({ uid, pending: false, error: '' })
      return true
    } catch (error) {
      if (alive.current && activeUid.current === uid) setAction({ uid, pending: false, error: photoError(error) || 'Your picture could not be saved. Try again.' })
      return false
    } finally { if (saving.current === uid) saving.current = null }
  }
  return { ...current, ...(action.uid === uid ? action : { pending: false }), error: current.error || (action.uid === uid ? action.error : ''),
    photo: current.status === 'success' ? current.exists ? current.photoData : providerPhotoURL(user?.photoURL) : null,
    reload, save,
  }
}
