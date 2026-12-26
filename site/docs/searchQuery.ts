import { useCallback, useState } from 'react'

// The Vocs search dialog owns the live input. Only mirror it to the URL.
export function useQueryState(key: string, { defaultValue }: { defaultValue: string }) {
  const [initial] = useState(() =>
    typeof window === 'undefined' ? defaultValue : new URLSearchParams(window.location.search).get(key) ?? defaultValue,
  )
  const update = useCallback((value: string) => {
    const url = new URL(window.location.href)
    if (value) url.searchParams.set(key, value)
    else url.searchParams.delete(key)
    if (url.href !== window.location.href) window.history.replaceState(window.history.state, '', url)
  }, [key])
  return [initial, update] as const
}
