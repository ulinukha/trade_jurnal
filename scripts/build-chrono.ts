import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { buildHeatmap, mergeBars } from '../server/heatmap.ts'
import { histPeriods, loadHistPeriod } from '../server/histdata.ts'
import { CHRONO_SYMBOLS, type ChronoSymbol } from '../server/symbols.ts'
import { fetchTradingViewM1 } from '../server/tradingview.ts'
import type { Bar, ChronoStatus } from '../server/types.ts'

const ROOT = process.cwd()
const CACHE_ROOT = path.join(ROOT, '.cache/chrono')
const PUBLIC_DIR = path.join(ROOT, 'public/chrono')

async function readExisting(symbol: ChronoSymbol) {
  const candidates = [
    path.join(CACHE_ROOT, symbol.heatmapFile),
    path.join(PUBLIC_DIR, `${symbol.id}.json`),
  ]
  for (const file of candidates) {
    try {
      const raw = JSON.parse(await readFile(file, 'utf8')) as
        | ChronoStatus
        | ChronoStatus['heatmap']
      if (raw && 'heatmap' in raw && raw.heatmap) return raw.heatmap
      if (raw && 'rows' in raw) return raw
    } catch {
      // try next
    }
  }
  return null
}

async function loadHistory(symbol: ChronoSymbol) {
  const periods = histPeriods()
  const cacheDir = path.join(CACHE_ROOT, symbol.histDir)
  await mkdir(cacheDir, { recursive: true })
  const bars: Bar[] = []
  for (const period of periods) {
    const chunk = await loadHistPeriod(cacheDir, period, symbol.histPair)
    for (const bar of chunk) bars.push(bar)
  }
  return bars.sort((a, b) => a.time - b.time)
}

async function buildSymbol(symbol: ChronoSymbol) {
  try {
    const tvBars = await fetchTradingViewM1(symbol.tvSymbol)
    const history = await loadHistory(symbol)
    const bars = mergeBars(history, tvBars)
    if (bars.length === 0) throw new Error(`Tidak ada data ${symbol.label}`)
    return buildHeatmap(bars, {
      symbol: symbol.tvSymbol,
      source: `TradingView ${symbol.tvSymbol}`,
      pipSize: symbol.pipSize,
      targetPips: symbol.targetPips,
      spreadPips: symbol.spreadPips,
    })
  } catch (err) {
    console.warn(`Chrono ${symbol.label} refresh failed:`, err)
    const existing = await readExisting(symbol)
    if (!existing) throw err
    console.warn(`Using cached Chrono ${symbol.label} heatmap`)
    return existing
  }
}

async function main() {
  await mkdir(PUBLIC_DIR, { recursive: true })
  for (const symbol of Object.values(CHRONO_SYMBOLS)) {
    const heatmap = await buildSymbol(symbol)
    const payload: ChronoStatus = {
      status: 'ready',
      message: 'Siap',
      progress: 100,
      heatmap,
    }
    const json = JSON.stringify(payload)
    await writeFile(path.join(PUBLIC_DIR, `${symbol.id}.json`), json)
    await mkdir(CACHE_ROOT, { recursive: true })
    await writeFile(path.join(CACHE_ROOT, symbol.heatmapFile), JSON.stringify(heatmap))
    console.log(`Wrote public/chrono/${symbol.id}.json`)
  }
}

await main()
