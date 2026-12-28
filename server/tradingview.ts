import type { Bar } from './types.ts'

const WS_URL =
  'wss://data.tradingview.com/socket.io/websocket?from=chart%2F&type=chart'

function wrap(msg: unknown) {
  const payload = typeof msg === 'string' ? msg : JSON.stringify(msg)
  return `~m~${payload.length}~m~${payload}`
}

function parsePackets(raw: string) {
  const out: string[] = []
  let rest = raw
  while (rest.startsWith('~m~')) {
    const second = rest.indexOf('~m~', 3)
    if (second < 0) break
    const len = Number(rest.slice(3, second))
    const start = second + 3
    out.push(rest.slice(start, start + len))
    rest = rest.slice(start + len)
  }
  return out
}

function toBar(values: number[]): Bar | null {
  const time = Number(values[0])
  const open = Number(values[1])
  const high = Number(values[2])
  const low = Number(values[3])
  const close = Number(values[4])
  const volume = Number(values[5] ?? 0)
  if (![time, open, high, low, close].every(Number.isFinite)) return null
  return { time, open, high, low, close, volume }
}

export async function fetchTradingViewM1(
  symbol = 'OANDA:XAUUSD',
  pageSize = 5000,
): Promise<Bar[]> {
  return new Promise((resolve, reject) => {
    const ws = new WebSocket(WS_URL, {
      headers: { Origin: 'https://www.tradingview.com' },
    } as never)
    const bars = new Map<number, Bar>()
    const session = `cs_${Math.random().toString(36).slice(2, 14)}`
    let rounds = 0
    const timeout = setTimeout(() => {
      ws.close()
      if (bars.size > 0) resolve(sortBars(bars))
      else reject(new Error('TradingView timeout'))
    }, 25000)

    const send = (method: string, params: unknown[]) => {
      ws.send(wrap({ m: method, p: params }))
    }

    ws.addEventListener('open', () => {
      send('set_auth_token', ['unauthorized_user_token'])
      send('chart_create_session', [session, ''])
      send('resolve_symbol', [
        session,
        'symbol_1',
        `=${JSON.stringify({
          symbol,
          adjustment: 'splits',
          session: 'regular',
        })}`,
      ])
      send('create_series', [session, 's1', 's1', 'symbol_1', '1', pageSize])
    })

    ws.addEventListener('message', (event) => {
      for (const packet of parsePackets(String(event.data))) {
        if (packet.startsWith('~h~')) {
          ws.send(wrap(packet))
          continue
        }
        let msg: { m?: string; p?: unknown[] }
        try {
          msg = JSON.parse(packet) as { m?: string; p?: unknown[] }
        } catch {
          continue
        }
        if (msg.m === 'timescale_update') {
          const series = (msg.p?.[1] as { s1?: { s?: { v: number[] }[] } })?.s1
            ?.s
          for (const row of series ?? []) {
            const bar = toBar(row.v)
            if (bar) bars.set(bar.time, bar)
          }
        }
        if (msg.m === 'series_completed') {
          rounds += 1
          if (rounds === 1) {
            send('request_more_data', [session, 's1', pageSize])
            continue
          }
          clearTimeout(timeout)
          ws.close()
          resolve(sortBars(bars))
        }
        if (
          msg.m === 'symbol_error' ||
          msg.m === 'critical_error' ||
          msg.m === 'series_error'
        ) {
          clearTimeout(timeout)
          ws.close()
          reject(new Error(`TradingView ${msg.m}`))
        }
      }
    })

    ws.addEventListener('error', () => {
      clearTimeout(timeout)
      reject(new Error('TradingView websocket error'))
    })
  })
}

function sortBars(bars: Map<number, Bar>) {
  return [...bars.values()].sort((a, b) => a.time - b.time)
}
