/**
 * How an order is paid for.
 *
 * `deposit` is the transfer flow: the customer pays a part (InstaPay, a wallet,
 * or a bank transfer) and sends the receipt, and the order waits for review.
 * The amount and accounts come from `app_config`, never from this file.
 */
export const PAYMENT_MODE: 'cod' | 'deposit' = 'deposit'

/** Shown wherever the customer has to understand what happens after paying. */
export const PAYMENT_MODES: Record<'cod' | 'deposit', { label: string; short: string }> = {
  cod: { label: 'دفع نقدي عند الاستلام', short: 'المبلغ عند الاستلام' },
  deposit: { label: 'تحويل عربون لتأكيد الطلب', short: 'العربون المطلوب' },
}