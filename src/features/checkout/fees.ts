export function deliveryFeeFor(
  governorate: string,
  feesEgp: Record<string, number | null>,
): number | null {
  const fee = feesEgp[governorate]
  return typeof fee === 'number' ? Math.round(fee * 100) : null
}
