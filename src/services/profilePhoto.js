import { doc, getDoc, getFirestore, setDoc, serverTimestamp } from 'firebase/firestore/lite'
import { getApp } from 'firebase/app'
import { getAuth } from 'firebase/auth'

export const MAX_PHOTO_DATA_LENGTH = 90000
export function validatePhotoData(value) {
  if (value !== null && (typeof value !== 'string' || value.length > MAX_PHOTO_DATA_LENGTH || !/^data:image\/jpeg;base64,[A-Za-z0-9+/]+={0,2}$/.test(value))) throw new Error('Choose a valid profile picture and try again.')
  return value
}
function reference(uid) {
  if (typeof navigator !== 'undefined' && navigator.onLine === false) throw new Error('Reconnect to load or change your profile picture.')
  if (!uid || getAuth(getApp()).currentUser?.uid !== uid) throw new Error('Sign in again to change your profile picture.')
  return doc(getFirestore(getApp()), 'basketwiseUsers', uid, 'profile', 'main')
}
export async function getProfilePhoto(uid) {
  const record = await getDoc(reference(uid))
  return { exists: record.exists(), photoData: record.exists() ? validatePhotoData(record.data().photoData) : null }
}
export async function saveProfilePhoto(uid, photoData) {
  validatePhotoData(photoData)
  await setDoc(reference(uid), { ownerId: uid, schemaVersion: 1, photoData, updatedAt: serverTimestamp() })
  return { exists: true, photoData }
}
export function providerPhotoURL(value) {
  try { const url = new URL(value); return url.protocol === 'https:' ? url.href : null } catch { return null }
}
