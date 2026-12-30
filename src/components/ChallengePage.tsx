import { useEffect, useMemo, useState } from 'react'
import type { AppCurrency, Trade, Withdrawal } from '../types/journal'
import { tradesToDailyEntries } from '../utils/aggregate'
import {
  calcDayGuide,
  calcPreviousClose,
  formatPercent,
  TARGET_PCT,
} from '../utils/calc'
import {
  CHALLENGE_SCHEDULE,
  CHALLENGE_START_CAPITAL,
  CHALLENGE_TRADE_DAYS,
  formatChallengeAmount,
} from '../utils/challenge'
import { formatPnL } from '../utils/currency'
import { todayStr } from '../utils/date'
import {
  calcChallengeLot,
  convertToUsd,
  fetchUsdRates,
  formatLot,
  formatUsd,
  readCachedUsdRates,
  type UsdRates,
} from '../utils/fx'

interface ChallengePageProps {
  loading: boolean
  error: string
  initialEquity: number | null
  trades: Trade[]
  withdrawals: Withdrawal[]
  currency: AppCurrency
  checks: Record<string, boolean>
  saveState: 'idle' | 'saving' | 'saved' | 'error'
  onCheck: (date: string, checked: boolean) => void
}

export function ChallengePage({
  loading,
  error,
  initialEquity,
  trades,
  withdrawals,
  currency,
  checks,
  saveState,
  onCheck,
}: ChallengePageProps) {
  const today = todayStr()
  const [rates, setRates] = useState<UsdRates>(() => readCachedUsdRates())
  const entries = useMemo(
    () => tradesToDailyEntries(trades, initialEquity, withdrawals),
    [trades, initialEquity, withdrawals],
  )

  useEffect(() => {
    let cancelled = false
    void fetchUsdRates().then((next) => {
      if (!cancelled) setRates(next)
    })
    return () => {
      cancelled = true
    }
  }, [])

  const dayStatus = useMemo(() => {
    const map = new Map<
      string,
      {
        dayProfit: number
        previousClose: number | null
        actualPct: number | null
        hitTarget: boolean
      }
    >()

    for (const row of CHALLENGE_TRADE_DAYS) {
      const dayProfit =
        entries.find((entry) => entry.date === row.date)?.dailyProfit ?? 0
      const previousClose =
        initialEquity === null
          ? null
          : calcPreviousClose(initialEquity, entries, withdrawals, row.date)
      const guide = calcDayGuide(previousClose, dayProfit)
      map.set(row.date, {
        dayProfit,
        previousClose,
        actualPct:
          previousClose && previousClose !== 0
            ? (dayProfit / previousClose) * 100
            : null,
        hitTarget: Boolean(guide?.hitTarget),
      })
    }

    return map
  }, [entries, initialEquity, withdrawals])

  function isDayChecked(date: string) {
    if (date in checks) return checks[date]
    return Boolean(dayStatus.get(date)?.hitTarget)
  }

  function lotForTarget(target: number) {
    const targetUsd = convertToUsd(target, currency, rates)
    return {
      targetUsd,
      lot: calcChallengeLot(targetUsd),
    }
  }

  const checkedCount = CHALLENGE_TRADE_DAYS.filter((row) =>
    isDayChecked(row.date),
  ).length
  const lastPlan = CHALLENGE_TRADE_DAYS[CHALLENGE_TRADE_DAYS.length - 1]
  const nextDay =
    CHALLENGE_TRADE_DAYS.find((row) => !isDayChecked(row.date)) ?? null
  const nextLot = nextDay ? lotForTarget(nextDay.earnings) : null
  const usdRate =
    currency === 'USD' ? 1 : currency === 'CENT' ? 0.01 : (rates[currency] ?? 1)
  const progressPct =
    CHALLENGE_TRADE_DAYS.length === 0
      ? 0
      : (checkedCount / CHALLENGE_TRADE_DAYS.length) * 100
  const showActual = CHALLENGE_TRADE_DAYS.some((row) =>
    entries.some((entry) => entry.date === row.date),
  )

  return (
    <section className="challenge-page">
      <header className="hero">
        <div className="brand-row">
          <img className="brand-logo" src="/favicon.svg" alt="" />
          <div>
            <p className="brand">Fikz Tracker</p>
            <h1>Daily Compound Challenge</h1>
          </div>
        </div>
      </header>

      {error && <p className="banner error">{error}</p>}
      {loading && <p className="banner">Loading data…</p>}

      <div className="challenge-summary">
        <article className="panel challenge-stat">
          <span>Start capital</span>
          <strong>{formatChallengeAmount(CHALLENGE_START_CAPITAL)}</strong>
        </article>
        <article className="panel challenge-stat">
          <span>Daily target</span>
          <strong>+{(TARGET_PCT * 100).toFixed(0)}%</strong>
        </article>
        <article className="panel challenge-stat">
          <span>Final balance</span>
          <strong>{formatChallengeAmount(lastPlan?.balance ?? 0)}</strong>
        </article>
        <article className="panel challenge-stat">
          <span>Days checked</span>
          <strong>
            {checkedCount} / {CHALLENGE_TRADE_DAYS.length}
          </strong>
        </article>
        <article className="panel challenge-stat">
          <span>Next target lot</span>
          <strong>{nextLot ? formatLot(nextLot.lot) : '—'}</strong>
          <em>
            {nextDay && nextLot
              ? `Day ${nextDay.day} · ${formatUsd(nextLot.targetUsd)}`
              : 'Challenge complete'}
          </em>
        </article>
      </div>

      <div className="panel challenge-panel">
        <div className="panel-header">
          <div>
            <p className="brand">Weekdays only</p>
            <h2>Compound list</h2>
          </div>
          <p className="hint challenge-save">
            {saveState === 'saving'
              ? 'Saving checklist…'
              : saveState === 'saved'
                ? 'Checklist saved'
                : saveState === 'error'
                  ? 'Checklist save failed'
                  : 'Checklist tersimpan otomatis'}
          </p>
        </div>
        <p className="hint">
          Setiap hari kerja menargetkan +10% dari saldo plan sebelumnya. Klik
          checklist untuk menandai hari selesai. Lot = (target USD / 10) × 0.01,
          maksimal 2 angka di belakang koma.
          {currency !== 'USD' && currency !== 'CENT'
            ? ` Kurs: 1 USD = ${formatChallengeAmount(usdRate)} ${currency}.`
            : ''}
        </p>
        {initialEquity === null && !loading && (
          <p className="banner">
            Set starting capital di tab Logging supaya checklist 10% bisa
            dihitung.
          </p>
        )}
        <div className="challenge-progress">
          <span style={{ width: `${progressPct}%` }} />
        </div>

        <div className="challenge-table-wrap">
          <table className="challenge-table">
            <thead>
              <tr>
                <th>Done</th>
                <th>Day</th>
                <th>Target 10%</th>
                <th>Target USD</th>
                <th>Lot</th>
                <th>Plan balance</th>
                {showActual && (
                  <>
                    <th>Actual P/L</th>
                    <th>Actual %</th>
                  </>
                )}
              </tr>
            </thead>
            <tbody>
              {CHALLENGE_SCHEDULE.filter((row) => row.kind !== 'excluded').map((row) => {
                if (row.kind === 'start') {
                  return (
                    <tr
                      key={`start-${row.date}`}
                      className={
                        row.date === today
                          ? 'challenge-start today'
                          : 'challenge-start'
                      }
                    >
                      <td>—</td>
                      <td>{row.day}</td>
                      <td>Start · deposit {formatChallengeAmount(row.deposits)}</td>
                      <td>—</td>
                      <td>—</td>
                      <td>{formatChallengeAmount(row.balance)}</td>
                      {showActual && (
                        <>
                          <td>—</td>
                          <td>—</td>
                        </>
                      )}
                    </tr>
                  )
                }

                const status = dayStatus.get(row.date)
                const checked = isDayChecked(row.date)
                const future = row.date > today
                const hasActual = entries.some((entry) => entry.date === row.date)
                const { targetUsd, lot } = lotForTarget(row.earnings)
                const rowClass = [
                  checked ? 'checked' : '',
                  row.date === today ? 'today' : '',
                  future ? 'future' : '',
                ]
                  .filter(Boolean)
                  .join(' ')

                return (
                  <tr key={`day-${row.day}`} className={rowClass}>
                    <td>
                      <button
                        type="button"
                        className={
                          checked ? 'challenge-check on' : 'challenge-check'
                        }
                        aria-pressed={checked}
                        aria-label={
                          checked
                            ? `Day ${row.day} checked`
                            : `Day ${row.day} not checked`
                        }
                        onClick={() => onCheck(row.date, !checked)}
                      >
                        {checked ? '✓' : ''}
                      </button>
                    </td>
                    <td>{row.day}</td>
                    <td className="up">
                      +{formatChallengeAmount(row.earnings)}
                    </td>
                    <td>{formatUsd(targetUsd)}</td>
                    <td>{formatLot(lot)}</td>
                    <td>{formatChallengeAmount(row.balance)}</td>
                    {showActual && (
                      <>
                        <td
                          className={
                            hasActual && status && status.dayProfit !== 0
                              ? status.dayProfit > 0
                                ? 'up'
                                : 'down'
                              : ''
                          }
                        >
                          {hasActual
                            ? formatPnL(status?.dayProfit ?? 0, currency)
                            : ''}
                        </td>
                        <td>
                          {hasActual &&
                          status?.actualPct !== null &&
                          status?.actualPct !== undefined
                            ? formatPercent(status.actualPct)
                            : ''}
                        </td>
                      </>
                    )}
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>
        <p className="hint challenge-note">
          Plan memakai modal awal {formatChallengeAmount(CHALLENGE_START_CAPITAL)}{' '}
          dan reinvest 100%. Target dikonversi ke USD dari currency jurnal (
          {currency}), lalu lot dihitung dari target itu.
        </p>
      </div>
    </section>
  )
}
