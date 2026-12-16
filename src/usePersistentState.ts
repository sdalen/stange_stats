import { useEffect, useState } from 'react'

/** useState som lagres i localStorage. `validate` kan forkaste/rette gamle eller ødelagte verdier. */
export function usePersistentState<T>(key: string, initial: T, validate?: (v: unknown) => T | undefined) {
  const [value, setValue] = useState<T>(() => {
    try {
      const raw = localStorage.getItem(key)
      if (raw !== null) {
        const parsed = JSON.parse(raw) as unknown
        const ok = validate ? validate(parsed) : (parsed as T)
        if (ok !== undefined) return ok
      }
    } catch {
      // ødelagt lagring – bruk startverdien
    }
    return initial
  })
  useEffect(() => {
    try {
      localStorage.setItem(key, JSON.stringify(value))
    } catch {
      // full eller blokkert lagring – appen virker likevel
    }
  }, [key, value])
  return [value, setValue] as const
}
