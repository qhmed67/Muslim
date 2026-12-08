export type OrderStatus =
  | 'submitted' | 'quoted' | 'awaiting_payment' | 'proof_uploaded' | 'paid'
  | 'in_production' | 'ready' | 'delivered' | 'cancelled' | 'expired'

export type TicketItem = {
  name: string
  color: string | null
  qty: number
  unitPricePiasters: number
  /** Unit shipping weight in grams, when known. */
  weightGrams?: number | null
}

export type CreateOrderResponse = {
  code: string
  token: string
  status: OrderStatus
  subtotalPiasters: number
  depositPiasters: number
  expiresAt: string | null
  items: TicketItem[]
}

export type RetailOrderItem = {
  name: string
  size: string
  color: string
  qty: number
  unitPricePiasters: number
  lineTotalPiasters: number
  weightGrams?: number | null
}

export type RetailOrderResponse = {
  created: boolean
  code: string
  status: OrderStatus
  subtotalPiasters: number
  deliveryFeePiasters: number
  deliveryFeeConfigured: boolean
  totalPiasters: number
  /** `cod` pays on delivery; `deposit` transfers a part now to reserve stock. */
  paymentMode?: 'cod' | 'deposit'
  depositPiasters?: number
  expiresAt?: string | null
  items: RetailOrderItem[]
}
