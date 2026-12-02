import { act, cleanup, renderHook, waitFor } from '@testing-library/react'
import { afterEach, expect, it, vi } from 'vitest'
import useDebounce from '../src/hooks/useDebounce.js'
import { useProducts } from '../src/hooks/useProducts.js'
import { getProducts } from '../src/services/products.js'

vi.mock('../src/services/products.js', () => ({ getProducts: vi.fn(), getProduct: vi.fn(), invalidateProducts: vi.fn() }))
afterEach(() => { cleanup(); vi.useRealTimers(); vi.clearAllMocks() })

it('debounces typing and cancels obsolete scheduled searches', () => {
  vi.useFakeTimers()
  const { result, rerender } = renderHook(({ value }) => useDebounce(value, 350), { initialProps: { value: '' } })
  rerender({ value: 'm' })
  act(() => vi.advanceTimersByTime(200))
  rerender({ value: 'milk' })
  act(() => vi.advanceTimersByTime(349))
  expect(result.current).toBe('')
  act(() => vi.advanceTimersByTime(1))
  expect(result.current).toBe('milk')
})

it('ignores out-of-order list responses and does not request while typing', async () => {
  let resolveOld
  let resolveNew
  getProducts.mockImplementationOnce(() => new Promise((resolve) => { resolveOld = resolve }))
    .mockImplementationOnce(() => new Promise((resolve) => { resolveNew = resolve }))
  const { result, rerender } = renderHook(({ query, enabled }) => useProducts(query, enabled), { initialProps: { query: 'search=old', enabled: true } })
  rerender({ query: 'search=old', enabled: false })
  expect(getProducts).toHaveBeenCalledTimes(1)
  rerender({ query: 'search=new', enabled: true })
  await act(async () => resolveNew({ data: ['new'] }))
  await waitFor(() => expect(result.current.data.data).toEqual(['new']))
  await act(async () => resolveOld({ data: ['old'] }))
  expect(result.current.data.data).toEqual(['new'])
})
