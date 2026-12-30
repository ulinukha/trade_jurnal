import { useCurrency } from '../context/CurrencyContext'
import { CURRENCY_OPTIONS, parseAppCurrency } from '../utils/currency'
import { SelectMenu } from './SelectMenu'

interface CurrencyToggleProps {
  disabled?: boolean
}

export function CurrencyToggle({ disabled }: CurrencyToggleProps) {
  const { currency, setCurrency } = useCurrency()

  return (
    <label className="currency-select-wrap">
      <span className="sr-only">Currency</span>
      <SelectMenu
        className="currency-select"
        ariaLabel="Currency"
        value={currency}
        disabled={disabled}
        options={CURRENCY_OPTIONS.map((option) => ({
          value: option.code,
          label: option.name,
        }))}
        onChange={(next) => {
          const parsed = parseAppCurrency(next)
          if (parsed !== currency) setCurrency(parsed)
        }}
      />
    </label>
  )
}
