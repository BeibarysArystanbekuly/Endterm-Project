import { getApp } from 'firebase/app'
import { EmailAuthProvider, getAuth, reauthenticateWithCredential, updatePassword } from 'firebase/auth'

export const PASSWORD_REQUIREMENTS = 'Use at least 8 characters, one number, and one special character.'
export function passwordRequirementError(value) {
  return value.length < 8 || !/[0-9]/.test(value) || !/[^A-Za-z0-9\s]/.test(value) ? PASSWORD_REQUIREMENTS : ''
}
export function hasPasswordProvider(user) { return Boolean(user?.providerData?.some((provider) => provider.providerId === 'password')) }
export function passwordChangeValidation(current, next, confirmation) {
  if (!current) return 'Enter your current password.'
  if (!next) return 'Enter a new password.'
  if (passwordRequirementError(next)) return PASSWORD_REQUIREMENTS
  if (next !== confirmation) return 'New passwords do not match.'
  if (current === next) return 'Choose a new password different from your current password.'
  return ''
}
export async function changeOwnPassword(current, next, confirmation) {
  const validation = passwordChangeValidation(current, next, confirmation)
  if (validation) throw new Error(validation)
  const auth = getAuth(getApp())
  const user = auth.currentUser
  if (!user?.email || !hasPasswordProvider(user)) throw Object.assign(new Error('This account does not use an email password.'), { code: 'auth/unsupported-provider' })
  const credential = EmailAuthProvider.credential(user.email, current)
  await reauthenticateWithCredential(user, credential)
  if (auth.currentUser?.uid !== user.uid) throw Object.assign(new Error('The signed-in account changed.'), { code: 'auth/user-mismatch' })
  await updatePassword(user, next)
}
export function passwordChangeError(error) {
  if (['auth/invalid-credential', 'auth/wrong-password'].includes(error.code)) return 'Your current password is incorrect.'
  if (error.code === 'auth/user-mismatch') return 'Your account changed. Sign in again before changing the password.'
  if (['auth/requires-recent-login', 'auth/user-token-expired', 'auth/invalid-user-token'].includes(error.code)) return 'Sign in again, then retry changing your password.'
  if (error.code === 'auth/network-request-failed') return 'Check your connection and try again. If the update already completed, sign in with your new password.'
  if (error.code === 'auth/too-many-requests') return 'Too many attempts. Wait a moment before trying again.'
  if (['auth/weak-password', 'auth/password-does-not-meet-requirements'].includes(error.code)) return PASSWORD_REQUIREMENTS
  if (error.code === 'auth/unsupported-provider') return 'Your password is managed by your sign-in provider.'
  return 'Your password could not be changed. Please try again.'
}
