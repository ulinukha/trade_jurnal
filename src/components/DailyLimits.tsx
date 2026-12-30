import { useCurrency } from '../context/CurrencyContext'
import {
  calcDayGuide,
  formatPercent,
  STOP_LOSS_PCT,
  TARGET_PCT,
} from '../utils/calc'
import { formatDisplayDate } from '../utils/date'

interface DailyLimitsProps {
  selectedDate: string
  previousClose: number | null
  dayProfit: number
}

export function DailyLimits({
  selectedDate,
  previousClose,
  dayProfit,
}: DailyLimitsProps) {
  const {
    formatCurrency,
    formatPnL,
    formatCompactCurrency,
    formatCompactSignedCurrency,
  } = useCurrency()
  const guide = calcDayGuide(previousClose, dayProfit)
  const dayReturnPct =
    previousClose && previousClose !== 0
      ? (dayProfit / previousClose) * 100
      : null

  return (
    <section
      className={`panel daily-limits ${
        guide?.shouldStop ? 'stop' : guide?.hitTarget ? 'target' : ''
      }`}
    >
      {guide ? (
        <>
          <div className="daily-limit-item">
            <span>Previous close</span>
            <strong title={formatCurrency(guide.baseEquity)}>
              {formatCompactCurrency(guide.baseEquity)}
            </strong>
          </div>
          <div className="daily-limit-item up">
            <span>Daily target +{(TARGET_PCT * 100).toFixed(0)}%</span>
            <strong title={formatPnL(guide.targetProfit)}>
              {formatCompactSignedCurrency(guide.targetProfit)}
            </strong>
            <em
              title={formatCurrency(guide.baseEquity + guide.targetProfit)}
            >
              Balance {formatCompactCurrency(guide.baseEquity + guide.targetProfit)}
            </em>
          </div>
          <div className="daily-limit-item down">
            <span>Daily stop −{(STOP_LOSS_PCT * 100).toFixed(0)}%</span>
            <strong title={formatPnL(-guide.stopLossAmount)}>
              {formatCompactSignedCurrency(-guide.stopLossAmount)}
            </strong>
            <em
              title={formatCurrency(guide.baseEquity - guide.stopLossAmount)}
            >
              Balance {formatCompactCurrency(guide.baseEquity - guide.stopLossAmount)}
            </em>
          </div>
          <div className="daily-limit-item">
            <span>Day P/L · {formatDisplayDate(selectedDate)}</span>
            <strong
              className={dayProfit >= 0 ? 'up' : 'down'}
              title={formatPnL(dayProfit)}
            >
              {formatCompactSignedCurrency(dayProfit)}
            </strong>
            {dayReturnPct !== null && <em>{formatPercent(dayReturnPct)}</em>}
          </div>
          <p className="daily-limit-status">
            {guide.shouldStop
              ? 'Daily stop reached. Stop trading for today.'
              : guide.hitTarget
                ? 'Daily target reached.'
                : 'Limits are based on the previous day’s close.'}
          </p>
        </>
      ) : (
        <p className="daily-limit-status">
          Set starting capital to calculate the +10% daily target and −10%
          daily stop from the previous day’s close.
        </p>
      )}
    </section>
  )
}
