import { execFile } from 'node:child_process'
import { mkdir, readFile, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { promisify } from 'node:util'
import type { Bar } from './types.ts'

const execFileAsync = promisify(execFile)
const EST_OFFSET_HOURS = 5

type HistPeriod = {
  year: number
  month?: number
}

function pageUrl(pair: string, period: HistPeriod) {
  const base = `https://www.histdata.com/download-free-forex-historical-data/?/ascii/1-minute-bar-quotes/${pair.toLowerCase()}`
  return period.month
    ? `${base}/${period.year}/${String(period.month).padStart(2, '0')}`
    : `${base}/${period.year}`
}

function cacheKey(period: HistPeriod) {
  return period.month
    ? `${period.year}-${String(period.month).padStart(2, '0')}`
    : `${period.year}`
}

async function fetchToken(pair: string, period: HistPeriod) {
  const url = pageUrl(pair, period)
  const res = await fetch(url, { headers: { 'User-Agent': 'Mozilla/5.0' } })
  if (!res.ok) throw new Error(`HistData page ${res.status}`)
  const html = await res.text()
  const token = html.match(/id="tk"[^>]*value="([^"]*)"/)?.[1] ?? ''
  return { url, token }
}

async function downloadZip(pair: string, period: HistPeriod, zipPath: string) {
  const { url, token } = await fetchToken(pair, period)
  if (!token) return false
  const body = new URLSearchParams({
    tk: token,
    date: String(period.year),
    datemonth: period.month
      ? `${period.year}${String(period.month).padStart(2, '0')}`
      : String(period.year),
    platform: 'ASCII',
    timeframe: 'M1',
    fxpair: pair.toUpperCase(),
  })
  const res = await fetch('https://www.histdata.com/get.php', {
    method: 'POST',
    headers: {
      'User-Agent': 'Mozilla/5.0',
      Referer: url,
      Origin: 'https://www.histdata.com',
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body,
  })
  if (!res.ok) throw new Error(`HistData download ${res.status}`)
  const buf = Buffer.from(await res.arrayBuffer())
  if (buf.length < 100 || buf.subarray(0, 2).toString() !== 'PK') {
    throw new Error('HistData download was not a zip')
  }
  await writeFile(zipPath, buf)
  return true
}

async function unzipCsv(zipPath: string) {
  const { stdout } = await execFileAsync(
    'python3',
    [
      '-c',
      'import sys,zipfile\nz=zipfile.ZipFile(sys.argv[1])\nname=[n for n in z.namelist() if n.lower().endswith(".csv")][0]\nsys.stdout.buffer.write(z.read(name))',
      zipPath,
    ],
    { maxBuffer: 80 * 1024 * 1024, encoding: 'buffer' },
  )
  return Buffer.isBuffer(stdout) ? stdout.toString('utf8') : String(stdout)
}

function parseCsv(csv: string): Bar[] {
  const bars: Bar[] = []
  for (const line of csv.split(/\r?\n/)) {
    if (!line) continue
    const [stamp, openRaw, highRaw, lowRaw, closeRaw, volumeRaw] = line.split(';')
    if (!stamp || stamp.length < 15) continue
    const year = Number(stamp.slice(0, 4))
    const month = Number(stamp.slice(4, 6))
    const day = Number(stamp.slice(6, 8))
    const hour = Number(stamp.slice(9, 11))
    const minute = Number(stamp.slice(11, 13))
    const second = Number(stamp.slice(13, 15))
    const open = Number(openRaw)
    const high = Number(highRaw)
    const low = Number(lowRaw)
    const close = Number(closeRaw)
    if (![year, month, day, hour, minute, open, high, low, close].every(Number.isFinite)) {
      continue
    }
    bars.push({
      time: Date.UTC(year, month - 1, day, hour + EST_OFFSET_HOURS, minute, second) / 1000,
      open,
      high,
      low,
      close,
      volume: Number(volumeRaw) || 0,
    })
  }
  return bars
}

export function histPeriods(now = new Date()): HistPeriod[] {
  const year = now.getUTCFullYear()
  const month = now.getUTCMonth() + 1
  const periods: HistPeriod[] = []
  for (let y = year - 5; y < year; y += 1) periods.push({ year: y })
  for (let m = 1; m <= month; m += 1) periods.push({ year, month: m })
  return periods
}

export async function loadHistPeriod(
  cacheDir: string,
  period: HistPeriod,
  pair = 'xauusd',
) {
  const key = cacheKey(period)
  const jsonPath = path.join(cacheDir, `${key}.json`)
  try {
    return JSON.parse(await readFile(jsonPath, 'utf8')) as Bar[]
  } catch {
    // download
  }

  await mkdir(cacheDir, { recursive: true })
  const zipPath = path.join(cacheDir, `${key}.zip`)
  const ok = await downloadZip(pair, period, zipPath)
  if (!ok) return []
  const bars = parseCsv(await unzipCsv(zipPath))
  await writeFile(jsonPath, JSON.stringify(bars))
  return bars
}
