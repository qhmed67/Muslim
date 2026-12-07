/** Query keys shared by the admin catalog screens (react-query). */

export const CATEGORY_KEYS = {
  all: ['admin-categories'] as const,
}

export const PRODUCT_KEYS = {
  all: ['admin-products'] as const,
  in: (categoryId: string | null) => ['admin-products', categoryId ?? 'all'] as const,
}
