/** YYYY-MM-DD in local timezone */
export function todayStr(date = new Date()): string {
  const y = date.getFullYear()
  const m = String(date.getMonth() + 1).padStart(2, '0')
  const d = String(date.getDate()).padStart(2, '0')
  return `${y}-${m}-${d}`
}

export function isFutureDate(date: string, today = todayStr()): boolean {
  return date > today
}

/** Display dates as YYYY/MM/DD. Storage stays YYYY-MM-DD. */
export function formatDisplayDate(date: string): string {
  return date.replaceAll('-', '/')
}

export function parseDisplayDate(input: string): string | null {
  const iso = input.trim().replaceAll('/', '-')
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return null
  const year = Number(iso.slice(0, 4))
  const month = Number(iso.slice(5, 7))
  const day = Number(iso.slice(8, 10))
  const parsed = new Date(year, month - 1, day)
  if (
    parsed.getFullYear() !== year ||
    parsed.getMonth() !== month - 1 ||
    parsed.getDate() !== day
  ) {
    return null
  }
  return iso
}

export function maskDisplayDate(input: string): string {
  const digits = input.replace(/\D/g, '').slice(0, 8)
  if (digits.length <= 4) return digits
  if (digits.length <= 6) return `${digits.slice(0, 4)}/${digits.slice(4)}`
  return `${digits.slice(0, 4)}/${digits.slice(4, 6)}/${digits.slice(6)}`
}
