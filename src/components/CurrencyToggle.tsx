import { useCurrency } from '../context/CurrencyContext'
import { CURRENCY_OPTIONS, parseAppCurrency } from '../utils/currency'

interface CurrencyToggleProps {
  disabled?: boolean
}

export function CurrencyToggle({ disabled }: CurrencyToggleProps) {
  const { currency, setCurrency } = useCurrency()

  return (
    <label className="currency-select-wrap">
      <span className="sr-only">Currency</span>
      <select
        className="currency-select"
        aria-label="Currency"
        value={currency}
        disabled={disabled}
        onChange={(e) => {
          const next = parseAppCurrency(e.target.value)
          if (next !== currency) setCurrency(next)
        }}
      >
        {CURRENCY_OPTIONS.map((option) => (
          <option key={option.code} value={option.code}>
            {option.name}
          </option>
        ))}
      </select>
    </label>
  )
}
