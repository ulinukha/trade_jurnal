export const CHALLENGE_START_CAPITAL = 2_000_000
export const CHALLENGE_TARGET_PCT = 0.1
export const CHALLENGE_START_DATE = '2026-12-29'
export const CHALLENGE_END_DATE = '2027-03-29'

export type ChallengeStartRow = {
  kind: 'start'
  day: 0
  date: string
  deposits: number
  earnings: 0
  totalEarnings: 0
  balance: number
}

export type ChallengeTradeRow = {
  kind: 'trade'
  day: number
  date: string
  startBalance: number
  earnings: number
  totalEarnings: number
  balance: number
}

export type ChallengeExcludedRow = {
  kind: 'excluded'
  date: string
  weekday: 'Saturday' | 'Sunday'
}

export type ChallengeRow =
  | ChallengeStartRow
  | ChallengeTradeRow
  | ChallengeExcludedRow

function round2(value: number) {
  return Math.round(value * 100) / 100
}

function parseIsoDate(iso: string) {
  const [year, month, day] = iso.split('-').map(Number)
  return new Date(year, month - 1, day)
}

function toIsoDate(date: Date) {
  const year = date.getFullYear()
  const month = String(date.getMonth() + 1).padStart(2, '0')
  const day = String(date.getDate()).padStart(2, '0')
  return `${year}-${month}-${day}`
}

function addDays(iso: string, days: number) {
  const date = parseIsoDate(iso)
  date.setDate(date.getDate() + days)
  return toIsoDate(date)
}

export function formatChallengeAmount(value: number) {
  return new Intl.NumberFormat('en-US', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  }).format(value)
}

export function buildChallengeSchedule(): ChallengeRow[] {
  const rows: ChallengeRow[] = [
    {
      kind: 'start',
      day: 0,
      date: CHALLENGE_START_DATE,
      deposits: CHALLENGE_START_CAPITAL,
      earnings: 0,
      totalEarnings: 0,
      balance: CHALLENGE_START_CAPITAL,
    },
  ]

  let date = addDays(CHALLENGE_START_DATE, 1)
  let day = 1
  let rawBalance = CHALLENGE_START_CAPITAL
  let prevBalance = CHALLENGE_START_CAPITAL

  while (date <= CHALLENGE_END_DATE) {
    const weekday = parseIsoDate(date).getDay()
    if (weekday === 0 || weekday === 6) {
      rows.push({
        kind: 'excluded',
        date,
        weekday: weekday === 6 ? 'Saturday' : 'Sunday',
      })
    } else {
      const startBalance = prevBalance
      const earnings = round2(rawBalance * CHALLENGE_TARGET_PCT)
      rawBalance *= 1 + CHALLENGE_TARGET_PCT
      const balance = round2(rawBalance)
      const totalEarnings = round2(balance - CHALLENGE_START_CAPITAL)
      rows.push({
        kind: 'trade',
        day,
        date,
        startBalance,
        earnings,
        totalEarnings,
        balance,
      })
      prevBalance = balance
      day += 1
    }
    date = addDays(date, 1)
  }

  return rows
}

export const CHALLENGE_SCHEDULE = buildChallengeSchedule()

export const CHALLENGE_TRADE_DAYS = CHALLENGE_SCHEDULE.filter(
  (row): row is ChallengeTradeRow => row.kind === 'trade',
)
