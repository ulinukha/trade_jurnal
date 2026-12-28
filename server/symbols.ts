export type ChronoSymbolId = 'xauusd' | 'ustech'

export type ChronoSymbol = {
  id: ChronoSymbolId
  label: string
  tvSymbol: string
  histPair: string
  pipSize: number
  targetPips: number
  spreadPips: number
  heatmapFile: string
  histDir: string
}

export const CHRONO_SYMBOLS: Record<ChronoSymbolId, ChronoSymbol> = {
  xauusd: {
    id: 'xauusd',
    label: 'XAUUSD',
    tvSymbol: 'OANDA:XAUUSD',
    histPair: 'xauusd',
    pipSize: 0.1,
    targetPips: 50,
    spreadPips: 3,
    heatmapFile: 'heatmap.json',
    histDir: 'histdata',
  },
  ustech: {
    id: 'ustech',
    label: 'USTECH',
    tvSymbol: 'FPMARKETS:US100',
    histPair: 'nsxusd',
    pipSize: 1,
    targetPips: 50,
    spreadPips: 3,
    heatmapFile: 'heatmap-ustech.json',
    histDir: 'histdata-nsxusd',
  },
}

export function parseChronoSymbol(value: string | null): ChronoSymbol {
  if (value === 'ustech' || value === 'us100' || value === 'usa100') {
    return CHRONO_SYMBOLS.ustech
  }
  return CHRONO_SYMBOLS.xauusd
}
