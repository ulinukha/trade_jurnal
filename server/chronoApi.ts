import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import type { IncomingMessage, ServerResponse } from 'node:http'
import type { Plugin } from 'vite'
import { buildHeatmap, mergeBars } from './heatmap.ts'
import { histPeriods, loadHistPeriod } from './histdata.ts'
import { parseChronoSymbol, type ChronoSymbol } from './symbols.ts'
import { fetchTradingViewM1 } from './tradingview.ts'
import type { Bar, ChronoStatus } from './types.ts'

const CACHE_ROOT = path.resolve(process.cwd(), '.cache/chrono')

type SymbolState = ChronoStatus & { running: Promise<void> | null }

const states = new Map<string, SymbolState>()

function emptyState(): SymbolState {
  return {
    status: 'idle',
    message: '',
    progress: 0,
    heatmap: null,
    running: null,
  }
}

function getState(symbol: ChronoSymbol) {
  const current = states.get(symbol.id) ?? emptyState()
  states.set(symbol.id, current)
  return current
}

function sendJson(res: ServerResponse, status: number, body: unknown) {
  res.statusCode = status
  res.setHeader('Content-Type', 'application/json; charset=utf-8')
  res.setHeader('Cache-Control', 'no-store')
  res.end(JSON.stringify(body))
}

function publicState(state: SymbolState): ChronoStatus {
  return {
    status: state.status,
    message: state.message,
    progress: state.progress,
    heatmap: state.heatmap,
    error: state.error,
  }
}

async function readCachedHeatmap(symbol: ChronoSymbol) {
  try {
    return JSON.parse(
      await readFile(path.join(CACHE_ROOT, symbol.heatmapFile), 'utf8'),
    ) as ChronoStatus['heatmap']
  } catch {
    return null
  }
}

async function loadHistory(
  symbol: ChronoSymbol,
  onProgress: (done: number, total: number) => void,
): Promise<Bar[]> {
  const periods = histPeriods()
  const cacheDir = path.join(CACHE_ROOT, symbol.histDir)
  await mkdir(cacheDir, { recursive: true })
  const bars: Bar[] = []
  for (let i = 0; i < periods.length; i += 1) {
    const chunk = await loadHistPeriod(cacheDir, periods[i], symbol.histPair)
    for (const bar of chunk) bars.push(bar)
    onProgress(i + 1, periods.length)
  }
  return bars.sort((a, b) => a.time - b.time)
}

async function runJob(symbol: ChronoSymbol) {
  const state = getState(symbol)
  state.status = 'loading'
  state.message = `Mengambil ${symbol.tvSymbol} dari TradingView…`
  state.progress = 4
  state.error = undefined

  const tvBars = await fetchTradingViewM1(symbol.tvSymbol)
  state.message = `TradingView ${tvBars.length} bar M1. Mengunduh histori ${symbol.label}…`
  state.progress = 10

  const history = await loadHistory(symbol, (done, total) => {
    state.message = `Mengunduh histori ${symbol.label} M1 ${done}/${total}`
    state.progress = 10 + Math.round((done / total) * 75)
  })

  state.message = 'Menghitung chrono heatmap…'
  state.progress = 90

  const bars = mergeBars(history, tvBars)
  if (bars.length === 0) throw new Error(`Tidak ada data ${symbol.label} M1`)
  const heatmap = buildHeatmap(bars, {
    symbol: symbol.tvSymbol,
    source: `TradingView ${symbol.tvSymbol}`,
    pipSize: symbol.pipSize,
    targetPips: symbol.targetPips,
    spreadPips: symbol.spreadPips,
  })
  await mkdir(CACHE_ROOT, { recursive: true })
  await writeFile(
    path.join(CACHE_ROOT, symbol.heatmapFile),
    JSON.stringify(heatmap),
  )
  state.status = 'ready'
  state.message = 'Siap'
  state.progress = 100
  state.heatmap = heatmap
}

function startJob(symbol: ChronoSymbol) {
  const state = getState(symbol)
  if (state.running) return state.running
  state.running = runJob(symbol)
    .catch((err) => {
      state.status = 'error'
      state.message = 'Gagal memuat chrono heatmap'
      state.progress = 0
      state.error = err instanceof Error ? err.message : String(err)
    })
    .finally(() => {
      state.running = null
    })
  return state.running
}

async function handleChrono(req: IncomingMessage, res: ServerResponse) {
  if (req.method !== 'GET') {
    sendJson(res, 405, { error: 'Method not allowed' })
    return
  }

  const url = new URL(req.url ?? '/', 'http://localhost')
  const symbol = parseChronoSymbol(url.searchParams.get('symbol'))
  const state = getState(symbol)

  if (!state.heatmap) {
    state.heatmap = await readCachedHeatmap(symbol)
    if (state.heatmap) {
      state.status = 'ready'
      state.message = 'Siap'
      state.progress = 100
    }
  }

  if (url.pathname.startsWith('/refresh') || url.searchParams.get('refresh')) {
    void startJob(symbol)
    sendJson(res, 200, publicState(state))
    return
  }

  if (state.status === 'idle' || (!state.heatmap && state.status !== 'loading')) {
    void startJob(symbol)
  }

  sendJson(res, 200, publicState(state))
}

export function chronoApiPlugin(): Plugin {
  return {
    name: 'chrono-api',
    configureServer(server) {
      server.middlewares.use('/api/chrono', (req, res) => {
        void handleChrono(req, res)
      })
    },
    configurePreviewServer(server) {
      server.middlewares.use('/api/chrono', (req, res) => {
        void handleChrono(req, res)
      })
    },
  }
}
