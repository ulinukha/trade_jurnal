import type { AppCurrency } from '../types/journal'
import { APP_CURRENCIES } from '../types/journal'

export interface CurrencyMeta {
  code: AppCurrency
  label: string
  decimals: number
  placeholder: string
}

export const CURRENCY_META: Record<AppCurrency, CurrencyMeta> = {
  USD: {
    code: 'USD',
    label: 'USD',
    decimals: 2,
    placeholder: '1,000.00',
  },
  CENT: {
    code: 'CENT',
    label: 'CENT',
    decimals: 2,
    placeholder: '1,000.00',
  },
  IDR: {
    code: 'IDR',
    label: 'IDR',
    decimals: 0,
    placeholder: '10,000,000',
  },
  CNY: {
    code: 'CNY',
    label: 'CNY',
    decimals: 2,
    placeholder: '1,000.00',
  },
  EUR: {
    code: 'EUR',
    label: 'EUR',
    decimals: 2,
    placeholder: '1,000.00',
  },
  HKD: {
    code: 'HKD',
    label: 'HKD',
    decimals: 2,
    placeholder: '1,000.00',
  },
  SGD: {
    code: 'SGD',
    label: 'SGD',
    decimals: 2,
    placeholder: '1,000.00',
  },
  AUD: {
    code: 'AUD',
    label: 'AUD',
    decimals: 2,
    placeholder: '1,000.00',
  },
}

export const CURRENCY_OPTIONS: { code: AppCurrency; name: string }[] = [
  { code: 'USD', name: 'USD · US Dollar' },
  { code: 'CENT', name: 'CENT · Cent' },
  { code: 'IDR', name: 'IDR · Rupiah' },
  { code: 'CNY', name: 'CNY · Yuan' },
  { code: 'EUR', name: 'EUR · Euro' },
  { code: 'HKD', name: 'HKD · Hong Kong Dollar' },
  { code: 'SGD', name: 'SGD · Singapore Dollar' },
  { code: 'AUD', name: 'AUD · Australian Dollar' },
]

const ISO_FORMAT: Partial<
  Record<AppCurrency, { locale: string; currency: string; decimals: number }>
> = {
  USD: { locale: 'en-US', currency: 'USD', decimals: 2 },
  IDR: { locale: 'id-ID', currency: 'IDR', decimals: 0 },
  CNY: { locale: 'zh-CN', currency: 'CNY', decimals: 2 },
  EUR: { locale: 'de-DE', currency: 'EUR', decimals: 2 },
  HKD: { locale: 'en-HK', currency: 'HKD', decimals: 2 },
  SGD: { locale: 'en-SG', currency: 'SGD', decimals: 2 },
  AUD: { locale: 'en-AU', currency: 'AUD', decimals: 2 },
}

export function parseAppCurrency(value: unknown): AppCurrency {
  return APP_CURRENCIES.includes(value as AppCurrency)
    ? (value as AppCurrency)
    : 'USD'
}

function formatAmount(value: number, currency: AppCurrency): string {
  if (currency === 'CENT') {
    const abs = new Intl.NumberFormat('en-US', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    }).format(Math.abs(value))
    return `${value < 0 ? '-' : ''}${abs}¢`
  }

  const iso = ISO_FORMAT[currency] ?? ISO_FORMAT.USD!
  const amount = iso.decimals === 0 ? Math.trunc(value) : value
  return new Intl.NumberFormat(iso.locale, {
    style: 'currency',
    currency: iso.currency,
    minimumFractionDigits: iso.decimals,
    maximumFractionDigits: iso.decimals,
  }).format(amount)
}

export function formatCurrency(
  value: number,
  currency: AppCurrency = 'USD',
): string {
  return formatAmount(value, currency)
}

export function formatPnL(
  value: number,
  currency: AppCurrency = 'USD',
): string {
  const abs = formatAmount(Math.abs(value), currency)
  if (value < 0) return `-${abs}`
  if (value > 0) return `+${abs}`
  return abs
}

const COMPACT_PREFIX: Partial<Record<AppCurrency, string>> = {
  USD: '$',
  CNY: '¥',
  EUR: '€',
  HKD: 'HK$',
  SGD: 'S$',
  AUD: 'A$',
}

function floorTo(value: number, digits: number) {
  const factor = 10 ** digits
  return Math.floor(value * factor + 1e-8) / factor
}

function formatCompactAbs(abs: number, currency: AppCurrency): string {
  const idr = currency === 'IDR'
  const locale = idr ? 'id-ID' : 'en-US'
  const fmt = (n: number, digits: number) =>
    new Intl.NumberFormat(locale, {
      maximumFractionDigits: digits,
      minimumFractionDigits: 0,
    }).format(floorTo(n, digits))

  if (idr) {
    if (abs >= 1_000_000_000) return `${fmt(abs / 1_000_000_000, 1)}M`
    if (abs >= 1_000_000) return `${fmt(abs / 1_000_000, 1)}jt`
    if (abs >= 1_000) return `${fmt(abs / 1_000, abs >= 10_000 ? 0 : 1)}rb`
    return fmt(Math.trunc(abs), 0)
  }

  if (abs >= 1_000_000_000) return `${fmt(abs / 1_000_000_000, 1)}B`
  if (abs >= 1_000_000) return `${fmt(abs / 1_000_000, 1)}M`
  if (abs >= 1_000) return `${fmt(abs / 1_000, 1)}K`
  return fmt(abs, CURRENCY_META[currency].decimals)
}

function formatCompactBody(abs: number, currency: AppCurrency): string {
  const compact = formatCompactAbs(abs, currency)
  if (currency === 'IDR') return `Rp ${compact}`
  if (currency === 'CENT') return `${compact}¢`
  return `${COMPACT_PREFIX[currency] ?? ''}${compact}`
}

export function formatCompactCurrency(
  value: number,
  currency: AppCurrency = 'USD',
): string {
  const abs = Math.abs(value)
  if (abs < 1_000) return formatCurrency(value, currency)
  const compact = formatCompactBody(abs, currency)
  return value < 0 ? `-${compact}` : compact
}

export function formatCompactPnL(
  value: number,
  currency: AppCurrency = 'USD',
): string {
  const abs = Math.abs(value)
  if (abs < 1_000) return formatPnL(value, currency)

  const compact = formatCompactAbs(abs, currency)
  const sign = value > 0 ? '+' : value < 0 ? '-' : ''

  if (currency === 'IDR') return `${sign}${compact}`
  if (currency === 'CENT') return `${sign}${compact}¢`
  return `${sign}${COMPACT_PREFIX[currency] ?? ''}${compact}`
}

export function formatCompactSignedCurrency(
  value: number,
  currency: AppCurrency = 'USD',
): string {
  const abs = Math.abs(value)
  if (abs < 1_000) return formatPnL(value, currency)
  const compact = formatCompactBody(abs, currency)
  if (value > 0) return `+${compact}`
  if (value < 0) return `-${compact}`
  return compact
}
