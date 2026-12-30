import { useEffect, useState } from 'react'
import {
  formatDisplayDate,
  maskDisplayDate,
  parseDisplayDate,
} from '../utils/date'

interface DateFieldProps {
  value: string
  onChange: (isoDate: string) => void
  max?: string
  min?: string
  required?: boolean
  disabled?: boolean
}

function isAllowed(iso: string, min?: string, max?: string) {
  if (min && iso < min) return false
  if (max && iso > max) return false
  return true
}

export function DateField({
  value,
  onChange,
  max,
  min,
  required,
  disabled,
}: DateFieldProps) {
  const [text, setText] = useState(() => (value ? formatDisplayDate(value) : ''))

  useEffect(() => {
    setText(value ? formatDisplayDate(value) : '')
  }, [value])

  function commit(raw: string) {
    const parsed = parseDisplayDate(raw)
    if (!parsed || !isAllowed(parsed, min, max)) {
      setText(value ? formatDisplayDate(value) : '')
      return
    }
    onChange(parsed)
    setText(formatDisplayDate(parsed))
  }

  return (
    <div className="date-field">
      <input
        type="text"
        inputMode="numeric"
        autoComplete="off"
        placeholder="yyyy/mm/dd"
        value={text}
        required={required}
        disabled={disabled}
        onChange={(e) => {
          const next = maskDisplayDate(e.target.value)
          const parsed = parseDisplayDate(next)
          if (parsed && !isAllowed(parsed, min, max)) {
            setText(value ? formatDisplayDate(value) : '')
            return
          }
          setText(next)
          if (parsed) onChange(parsed)
        }}
        onBlur={(e) => commit(e.currentTarget.value)}
      />
      <span className="date-field-picker">
        <span className="date-field-picker-btn" aria-hidden="true">
          <svg viewBox="0 0 24 24">
            <rect x="3.5" y="5" width="17" height="15.5" rx="2.2" />
            <path d="M8 3.5v3.2M16 3.5v3.2M3.5 10h17" />
          </svg>
        </span>
        <input
          type="date"
          className="date-field-native"
          value={value}
          max={max}
          min={min}
          disabled={disabled}
          tabIndex={-1}
          aria-hidden="true"
          onClick={(e) => {
            const input = e.currentTarget
            if (typeof input.showPicker !== 'function') return
            try {
              input.showPicker()
            } catch {
              // The browser opens the picker from the click itself.
            }
          }}
          onChange={(e) => {
            if (e.target.value && isAllowed(e.target.value, min, max)) {
              onChange(e.target.value)
            }
          }}
        />
      </span>
    </div>
  )
}
