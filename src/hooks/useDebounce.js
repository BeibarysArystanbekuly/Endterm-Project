import { useEffect, useState } from 'react'

export default function useDebounce(value, delay = 350) {
  const [settled, setSettled] = useState(value)
  useEffect(() => {
    const timeout = setTimeout(() => setSettled(value), delay)
    return () => clearTimeout(timeout)
  }, [value, delay])
  return settled
}
