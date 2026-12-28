import type { Bar, ChronoCell, ChronoHeatmap, ChronoPeriod } from './types.ts'

export const SPREAD_PIPS = 3
export const PIP_SIZE = 0.1
export const TARGET_PIPS = 50
const WIB_OFFSET = 7 * 3600
const MAX_LOOKAHEAD_SEC = 3 * 24 * 3600

export type HeatmapConfig = {
  symbol: string
  source: string
  pipSize: number
  targetPips: number
  spreadPips: number
}

const PERIODS: { id: string; label: string; months: number }[] = [
  { id: '3m', label: '3 Bulan', months: 3 },
  { id: '6m', label: '6 Bulan', months: 6 },
  { id: '1y', label: '1 Tahun', months: 12 },
  { id: '2y', label: '2 Tahun', months: 24 },
  { id: '3y', label: '3 Tahun', months: 36 },
  { id: '5y', label: '5 Tahun', months: 60 },
]

function pad(n: number) {
  return String(n).padStart(2, '0')
}

function formatWibDate(unix: number) {
  const d = new Date((unix + WIB_OFFSET) * 1000)
  return `${d.getUTCFullYear()}.${pad(d.getUTCMonth() + 1)}.${pad(d.getUTCDate())}`
}

function formatWibDateTime(unix: number) {
  const d = new Date((unix + WIB_OFFSET) * 1000)
  return `${formatWibDate(unix)} ${pad(d.getUTCHours())}:${pad(d.getUTCMinutes())}`
}

function shiftMonths(unix: number, months: number) {
  const d = new Date((unix + WIB_OFFSET) * 1000)
  d.setUTCMonth(d.getUTCMonth() - months)
  return Math.floor(d.getTime() / 1000) - WIB_OFFSET
}

function minuteLabel(minute: number) {
  return `${pad(Math.floor(minute / 60))}:${pad(minute % 60)}`
}

function firstTouch(bars: Bar[], index: number, target: number): 1 | -1 | 0 {
  const entry = bars[index].open
  const up = entry + target
  const down = entry - target
  const start = bars[index].time
  for (let j = index; j < bars.length; j += 1) {
    if (bars[j].time - start > MAX_LOOKAHEAD_SEC) return 0
    const hitUp = bars[j].high >= up
    const hitDown = bars[j].low <= down
    if (hitUp && hitDown) return 0
    if (hitUp) return 1
    if (hitDown) return -1
  }
  return 0
}

function emptyCell(): ChronoCell {
  return { side: 'NEUTRAL', pct: 50, samples: 0 }
}

function toCell(up: number, down: number): ChronoCell {
  const samples = up + down
  if (samples === 0) return emptyCell()
  if (up === down) return { side: 'NEUTRAL', pct: 50, samples }
  if (up > down) {
    return { side: 'UP', pct: (up / samples) * 100, samples }
  }
  return { side: 'DOWN', pct: (down / samples) * 100, samples }
}

export function buildHeatmap(
  bars: Bar[],
  config: HeatmapConfig = {
    symbol: 'OANDA:XAUUSD',
    source: 'TradingView OANDA:XAUUSD',
    pipSize: PIP_SIZE,
    targetPips: TARGET_PIPS,
    spreadPips: SPREAD_PIPS,
  },
): ChronoHeatmap {
  const last = bars[bars.length - 1]
  const first = bars[0]
  const lastTime = last?.time ?? Math.floor(Date.now() / 1000)
  const target = config.pipSize * config.targetPips
  const periods: ChronoPeriod[] = PERIODS.map((period) => ({
    id: period.id,
    label: period.label,
    from: formatWibDate(shiftMonths(lastTime, period.months)),
    to: formatWibDate(lastTime),
  }))
  const starts = PERIODS.map((period) => shiftMonths(lastTime, period.months))

  const ups = Array.from({ length: 1440 }, () => PERIODS.map(() => 0))
  const downs = Array.from({ length: 1440 }, () => PERIODS.map(() => 0))

  for (let i = 0; i < bars.length; i += 1) {
    const outcome = firstTouch(bars, i, target)
    if (outcome === 0) continue
    const minute = Math.floor(((bars[i].time + WIB_OFFSET) % 86400) / 60)
    for (let p = 0; p < PERIODS.length; p += 1) {
      if (bars[i].time < starts[p]) continue
      if (outcome === 1) ups[minute][p] += 1
      else downs[minute][p] += 1
    }
  }

  return {
    symbol: config.symbol,
    source: config.source,
    timezone: 'WIB (UTC+7)',
    spreadPips: config.spreadPips,
    pipSize: config.pipSize,
    targetPips: config.targetPips,
    lastUpdated: formatWibDateTime(lastTime),
    barCount: bars.length,
    firstBar: first ? formatWibDateTime(first.time) : '',
    lastBar: last ? formatWibDateTime(last.time) : '',
    periods,
    rows: Array.from({ length: 1440 }, (_, minute) => ({
      time: minuteLabel(minute),
      cells: PERIODS.map((_, p) => toCell(ups[minute][p], downs[minute][p])),
    })),
  }
}

export function mergeBars(base: Bar[], overlay: Bar[]) {
  const map = new Map<number, Bar>()
  for (const bar of base) map.set(bar.time, bar)
  for (const bar of overlay) map.set(bar.time, bar)
  return [...map.values()].sort((a, b) => a.time - b.time)
}
