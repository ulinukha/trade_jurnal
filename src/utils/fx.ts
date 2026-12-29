import type { AppCurrency } from '../types/journal'

const FX_CACHE_KEY = 'fikz-usd-rates'

export type UsdRates = Partial<Record<AppCurrency, number>> & {
  USD: number
  CENT: number
}

const FALLBACK_RATES: UsdRates = {
  USD: 1,
  CENT: 0.01,
  IDR: 18448,
  CNY: 7.2,
  EUR: 0.92,
  HKD: 7.8,
  SGD: 1.34,
  AUD: 1.52,
}

export function readCachedUsdRates(): UsdRates {
  try {
    const raw = localStorage.getItem(FX_CACHE_KEY)
    if (!raw) return { ...FALLBACK_RATES }
    const parsed = JSON.parse(raw) as UsdRates
    return { ...FALLBACK_RATES, ...parsed, USD: 1, CENT: 0.01 }
  } catch {
    return { ...FALLBACK_RATES }
  }
}

export function cacheUsdRates(rates: UsdRates) {
  localStorage.setItem(FX_CACHE_KEY, JSON.stringify(rates))
}

export async function fetchUsdRates(): Promise<UsdRates> {
  const urls = [
    'https://api.frankfurter.dev/v1/latest?base=USD',
    'https://open.er-api.com/v6/latest/USD',
  ]

  for (const url of urls) {
    try {
      const res = await fetch(url)
      if (!res.ok) continue
      const data = (await res.json()) as {
        rates?: Record<string, number>
      }
      if (!data.rates) continue
      const next: UsdRates = {
        ...FALLBACK_RATES,
        USD: 1,
        CENT: 0.01,
      }
      for (const code of ['IDR', 'CNY', 'EUR', 'HKD', 'SGD', 'AUD'] as const) {
        const value = Number(data.rates[code])
        if (Number.isFinite(value) && value > 0) next[code] = value
      }
      cacheUsdRates(next)
      return next
    } catch {
      // try next source
    }
  }

  return readCachedUsdRates()
}

export function convertToUsd(
  amount: number,
  currency: AppCurrency,
  rates: UsdRates,
) {
  if (currency === 'USD') return amount
  if (currency === 'CENT') return amount / 100
  const perUsd = rates[currency] ?? FALLBACK_RATES[currency] ?? 1
  return perUsd > 0 ? amount / perUsd : amount
}

/** Lot = (target USD / 10) * 0.01, max 2 decimal places. */
export function calcChallengeLot(targetUsd: number) {
  const lot = (targetUsd / 10) * 0.01
  return Math.round(lot * 100) / 100
}

export function formatLot(lot: number) {
  return lot.toFixed(2)
}

export function formatUsd(amount: number) {
  return new Intl.NumberFormat('en-US', {
    style: 'currency',
    currency: 'USD',
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(amount)
}
