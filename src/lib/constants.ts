export const CURRENCIES = ['TZS', 'JPY', 'USD', 'PKR'] as const
export type Currency = (typeof CURRENCIES)[number]
/** Currencies used for purchases, expenses, freight and sales (PKR is investment capital). */
export const TRADE_CURRENCIES = ['TZS', 'JPY', 'USD'] as const

export const CURRENCY_INFO: Record<string, { symbol: string; decimals: number; name: string }> = {
  TZS: { symbol: 'TSh', decimals: 0, name: 'Tanzanian Shilling' },
  JPY: { symbol: '¥', decimals: 0, name: 'Japanese Yen' },
  USD: { symbol: '$', decimals: 2, name: 'US Dollar' },
  PKR: { symbol: 'Rs', decimals: 0, name: 'Pakistani Rupee' },
}

export const PAYMENT_TYPES = [
  { value: 'vehicle_purchase', label: 'Vehicle purchase', related: 'purchase', direction: 'out' },
  { value: 'container_freight', label: 'Container freight', related: 'container', direction: 'out' },
  { value: 'vehicle_expense', label: 'Vehicle expense', related: 'expense', direction: 'out' },
  { value: 'general_expense', label: 'General business expense', related: 'expense', direction: 'out' },
  { value: 'customer_sale', label: 'Customer sale', related: 'sale', direction: 'in' },
  { value: 'other', label: 'Other', related: null, direction: null },
] as const
export type PaymentType = (typeof PAYMENT_TYPES)[number]['value']
export const paymentTypeLabel = (v: string) =>
  PAYMENT_TYPES.find(t => t.value === v)?.label ?? v

export const SALE_STATUSES = [
  { value: 'reserved', label: 'Reserved' },
  { value: 'completed', label: 'Completed' },
  { value: 'cancelled', label: 'Cancelled' },
] as const

export const PAYMENT_STATUS_LABEL: Record<string, string> = {
  paid: 'Paid',
  partial: 'Partially paid',
  unpaid: 'Unpaid',
  none: '—',
}

export const DOCUMENT_CATEGORIES = [
  { value: 'photo', label: 'Photo' },
  { value: 'auction_sheet', label: 'Auction sheet' },
  { value: 'inspection', label: 'Inspection' },
  { value: 'bl', label: 'Bill of lading' },
  { value: 'invoice', label: 'Invoice' },
  { value: 'receipt', label: 'Receipt' },
  { value: 'customs', label: 'Customs' },
  { value: 'registration', label: 'Registration' },
  { value: 'other', label: 'Other' },
] as const

export const STATUS_COLORS = [
  'slate',
  'sky',
  'indigo',
  'violet',
  'emerald',
  'amber',
  'rose',
  'zinc',
  'stone',
  'teal',
  'orange',
] as const

/** System vehicle statuses the app relies on. */
export const STATUS = {
  purchased: 'Purchased',
  inTransit: 'In Transit',
  ready: 'Ready for Sale',
  reserved: 'Reserved',
  sold: 'Sold',
  archived: 'Archived',
} as const

export const MAX_UPLOAD_BYTES = 15 * 1024 * 1024
export const ALLOWED_UPLOAD_TYPES = [
  'image/jpeg',
  'image/png',
  'image/webp',
  'image/heic',
  'image/heif',
  'application/pdf',
  'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
  'application/msword',
  'application/vnd.ms-excel',
  'text/plain',
] as const
