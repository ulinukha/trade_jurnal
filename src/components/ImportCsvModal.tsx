import { useEffect, useRef, useState } from 'react'
import type { Trade, TradeInput } from '../types/journal'
import { parseTradeCsv, type CsvImportPreview } from '../utils/csvImport'

interface ImportCsvModalProps {
  open: boolean
  trades: Trade[]
  hasInitialEquity: boolean
  saving: boolean
  onImport: (inputs: TradeInput[]) => Promise<void>
  onClose: () => void
}

export function ImportCsvModal({
  open,
  trades,
  hasInitialEquity,
  saving,
  onImport,
  onClose,
}: ImportCsvModalProps) {
  const fileRef = useRef<HTMLInputElement>(null)
  const [fileName, setFileName] = useState('')
  const [preview, setPreview] = useState<CsvImportPreview | null>(null)
  const [error, setError] = useState('')

  useEffect(() => {
    if (!open) return
    setFileName('')
    setPreview(null)
    setError('')
  }, [open])

  useEffect(() => {
    if (!open) return
    function onKey(e: KeyboardEvent) {
      if (e.key === 'Escape') onClose()
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [open, onClose])

  async function handleFile(file: File | null) {
    if (!file) return
    setError('')
    setPreview(null)
    setFileName(file.name)

    if (!file.name.toLowerCase().endsWith('.csv')) {
      setError('Please choose a .csv file.')
      return
    }

    try {
      const text = await file.text()
      const next = parseTradeCsv(text, trades)
      setPreview(next)
      if (next.newCount === 0) {
        setError(
          next.duplicateCount > 0
            ? 'All trades in this CSV are already in the journal.'
            : 'No valid trades found in this CSV.',
        )
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to read CSV.')
    }
  }

  async function handleImport() {
    if (!preview) {
      setError('Choose a CSV file first.')
      return
    }
    const inputs = preview.rows
      .filter((row) => row.status === 'new' && row.input)
      .map((row) => row.input as TradeInput)
    if (inputs.length === 0) {
      setError('No new trades to import.')
      return
    }
    setError('')
    try {
      await onImport(inputs)
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to import CSV.')
    }
  }

  if (!open) return null

  return (
    <div className="modal-backdrop" onClick={onClose} role="presentation">
      <div
        className="modal-card import-csv-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="import-csv-title"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="modal-header">
          <div>
            <p className="eyebrow">CSV import</p>
            <h2 id="import-csv-title">Import closed deals</h2>
          </div>
          <button
            type="button"
            className="cal-btn icon modal-close"
            aria-label="Close"
            onClick={onClose}
          >
            ×
          </button>
        </div>

        <p className="hint">
          Use the MT5 CSV with columns ticket, opening_time_utc, type, lots,
          symbol, opening_price, closing_price, profit, and close_reason.
          Tickets already in the journal are skipped, including when the same
          file is uploaded more than once in a day. Layering trades with
          different tickets are imported even if price and time match.
        </p>

        {!hasInitialEquity && (
          <p className="banner">
            Starting capital is not set yet. You can still import trades, then
            fill starting capital so balance and daily % can be calculated.
          </p>
        )}

        <div
          className="chart-drop import-drop"
          role="button"
          tabIndex={0}
          onClick={() => fileRef.current?.click()}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault()
              fileRef.current?.click()
            }
          }}
          onDragOver={(e) => {
            e.preventDefault()
            e.dataTransfer.dropEffect = 'copy'
          }}
          onDrop={(e) => {
            e.preventDefault()
            void handleFile(e.dataTransfer.files[0] ?? null)
          }}
        >
          <span>
            <strong>{fileName || 'Choose CSV file'}</strong>
            <em>Click or drop the exported deals file</em>
          </span>
        </div>
        <input
          ref={fileRef}
          type="file"
          accept=".csv,text/csv"
          hidden
          onChange={(e) => {
            void handleFile(e.target.files?.[0] ?? null)
            e.target.value = ''
          }}
        />

        {preview && (
          <div className="import-summary">
            <div className="history-chip teal">
              <strong>{preview.newCount}</strong>
              <span>New</span>
            </div>
            <div className="history-chip purple">
              <strong>{preview.duplicateCount}</strong>
              <span>Duplicate</span>
            </div>
            <div className="history-chip rose">
              <strong>{preview.invalidCount}</strong>
              <span>Invalid</span>
            </div>
          </div>
        )}

        {preview && preview.rows.length > 0 && (
          <div className="import-preview-wrap">
            <table className="trade-table">
              <thead>
                <tr>
                  <th>Line</th>
                  <th>Ticket</th>
                  <th>Symbol</th>
                  <th>Status</th>
                  <th>Note</th>
                </tr>
              </thead>
              <tbody>
                {preview.rows.map((row) => (
                  <tr key={`${row.line}-${row.ticket}`}>
                    <td className="mono">{row.line}</td>
                    <td className="mono">{row.ticket || '—'}</td>
                    <td>{row.input?.pair ?? '—'}</td>
                    <td>
                      <span className={`import-status ${row.status}`}>
                        {row.status}
                      </span>
                    </td>
                    <td className="muted">{row.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}

        {error && <p className="form-error">{error}</p>}

        <div className="form-actions modal-actions">
          <button
            type="button"
            className="btn primary"
            disabled={saving || !preview || preview.newCount === 0}
            onClick={() => void handleImport()}
          >
            {saving
              ? 'Importing…'
              : `Import ${preview?.newCount ?? 0} trade${
                  (preview?.newCount ?? 0) === 1 ? '' : 's'
                }`}
          </button>
          <button
            type="button"
            className="btn ghost"
            onClick={onClose}
            disabled={saving}
          >
            Cancel
          </button>
        </div>
      </div>
    </div>
  )
}
