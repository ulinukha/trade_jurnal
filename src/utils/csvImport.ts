import type {
  Trade,
  TradeInput,
  TradeResult,
  TradeSession,
  TradeSide,
} from '../types/journal'
import { todayStr } from './date'

const REQUIRED_HEADERS = [
  'ticket',
  'opening_time_utc',
  'type',
  'lots',
  'symbol',
  'opening_price',
  'closing_price',
  'profit',
] as const

export interface CsvImportRow {
  line: number
  ticket: string
  input: TradeInput | null
  status: 'new' | 'duplicate' | 'invalid'
  message: string
}

export interface CsvImportPreview {
  rows: CsvImportRow[]
  newCount: number
  duplicateCount: number
  invalidCount: number
}

function parseCsv(text: string): string[][] {
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false
  const src = text.replace(/^\uFEFF/, '')

  for (let i = 0; i < src.length; i += 1) {
    const char = src[i]
    if (inQuotes) {
      if (char === '"') {
        if (src[i + 1] === '"') {
          cell += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        cell += char
      }
      continue
    }

    if (char === '"') {
      inQuotes = true
    } else if (char === ',') {
      row.push(cell)
      cell = ''
    } else if (char === '\n') {
      row.push(cell)
      rows.push(row)
      row = []
      cell = ''
    } else if (char !== '\r') {
      cell += char
    }
  }

  if (cell.length > 0 || row.length > 0) {
    row.push(cell)
    rows.push(row)
  }

  return rows.filter((entry) => entry.some((value) => value.trim() !== ''))
}

function normalizeHeader(value: string): string {
  return value.trim().toLowerCase().replace(/\s+/g, '_')
}

function parseNumber(value: string | undefined): number | null {
  if (value === undefined) return null
  const trimmed = value.trim()
  if (!trimmed) return null
  const n = Number(trimmed)
  return Number.isFinite(n) ? n : null
}

function parseUtc(value: string | undefined): Date | null {
  if (!value?.trim()) return null
  const raw = value.trim()
  const iso = /Z$|[+-]\d{2}:\d{2}$/.test(raw) ? raw : `${raw}Z`
  const date = new Date(iso)
  return Number.isNaN(date.getTime()) ? null : date
}

function sessionFromUtc(date: Date): TradeSession {
  const hour = date.getUTCHours()
  if (hour >= 12 && hour < 16) return 'Overlap'
  if (hour >= 7 && hour < 12) return 'London'
  if (hour >= 16 && hour < 21) return 'New York'
  return 'Asia'
}

function resultFromClose(
  closeReason: string,
  profit: number,
  closed: boolean,
): TradeResult {
  if (!closed) return 'Pending'
  const reason = closeReason.trim().toLowerCase()
  if (
    reason === 'sl' ||
    reason === 'stop_loss' ||
    reason === 'stoploss' ||
    reason === 'so' ||
    reason === 'stop out'
  ) {
    return 'SL'
  }
  if (reason === 'tp' || reason === 'take_profit' || reason === 'takeprofit') {
    return 'TP'
  }
  if (Math.abs(profit) < 1e-8) return 'BE'
  return 'Cancel'
}

function roundKey(value: number, digits: number): string {
  return value.toFixed(digits)
}

export function tradeFingerprint(trade: {
  date: string
  pair: string
  side: string
  entryPrice: number
  exitPrice: number | null
  lot: number
  profit: number
  openedAt?: string
}): string {
  return [
    trade.date,
    trade.pair.trim().toUpperCase(),
    trade.side,
    roundKey(trade.entryPrice, 8),
    trade.exitPrice === null ? '' : roundKey(trade.exitPrice, 8),
    roundKey(trade.lot, 4),
    roundKey(trade.profit, 4),
    trade.openedAt ?? '',
  ].join('|')
}

function existingKeys(trades: Trade[]) {
  const tickets = new Set<string>()
  const fingerprints = new Set<string>()
  for (const trade of trades) {
    if (trade.ticket) tickets.add(trade.ticket)
    fingerprints.add(tradeFingerprint(trade))
  }
  return { tickets, fingerprints }
}

export function parseTradeCsv(
  text: string,
  existingTrades: Trade[],
): CsvImportPreview {
  const table = parseCsv(text)
  if (table.length === 0) {
    throw new Error('CSV file is empty.')
  }

  const headers = table[0].map(normalizeHeader)
  const missing = REQUIRED_HEADERS.filter((header) => !headers.includes(header))
  if (missing.length > 0) {
    throw new Error(
      `CSV header is missing: ${missing.join(', ')}. Expected the MT5 export format.`,
    )
  }

  const index = Object.fromEntries(headers.map((header, i) => [header, i]))
  const { tickets, fingerprints } = existingKeys(existingTrades)
  const seenTickets = new Set<string>()
  const seenFingerprints = new Set<string>()
  const today = todayStr()
  const rows: CsvImportRow[] = []

  for (let i = 1; i < table.length; i += 1) {
    const line = i + 1
    const cells = table[i]
    const get = (name: string) => cells[index[name] ?? -1]?.trim() ?? ''

    const ticket = get('ticket')
    const typeRaw = get('type').toLowerCase()
    const symbol = get('symbol').toUpperCase()
    const lots = parseNumber(get('lots'))
    const entryPrice = parseNumber(get('opening_price'))
    const exitPrice = parseNumber(get('closing_price'))
    const profitRaw = parseNumber(get('profit'))
    const commission = parseNumber(get('commission')) ?? 0
    const swap = parseNumber(get('swap')) ?? 0
    const stopLoss = parseNumber(get('stop_loss'))
    const takeProfit = parseNumber(get('take_profit'))
    const closeReason = get('close_reason')
    const opened = parseUtc(get('opening_time_utc'))
    const closed = parseUtc(get('closing_time_utc'))

    if (!opened) {
      rows.push({
        line,
        ticket,
        input: null,
        status: 'invalid',
        message: 'Opening time is invalid.',
      })
      continue
    }

    if (typeRaw !== 'buy' && typeRaw !== 'sell') {
      rows.push({
        line,
        ticket,
        input: null,
        status: 'invalid',
        message: 'Type must be buy or sell.',
      })
      continue
    }

    if (!symbol) {
      rows.push({
        line,
        ticket,
        input: null,
        status: 'invalid',
        message: 'Symbol is required.',
      })
      continue
    }

    if (lots === null || lots <= 0 || entryPrice === null || profitRaw === null) {
      rows.push({
        line,
        ticket,
        input: null,
        status: 'invalid',
        message: 'Lot, entry price, or profit is invalid.',
      })
      continue
    }

    const date = todayStr(opened)
    if (date > today) {
      rows.push({
        line,
        ticket,
        input: null,
        status: 'invalid',
        message: 'Future dates cannot be imported.',
      })
      continue
    }

    const profit = profitRaw + commission + swap
    const side = typeRaw as TradeSide
    const openedAt = opened.toISOString()
    const closedAt = closed?.toISOString()
    const input: TradeInput = {
      date,
      pair: symbol,
      side,
      session: sessionFromUtc(opened),
      result: resultFromClose(closeReason, profit, Boolean(closed || exitPrice !== null)),
      entryPrice,
      exitPrice,
      lot: lots,
      profit,
      reason: ticket
        ? `Imported CSV · ticket ${ticket}${closeReason ? ` · ${closeReason}` : ''}`
        : `Imported CSV${closeReason ? ` · ${closeReason}` : ''}`,
      ticket: ticket || undefined,
      openedAt,
      closedAt,
      stopLoss,
      takeProfit,
      commission,
      swap,
      closeReason: closeReason || undefined,
    }

    const fingerprint = tradeFingerprint(input)
    const duplicateTicket =
      Boolean(ticket) && (tickets.has(ticket) || seenTickets.has(ticket))
    const duplicateFingerprint =
      !ticket &&
      (fingerprints.has(fingerprint) || seenFingerprints.has(fingerprint))

    if (duplicateTicket || duplicateFingerprint) {
      rows.push({
        line,
        ticket,
        input,
        status: 'duplicate',
        message: duplicateTicket
          ? seenTickets.has(ticket)
            ? `Ticket ${ticket} is repeated in this CSV.`
            : `Ticket ${ticket} is already in the journal.`
          : 'This trade already exists in the journal.',
      })
      continue
    }

    if (ticket) seenTickets.add(ticket)
    else seenFingerprints.add(fingerprint)
    rows.push({
      line,
      ticket,
      input,
      status: 'new',
      message: 'Ready to import.',
    })
  }

  return {
    rows,
    newCount: rows.filter((row) => row.status === 'new').length,
    duplicateCount: rows.filter((row) => row.status === 'duplicate').length,
    invalidCount: rows.filter((row) => row.status === 'invalid').length,
  }
}
