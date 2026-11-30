import { describe, it, expect } from 'vitest'
import { convertToTzs, formatMoney, formatPct, sumDecimal } from '@/lib/format'
import { purchaseSchema, investmentSchema, saleSchema } from '@/lib/validations'

describe('money formatting', () => {
  it('formats currencies with their own precision', () => {
    expect(formatMoney('8898400', 'TZS')).toBe('TZS 8,898,400')
    expect(formatMoney('508480', 'JPY')).toBe('¥508,480')
    expect(formatMoney('12.5', 'USD')).toBe('$12.50')
    expect(formatMoney('-1500', 'TZS')).toBe('−TZS 1,500')
    expect(formatMoney(null)).toBe('—')
  })
  it('margin is N/A without a denominator', () => {
    expect(formatPct(null)).toBe('N/A')
  })
})

describe('decimal-safe conversion', () => {
  it('avoids floating point drift', () => {
    expect(convertToTzs('0.1', 'USD', '0.2')!.toString()).toBe('0.02')
    expect(sumDecimal(['0.1', '0.2'])).toBe('0.3')
    expect(convertToTzs('508480', 'JPY', '17.5')!.toString()).toBe('8898400')
    expect(convertToTzs('100', 'TZS', null)!.toString()).toBe('100')
    expect(convertToTzs('100', 'USD', null)).toBeNull()
  })
})

describe('validation', () => {
  const vehicle = '3f1d2c3a-1111-4222-8333-444455556666'
  it('requires a rate for non-TZS purchases', () => {
    const r = purchaseSchema.safeParse({ code: '', vehicle_id: vehicle, purchase_source: '', purchase_date: '', supplier_id: '', seller_text: '', currency: 'JPY', amount: '508,480', rate: '', document_ref: '', notes: '' })
    expect(r.success).toBe(false)
    expect(r.error?.issues.some(i => i.path[0] === 'rate')).toBe(true)
  })
  it('keeps amounts as exact strings and strips separators', () => {
    const r = purchaseSchema.parse({ code: '', vehicle_id: vehicle, purchase_source: '', purchase_date: '', supplier_id: '', seller_text: '', currency: 'JPY', amount: '508,480.50', rate: '17.5', document_ref: '', notes: '' })
    expect(r.amount).toBe('508480.50')
    expect(r.purchase_date).toBeNull()
  })
  it('rejects bank charges above the amount sent', () => {
    const r = investmentSchema.safeParse({ code: '', txn_date: '2026-11-01', transfer_ref: '', amount_pkr: '100', bank_charges_pkr: '200', rate_jpy_per_pkr: '0.5', conversion_charges_jpy: '', supplier_id: '', exchange_company: '', notes: '' })
    expect(r.success).toBe(false)
  })
  it('a sale needs a buyer or a new buyer name', () => {
    const base = { code: '', vehicle_id: vehicle, buyer_id: '', new_buyer_name: '', new_buyer_phone: '', sale_date: '', currency: 'TZS', price: '1000', rate: '', discount_tzs: '', selling_expenses_tzs: '', status: 'completed', notes: '' }
    expect(saleSchema.safeParse(base).success).toBe(false)
    expect(saleSchema.safeParse({ ...base, new_buyer_name: 'A Buyer' }).success).toBe(true)
  })
})
