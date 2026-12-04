import { act, cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import { AuthContext } from '../src/context/AuthContext.js'
import useProfilePhoto from '../src/hooks/useProfilePhoto.js'
import { getProfilePhoto, saveProfilePhoto, providerPhotoURL, validatePhotoData } from '../src/services/profilePhoto.js'
import { prepareProfilePhoto } from '../src/services/prepareProfilePhoto.js'

vi.mock('../src/services/profilePhoto.js', async (original) => ({ ...(await original()), getProfilePhoto: vi.fn(), saveProfilePhoto: vi.fn() }))
afterEach(() => { cleanup(); vi.restoreAllMocks(); vi.resetAllMocks() })
const jpeg = 'data:image/jpeg;base64,/9j/2Q=='
function Consumer() { const profile = useProfilePhoto(); return <><p>{profile.status}:{profile.photo}</p>{profile.error && <p role="alert">{profile.error}</p>}<button onClick={() => profile.save(jpeg)}>Save</button><button onClick={() => profile.save(null)}>Remove</button><button onClick={profile.reload}>Reload</button></> }
function Tree({ uid = 'a', photoURL }) { return <AuthContext.Provider value={{ user: uid ? { uid, photoURL } : null }}><Consumer /></AuthContext.Provider> }
it('rejects executable, SVG and oversized photo payloads while accepting bounded JPEG or removal', () => {
  expect(validatePhotoData(jpeg)).toBe(jpeg)
  expect(validatePhotoData(null)).toBeNull()
  for (const value of ['javascript:alert(1)', 'data:image/svg+xml;base64,PHN2Zz4=', 'data:image/jpeg;base64,' + 'A'.repeat(90001)]) expect(() => validatePhotoData(value)).toThrow()
  expect(providerPhotoURL('javascript:alert(1)')).toBeNull()
  expect(providerPhotoURL('https://example.com/photo.jpg')).toBe('https://example.com/photo.jpg')
})
it('validates uploads before decoding, rejects corrupted images and closes oversized image buffers', async () => {
  await expect(prepareProfilePhoto(new File(['bad'], 'bad.svg', { type: 'image/svg+xml' }))).rejects.toThrow('JPG, PNG or WebP')
  await expect(prepareProfilePhoto({ type: 'image/jpeg', size: 6 * 1024 * 1024 })).rejects.toThrow('5 MB')
  vi.stubGlobal('createImageBitmap', vi.fn().mockRejectedValueOnce(new Error('decode')))
  await expect(prepareProfilePhoto(new File(['bad'], 'bad.jpg', { type: 'image/jpeg' }))).rejects.toThrow('could not be opened')
  const close = vi.fn()
  createImageBitmap.mockResolvedValue({ width: 6000, height: 6000, close })
  await expect(prepareProfilePhoto(new File(['image'], 'big.jpg', { type: 'image/jpeg' }))).rejects.toThrow('25 megapixels')
  expect(close).toHaveBeenCalledTimes(1)
  vi.unstubAllGlobals()
})
it('clears photos on account changes and ignores late responses from another account', async () => {
  let finishA
  getProfilePhoto.mockImplementationOnce(() => new Promise((resolve) => { finishA = resolve })).mockResolvedValueOnce({ exists: true, photoData: 'B-private-photo' })
  const view = render(<Tree />)
  view.rerender(<Tree uid="b" />)
  await screen.findByText('success:B-private-photo')
  await act(async () => finishA({ exists: true, photoData: 'A-private-photo' }))
  expect(screen.queryByText(/A-private-photo/)).toBeNull()
  view.rerender(<Tree uid={null} />)
  expect(screen.queryByText(/B-private-photo/)).toBeNull()
})
it('keeps the old photo on failed saves and persists explicit removal without restoring the provider image', async () => {
  getProfilePhoto.mockResolvedValue({ exists: true, photoData: jpeg })
  saveProfilePhoto.mockRejectedValueOnce(Object.assign(new Error('network'), { code: 'unavailable' })).mockResolvedValueOnce({ exists: true, photoData: null })
  render(<Tree photoURL="https://example.com/provider.jpg" />)
  await screen.findByText('success:' + jpeg)
  fireEvent.click(screen.getByText('Save'))
  await screen.findByRole('alert')
  expect(screen.getByText('success:' + jpeg)).toBeTruthy()
  fireEvent.click(screen.getByText('Remove'))
  await waitFor(() => expect(screen.getByText('success:')).toBeTruthy())
  expect(saveProfilePhoto).toHaveBeenLastCalledWith('a', null)
})
it('does not reveal an old save result after switching accounts', async () => {
  let finish
  getProfilePhoto.mockResolvedValue({ exists: false, photoData: null })
  saveProfilePhoto.mockImplementationOnce(() => new Promise((resolve) => { finish = resolve }))
  const view = render(<Tree />)
  await screen.findByText('success:')
  fireEvent.click(screen.getByText('Save'))
  view.rerender(<Tree uid="b" />)
  await screen.findByText('success:')
  await act(async () => finish({ exists: true, photoData: 'A-saved-photo' }))
  expect(screen.queryByText(/A-saved-photo/)).toBeNull()
})
