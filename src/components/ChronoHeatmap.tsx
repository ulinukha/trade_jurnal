import { useEffect, useMemo, useRef, useState } from 'react'

type ChronoSide = 'UP' | 'DOWN' | 'NEUTRAL'

type ChronoCell = {
  side: ChronoSide
  pct: number
  samples: number
}

type ChronoPeriod = {
  id: string
  label: string
  from: string
  to: string
}

type ChronoRow = {
  time: string
  cells: ChronoCell[]
}

type ChronoHeatmapData = {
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

type ChronoStatus = {
  status: 'idle' | 'loading' | 'ready' | 'error'
  message: string
  progress: number
  heatmap: ChronoHeatmapData | null
  error?: string
}

function cellClass(cell: ChronoCell) {
  if (cell.samples === 0 || cell.pct < 60) return 'chrono-cell'
  if (cell.side === 'UP') {
    return cell.pct >= 65 ? 'chrono-cell up strong' : 'chrono-cell up'
  }
  if (cell.side === 'DOWN') {
    return cell.pct >= 65 ? 'chrono-cell down strong' : 'chrono-cell down'
  }
  return 'chrono-cell'
}

function formatPct(cell: ChronoCell) {
  if (cell.samples === 0) return '—'
  return `${cell.pct.toFixed(1)}%`
}

const CHRONO_PAIRS = [
  { id: 'xauusd', label: 'XAUUSD' },
  { id: 'ustech', label: 'USTECH' },
] as const

type ChronoPairId = (typeof CHRONO_PAIRS)[number]['id']

async function readChronoStatus(pair: ChronoPairId): Promise<ChronoStatus> {
  const urls = import.meta.env.DEV
    ? [`/api/chrono?symbol=${pair}`, `/chrono/${pair}.json`]
    : [`/chrono/${pair}.json`, `/api/chrono?symbol=${pair}`]

  let lastError = 'Gagal memuat chrono heatmap'
  for (const url of urls) {
    const res = await fetch(url)
    const text = await res.text()
    if (!text || text.trimStart().startsWith('<')) {
      lastError = 'Chrono API tidak tersedia di server ini.'
      continue
    }
    try {
      return JSON.parse(text) as ChronoStatus
    } catch {
      lastError = 'Respons chrono bukan JSON.'
    }
  }
  throw new Error(lastError)
}

export function ChronoHeatmap() {
  const [pair, setPair] = useState<ChronoPairId>(() =>
    localStorage.getItem('fikz-chrono-pair') === 'ustech' ? 'ustech' : 'xauusd',
  )
  const [status, setStatus] = useState<ChronoStatus | null>(null)
  const [hour, setHour] = useState('all')
  const tableRef = useRef<HTMLDivElement>(null)

  useEffect(() => {
    let cancelled = false
    let timer = 0
    setStatus(null)

    async function load() {
      try {
        const data = await readChronoStatus(pair)
        if (cancelled) return
        setStatus(data)
        if (data.status === 'loading' || data.status === 'idle') {
          timer = window.setTimeout(() => {
            void load()
          }, 1500)
        }
      } catch (err) {
        if (cancelled) return
        setStatus({
          status: 'error',
          message: 'Gagal memuat chrono heatmap',
          progress: 0,
          heatmap: null,
          error: err instanceof Error ? err.message : 'Network error',
        })
      }
    }

    void load()
    return () => {
      cancelled = true
      window.clearTimeout(timer)
    }
  }, [pair])

  function handlePair(next: ChronoPairId) {
    setPair(next)
    localStorage.setItem('fikz-chrono-pair', next)
  }

  const heatmap = status?.heatmap ?? null
  const rows = useMemo(() => {
    if (!heatmap) return []
    if (hour === 'all') return heatmap.rows
    return heatmap.rows.filter((row) => row.time.startsWith(`${hour}:`))
  }, [heatmap, hour])

  useEffect(() => {
    tableRef.current?.scrollTo({ top: 0 })
  }, [hour])

  return (
    <section className="chrono-page">
      <header className="hero">
        <div className="brand-row">
          <img className="brand-logo" src="/favicon.svg" alt="" />
          <div>
            <p className="brand">Fikz Tracker</p>
            <h1>Chrono Heatmap</h1>
          </div>
        </div>
      </header>

      <div className="chrono-pairs">
        {CHRONO_PAIRS.map((item) => (
          <button
            key={item.id}
            type="button"
            className={pair === item.id ? 'chrono-pair active' : 'chrono-pair'}
            onClick={() => handlePair(item.id)}
          >
            {item.label}
          </button>
        ))}
      </div>

      <div className="panel chrono-panel">
        <div className="chrono-meta">
          <p>
            Waktu: {heatmap?.timezone ?? 'WIB (UTC+7)'} · Spread assumption:{' '}
            {(heatmap?.spreadPips ?? 3).toFixed(1)} pip · Last updated:{' '}
            {heatmap?.lastUpdated ?? '—'}
          </p>
          <p className="hint">
            Sumber{' '}
            {heatmap?.source ??
              (pair === 'ustech'
                ? 'TradingView FPMARKETS:US100'
                : 'TradingView OANDA:XAUUSD')}{' '}
            · target ±{heatmap?.targetPips ?? 50} pip · {heatmap?.barCount ?? 0}{' '}
            bar M1
            {heatmap?.firstBar ? ` · ${heatmap.firstBar} → ${heatmap.lastBar}` : ''}
          </p>
        </div>

        <div className="chrono-legend">
          <span>Tendency Strength:</span>
          <span className="chrono-swatch">Neutral (&lt;60%)</span>
          <span className="chrono-swatch up">Moderate Up (60–&lt;65%)</span>
          <span className="chrono-swatch up strong">Strong Up (≥65%)</span>
          <span className="chrono-swatch down">Moderate Down (60–&lt;65%)</span>
          <span className="chrono-swatch down strong">Strong Down (≥65%)</span>
        </div>

        {(status?.status === 'loading' || status?.status === 'idle') && (
          <div className="chrono-progress">
            <p>{status.message || `Memuat data ${pair.toUpperCase()}…`}</p>
            <div className="chrono-progress-bar">
              <span style={{ width: `${status.progress}%` }} />
            </div>
          </div>
        )}

        {status?.status === 'error' && (
          <p className="banner error">{status.error || status.message}</p>
        )}

        <div className="chrono-hours">
          <button
            type="button"
            className={hour === 'all' ? 'chrono-hour active' : 'chrono-hour'}
            onClick={() => setHour('all')}
          >
            Semua
          </button>
          {Array.from({ length: 24 }, (_, i) => {
            const value = String(i).padStart(2, '0')
            return (
              <button
                key={value}
                type="button"
                className={hour === value ? 'chrono-hour active' : 'chrono-hour'}
                onClick={() => setHour(value)}
              >
                {value}
              </button>
            )
          })}
        </div>

        <div className="chrono-table-wrap" ref={tableRef}>
          <table className="chrono-table">
            <thead>
              <tr>
                <th>Time</th>
                {(heatmap?.periods ?? [
                  { id: '3m', label: '3 Bulan', from: '', to: '' },
                  { id: '6m', label: '6 Bulan', from: '', to: '' },
                  { id: '1y', label: '1 Tahun', from: '', to: '' },
                  { id: '2y', label: '2 Tahun', from: '', to: '' },
                  { id: '3y', label: '3 Tahun', from: '', to: '' },
                  { id: '5y', label: '5 Tahun', from: '', to: '' },
                ]).map((period) => (
                  <th key={period.id}>
                    <strong>{period.label}</strong>
                    {period.from && (
                      <span>
                        {period.from}
                        <br />
                        to {period.to}
                      </span>
                    )}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((row) => (
                <tr key={row.time}>
                  <th>{row.time}</th>
                  {row.cells.map((cell, index) => (
                    <td key={`${row.time}-${index}`} className={cellClass(cell)}>
                      <span>{cell.samples === 0 ? '—' : cell.side}</span>
                      <strong>{formatPct(cell)}</strong>
                    </td>
                  ))}
                </tr>
              ))}
              {!heatmap && (
                <tr>
                  <td colSpan={7} className="chrono-empty">
                    Menyiapkan tabel menit…
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
        <p className="hint chrono-note">
          Historical statistical tendency only. Warna hijau/merah hanya muncul
          jika kecenderungan ≥ 60%.
        </p>
      </div>
    </section>
  )
}
