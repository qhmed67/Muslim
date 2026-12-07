import { useCallback, useEffect, useMemo, useState } from 'react'
import type { ReactNode } from 'react'
import { BasketContext, type BasketContextValue } from './context'
import { readBasket, writeBasket } from './storage'
import { basketKey, itemSubtotal, type BasketItem } from './types'

export function BasketProvider({ children }: { children: ReactNode }) {
  const [items, setItems] = useState<BasketItem[]>(() => readBasket())

  // Persist only on a real change. Writing on mount would let a tab that opened
  // with an empty basket (another host, a private window, a restored session)
  // overwrite the basket saved by the tab the customer actually shopped in.
  const [hydrated, setHydrated] = useState(false)
  useEffect(() => {
    if (!hydrated) {
      setHydrated(true)
      return
    }
    writeBasket(items)
  }, [items, hydrated])

  const add = useCallback((item: BasketItem) => {
    setItems((prev) => {
      const key = basketKey(item)
      const existing = prev.find((entry) => basketKey(entry) === key)
      const cap = Math.min(10, item.stock)
      if (existing) {
        return prev.map((entry) =>
          basketKey(entry) === key
            ? { ...entry, stock: item.stock, qty: Math.min(cap, entry.qty + item.qty) }
            : entry,
        )
      }
      return cap > 0 ? [...prev, { ...item, qty: Math.min(cap, Math.max(1, item.qty)) }] : prev
    })
  }, [])

  const setQty = useCallback((key: string, qty: number) => {
    setItems((prev) =>
      prev.map((entry) =>
        basketKey(entry) === key
          ? { ...entry, qty: Math.min(10, entry.stock, Math.max(1, Math.round(qty))) }
          : entry,
      ),
    )
  }, [])

  const remove = useCallback((key: string) => {
    setItems((prev) => prev.filter((entry) => basketKey(entry) !== key))
  }, [])

  const clear = useCallback(() => setItems([]), [])

  const value = useMemo<BasketContextValue>(() => {
    const count = items.reduce((total, item) => total + item.qty, 0)
    const subtotalPiasters = items.reduce((total, item) => total + itemSubtotal(item), 0)
    return { items, count, subtotalPiasters, add, setQty, remove, clear }
  }, [items, add, setQty, remove, clear])

  return <BasketContext.Provider value={value}>{children}</BasketContext.Provider>
}
