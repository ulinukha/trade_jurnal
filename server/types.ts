export type Bar = {
  time: number
  open: number
  high: number
  low: number
  close: number
  volume: number
}

export type ChronoSide = 'UP' | 'DOWN' | 'NEUTRAL'

export type ChronoCell = {
  side: ChronoSide
  pct: number
  samples: number
}

export type ChronoPeriod = {
  id: string
  label: string
  from: string
  to: string
}

export type ChronoRow = {
  time: string
  cells: ChronoCell[]
}

export type ChronoHeatmap = {
  symbol: string
  source: string
  timezone: string
  spreadPips: number
  pipSize: number
  targetPips: number
  lastUpdated: string
  barCount: number
  firstBar: string
  lastBar: string
  periods: ChronoPeriod[]
  rows: ChronoRow[]
}

export type ChronoStatus = {
  status: 'idle' | 'loading' | 'ready' | 'error'
  message: string
  progress: number
  heatmap: ChronoHeatmap | null
  error?: string
}
