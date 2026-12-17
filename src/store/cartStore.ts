import { create } from 'zustand'

export type CartItem = {
  key: string
  productId: string
  variantId: string | null
  name: string
  nameTranslations?: Record<string, string> | null
  variantName: string | null
  variantNameTranslations?: Record<string, string> | null
  unit: string
  sku: string | null
  price: number
  taxRate: number
  quantity: number
  stock: number | null
  imageUrl: string | null
}

type CartState = {
  items: CartItem[]
  discountPercent: number
  addItem: (item: Omit<CartItem, 'quantity'>, quantity?: number) => void
  setQuantity: (key: string, quantity: number) => void
  removeItem: (key: string) => void
  setDiscountPercent: (discount: number) => void
  clear: () => void
  subtotal: () => number
  taxTotal: () => number
  discountTotal: () => number
  grandTotal: () => number
}

const roundMoney = (value: number) => Math.round((value + Number.EPSILON) * 100) / 100

export const useCartStore = create<CartState>((set, get) => ({
  items: [],
  discountPercent: 0,
  addItem: (item, quantity = 1) => set((state) => {
    const existing = state.items.find((entry) => entry.key === item.key)
    if (existing) {
      const nextQuantity = existing.stock === null
        ? existing.quantity + quantity
        : Math.min(existing.quantity + quantity, existing.stock)
      return {
        items: state.items.map((entry) =>
          entry.key === item.key ? { ...entry, quantity: nextQuantity } : entry),
      }
    }
    const nextQuantity = item.stock === null ? quantity : Math.min(quantity, item.stock)
    if (nextQuantity <= 0) return state
    return { items: [...state.items, { ...item, quantity: nextQuantity }] }
  }),
  setQuantity: (key, quantity) => set((state) => ({
    items: state.items.map((item) => {
      if (item.key !== key) return item
      if (quantity <= 0) return item
      const nextQuantity = item.stock === null ? quantity : Math.min(quantity, item.stock)
      return { ...item, quantity: nextQuantity }
    }),
  })),
  removeItem: (key) => set((state) => ({
    items: state.items.filter((item) => item.key !== key),
  })),
  setDiscountPercent: (discount) => set({ discountPercent: Math.min(100, Math.max(0, discount)) }),
  clear: () => set({ items: [], discountPercent: 0 }),
  subtotal: () => roundMoney(get().items.reduce((sum, item) => sum + roundMoney(item.price * item.quantity), 0)),
  taxTotal: () => roundMoney(get().items.reduce((sum, item) => {
    const taxable = roundMoney(item.price * item.quantity)
    const discount = roundMoney(taxable * get().discountPercent / 100)
    return sum + roundMoney((taxable - discount) * item.taxRate / 100)
  }, 0)),
  discountTotal: () => roundMoney(get().items.reduce((sum, item) => {
    return sum + roundMoney(item.price * item.quantity * get().discountPercent / 100)
  }, 0)),
  grandTotal: () => roundMoney(get().subtotal() - get().discountTotal() + get().taxTotal()),
}))
