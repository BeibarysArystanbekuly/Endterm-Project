import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, expect, it, vi } from 'vitest'
import ChangePassword from '../src/components/ChangePassword.jsx'
import { changeOwnPassword, passwordChangeValidation, passwordRequirementError, PASSWORD_REQUIREMENTS } from '../src/services/passwords.js'

const api = vi.hoisted(() => ({ auth: { currentUser: null }, credential: vi.fn(), reauthenticate: vi.fn(), updatePassword: vi.fn() }))
vi.mock('firebase/app', () => ({ getApp: () => ({}) }))
vi.mock('firebase/auth', () => ({ getAuth: () => api.auth, EmailAuthProvider: { credential: api.credential }, reauthenticateWithCredential: api.reauthenticate, updatePassword: api.updatePassword }))
const member = { uid: 'a', email: 'a@example.com', providerData: [{ providerId: 'password' }] }
let showModal, close
beforeEach(() => {
  vi.resetAllMocks(); api.auth.currentUser = member
  api.credential.mockImplementation((email, password) => ({ email, password }))
  api.reauthenticate.mockResolvedValue(undefined); api.updatePassword.mockResolvedValue(undefined)
  showModal = vi.fn(function () { this.setAttribute('open', '') })
  close = vi.fn(function () { this.removeAttribute('open'); this.dispatchEvent(new Event('close')) })
  Object.defineProperty(HTMLDialogElement.prototype, 'showModal', { configurable: true, value: showModal })
  Object.defineProperty(HTMLDialogElement.prototype, 'close', { configurable: true, value: close })
})
afterEach(() => { cleanup(); delete HTMLDialogElement.prototype.showModal; delete HTMLDialogElement.prototype.close; vi.restoreAllMocks() })
function open(user = member) { render(<ChangePassword user={user} />); fireEvent.click(screen.getByRole('button', { name: 'Change password', exact: true })) }
function fill(current = 'Current123!', next = 'Different456!', confirmation = next) {
  fireEvent.change(screen.getByLabelText('Current password'), { target: { value: current } })
  fireEvent.change(screen.getByLabelText('New password', { exact: true }), { target: { value: next } })
  fireEvent.change(screen.getByLabelText('Confirm new password'), { target: { value: confirmation } })
}
it('validates current password, complexity, confirmation and a genuinely new password', () => {
  expect(passwordChangeValidation('', 'New12345!', 'New12345!')).toBe('Enter your current password.')
  expect(passwordChangeValidation('old', '', '')).toBe('Enter a new password.')
  for (const weak of ['short1!', 'NoDigits!', 'NoSpecial123', '12345678 ']) expect(passwordRequirementError(weak)).toBe(PASSWORD_REQUIREMENTS)
  expect(passwordChangeValidation('Current123!', 'New12345!', 'mismatch')).toBe('New passwords do not match.')
  expect(passwordChangeValidation('Current123!', 'Current123!', 'Current123!')).toMatch(/different/)
})
it('reauthenticates the captured current user before updating that user password', async () => {
  await changeOwnPassword('Current123!', 'Different456!', 'Different456!')
  expect(api.credential).toHaveBeenCalledWith(member.email, 'Current123!')
  expect(api.reauthenticate).toHaveBeenCalledWith(member, { email: member.email, password: 'Current123!' })
  expect(api.updatePassword).toHaveBeenCalledWith(member, 'Different456!')
  expect(api.reauthenticate.mock.invocationCallOrder[0]).toBeLessThan(api.updatePassword.mock.invocationCallOrder[0])
})
it('never updates a password when reauthentication fails or the account changes', async () => {
  api.reauthenticate.mockRejectedValueOnce({ code: 'auth/invalid-credential' })
  await expect(changeOwnPassword('Wrong123!', 'Different456!', 'Different456!')).rejects.toMatchObject({ code: 'auth/invalid-credential' })
  expect(api.updatePassword).not.toHaveBeenCalled()
  api.reauthenticate.mockImplementationOnce(async () => { api.auth.currentUser = { ...member, uid: 'b' } })
  await expect(changeOwnPassword('Current123!', 'Different456!', 'Different456!')).rejects.toMatchObject({ code: 'auth/user-mismatch' })
  expect(api.updatePassword).not.toHaveBeenCalled()
})
it('does not convert a Google-only account to a password account', async () => {
  api.auth.currentUser = { ...member, providerData: [{ providerId: 'google.com' }] }
  await expect(changeOwnPassword('Current123!', 'Different456!', 'Different456!')).rejects.toMatchObject({ code: 'auth/unsupported-provider' })
  expect(api.reauthenticate).not.toHaveBeenCalled(); expect(api.updatePassword).not.toHaveBeenCalled()
  open(api.auth.currentUser)
  expect(screen.getByRole('link', { name: 'Open Google security settings' }).getAttribute('href')).toBe('https://myaccount.google.com/security')
  expect(screen.queryByLabelText('Current password')).toBeNull()
})
it('prevents invalid form submissions, allows correction and clears secrets after success', async () => {
  open(); fill('Current123!', 'Different456!', 'mismatch')
  fireEvent.click(screen.getByRole('button', { name: 'Save new password' }))
  expect(screen.getByRole('alert').textContent).toBe('New passwords do not match.')
  expect(api.reauthenticate).not.toHaveBeenCalled()
  fill(); fireEvent.click(screen.getByRole('button', { name: 'Save new password' }))
  await screen.findByText(/Password changed/)
  expect(close).toHaveBeenCalled()
  fireEvent.click(screen.getByRole('button', { name: 'Change password', exact: true }))
  expect(screen.getByLabelText('Current password').value).toBe('')
  expect(screen.getByLabelText('New password', { exact: true }).value).toBe('')
  expect(screen.getByLabelText('Confirm new password').value).toBe('')
})
it('shows wrong-current-password feedback and recovers without duplicate submissions', async () => {
  api.reauthenticate.mockRejectedValueOnce({ code: 'auth/invalid-credential' })
  open(); fill()
  fireEvent.click(screen.getByRole('button', { name: 'Save new password' }))
  await screen.findByText('Your current password is incorrect.')
  expect(api.updatePassword).not.toHaveBeenCalled()
  let finish
  api.reauthenticate.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
  fireEvent.click(screen.getByRole('button', { name: 'Save new password' }))
  expect(screen.getByLabelText('Current password').matches(':disabled')).toBe(true)
  expect(screen.getByRole('button', { name: 'Changing password…' }).matches(':disabled')).toBe(true)
  await act(async () => finish())
  await waitFor(() => expect(api.updatePassword).toHaveBeenCalledTimes(1))
})
it('cancellation clears credentials before reopening the dialog', () => {
  open(); fill()
  fireEvent.click(screen.getByRole('button', { name: 'Cancel', exact: true }))
  fireEvent.click(screen.getByRole('button', { name: 'Change password', exact: true }))
  expect(screen.getByLabelText('Current password').value).toBe('')
  expect(screen.getByLabelText('New password', { exact: true }).value).toBe('')
})
