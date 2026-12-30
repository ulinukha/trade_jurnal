import { useCallback, useEffect, useMemo, useState } from 'react'
import { ChallengePage } from './components/ChallengePage'
import { ChronoHeatmap } from './components/ChronoHeatmap'
import { DailyLimits } from './components/DailyLimits'
import { DayDetailModal } from './components/DayDetailModal'
import { SideNav, type TabId } from './components/SideNav'
import { ImportCsvModal } from './components/ImportCsvModal'
import { InitialEquitySetup } from './components/InitialEquitySetup'
import { MonthCalendar } from './components/MonthCalendar'
import { PairBar } from './components/PairBar'
import { SummaryCards } from './components/SummaryCards'
import { TradeDetailModal } from './components/TradeDetailModal'
import { TradeDialog } from './components/TradeDialog'
import { TradeHistory } from './components/TradeHistory'
import { firestoreLoadHint } from './lib/firebaseError'
import { isFirebaseConfigured } from './lib/firebase'
import {
  getSettings,
  saveChallengeChecks,
  saveCurrency,
  saveInitialEquity,
} from './services/journal'
import {
  deleteTrade,
  getAllTrades,
  importTrades,
  saveTrade,
} from './services/trades'
import {
  addWithdrawal,
  deleteWithdrawal,
  getAllWithdrawals,
} from './services/withdrawals'
import { PRESET_PAIRS } from './types/journal'
import type {
  AppCurrency,
  Trade,
  TradeInput,
  Withdrawal,
  WithdrawalInput,
} from './types/journal'
import { CurrencyProvider } from './context/CurrencyContext'
import { tradesForDate, tradesToDailyEntries } from './utils/aggregate'
import { calcPreviousClose } from './utils/calc'
import {
  CHALLENGE_CHECKS_VERSION,
  migrateChallengeChecks,
} from './utils/challenge'
import { todayStr } from './utils/date'
import './App.css'

function monthFromDate(date: string) {
  return date.slice(0, 7)
}

const CHALLENGE_CHECKS_KEY = 'fikz-challenge-checks'
const CHALLENGE_CHECKS_VERSION_KEY = 'fikz-challenge-checks-version'

function readLocalChallengeChecks(): Record<string, boolean> {
  try {
    const raw = localStorage.getItem(CHALLENGE_CHECKS_KEY)
    if (!raw) return {}
    const parsed = JSON.parse(raw) as Record<string, unknown>
    const checks: Record<string, boolean> = {}
    for (const [date, value] of Object.entries(parsed)) {
      if (typeof value === 'boolean') checks[date] = value
    }
    const version = Number(localStorage.getItem(CHALLENGE_CHECKS_VERSION_KEY) ?? 1)
    const migrated = migrateChallengeChecks(checks, version)
    if (migrated.migrated) {
      localStorage.setItem(CHALLENGE_CHECKS_KEY, JSON.stringify(migrated.checks))
      localStorage.setItem(
        CHALLENGE_CHECKS_VERSION_KEY,
        String(CHALLENGE_CHECKS_VERSION),
      )
    }
    return migrated.checks
  } catch {
    return {}
  }
}

function persistLocalChallengeChecks(checks: Record<string, boolean>) {
  localStorage.setItem(CHALLENGE_CHECKS_KEY, JSON.stringify(checks))
  localStorage.setItem(
    CHALLENGE_CHECKS_VERSION_KEY,
    String(CHALLENGE_CHECKS_VERSION),
  )
}

export default function App() {
  const [selectedDate, setSelectedDate] = useState(todayStr)
  const [monthValue, setMonthValue] = useState(monthFromDate(todayStr()))
  const [trades, setTrades] = useState<Trade[]>([])
  const [allWithdrawals, setAllWithdrawals] = useState<Withdrawal[]>([])
  const [editingTrade, setEditingTrade] = useState<Trade | null>(null)
  const [viewingTrade, setViewingTrade] = useState<Trade | null>(null)
  const [formOpen, setFormOpen] = useState(false)
  const [importOpen, setImportOpen] = useState(false)
  const [prefillPair, setPrefillPair] = useState('')
  const [pairFilter, setPairFilter] = useState('all')
  const [initialEquity, setInitialEquity] = useState<number | null>(null)
  const [currency, setCurrency] = useState<AppCurrency>('USD')
  const [challengeChecks, setChallengeChecks] = useState<Record<string, boolean>>(
    () => readLocalChallengeChecks(),
  )
  const [challengeSave, setChallengeSave] = useState<
    'idle' | 'saving' | 'saved' | 'error'
  >('idle')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [detailOpen, setDetailOpen] = useState(false)
  const [tab, setTab] = useState<TabId>(() => {
    const saved = localStorage.getItem('fikz-tab')
    return saved === 'chrono' || saved === 'challenge' ? saved : 'logging'
  })
  const [navOpen, setNavOpen] = useState(() => {
    if (typeof window !== 'undefined' && window.innerWidth <= 800) return false
    return localStorage.getItem('fikz-nav') !== '0'
  })

  const filteredTrades = useMemo(
    () =>
      pairFilter === 'all'
        ? trades
        : trades.filter((t) => t.pair === pairFilter),
    [trades, pairFilter],
  )

  const allEntries = useMemo(
    () => tradesToDailyEntries(trades, initialEquity, allWithdrawals),
    [trades, initialEquity, allWithdrawals],
  )
  const calendarEntries = useMemo(
    () => tradesToDailyEntries(filteredTrades, initialEquity, allWithdrawals),
    [filteredTrades, initialEquity, allWithdrawals],
  )
  const monthEntries = useMemo(
    () => allEntries.filter((e) => e.date.startsWith(monthValue)),
    [allEntries, monthValue],
  )
  const calendarMonthEntries = useMemo(
    () => calendarEntries.filter((e) => e.date.startsWith(monthValue)),
    [calendarEntries, monthValue],
  )
  const monthWithdrawals = useMemo(
    () => allWithdrawals.filter((w) => w.date.startsWith(monthValue)),
    [allWithdrawals, monthValue],
  )
  const selectedEntry = allEntries.find((e) => e.date === selectedDate) ?? null
  const todayEntry = allEntries.find((e) => e.date === todayStr()) ?? null
  const previousClose =
    initialEquity === null
      ? null
      : calcPreviousClose(
          initialEquity,
          allEntries,
          allWithdrawals,
          selectedDate,
        )
  const dayTrades = useMemo(
    () => tradesForDate(trades, selectedDate),
    [trades, selectedDate],
  )
  const pairs = useMemo(() => {
    const presets = new Set<string>(PRESET_PAIRS)
    return [
      ...PRESET_PAIRS,
      ...new Set(trades.map((t) => t.pair).filter((p) => !presets.has(p))),
    ]
  }, [trades])

  const loadData = useCallback(async () => {
    if (!isFirebaseConfigured) {
      setLoading(false)
      setError(
        'Firebase is not configured. Copy .env.example to .env and add your project credentials.',
      )
      return
    }

    setError('')
    try {
      const [settingsRes, tradesRes, withdrawalsRes] = await Promise.allSettled([
        getSettings(),
        getAllTrades(),
        getAllWithdrawals(),
      ])

      if (settingsRes.status === 'fulfilled') {
        setInitialEquity(settingsRes.value?.initialEquity ?? null)
        setCurrency(settingsRes.value?.currency ?? 'USD')
        if (settingsRes.value?.challengeChecks) {
          const remote = migrateChallengeChecks(
            settingsRes.value.challengeChecks,
            settingsRes.value.challengeChecksVersion ?? 1,
          )
          setChallengeChecks((current) => {
            const next = {
              ...current,
              ...remote.checks,
            }
            persistLocalChallengeChecks(next)
            return next
          })
          if (remote.migrated) {
            void saveChallengeChecks(remote.checks, CHALLENGE_CHECKS_VERSION)
          }
        }
      }
      if (tradesRes.status === 'fulfilled') {
        setTrades(tradesRes.value)
        setEditingTrade((current) =>
          current
            ? (tradesRes.value.find((t) => t.id === current.id) ?? null)
            : null,
        )
      }
      if (withdrawalsRes.status === 'fulfilled') {
        setAllWithdrawals(withdrawalsRes.value)
      }

      const failed = [settingsRes, tradesRes, withdrawalsRes].find(
        (r) => r.status === 'rejected',
      )
      if (failed && failed.status === 'rejected') {
        setError(firestoreLoadHint(failed.reason))
      }
    } catch (err) {
      console.error(err)
      setError(firestoreLoadHint(err))
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    void loadData()
  }, [loadData])

  function handleDateChange(date: string) {
    setSelectedDate(date)
    setMonthValue(monthFromDate(date))
  }

  function handleCalendarSelect(date: string) {
    handleDateChange(date)
    setDetailOpen(true)
  }

  function handleMonthChange(month: string) {
    setMonthValue(month)
    setDetailOpen(false)
    if (!selectedDate.startsWith(month)) {
      setSelectedDate(`${month}-01`)
    }
  }

  function openNewTrade(pair?: string) {
    setEditingTrade(null)
    setPrefillPair(pair ?? '')
    setFormOpen(true)
    setDetailOpen(false)
  }

  function handleViewTrade(trade: Trade) {
    setSelectedDate(trade.date)
    setMonthValue(monthFromDate(trade.date))
    setViewingTrade(trade)
    setDetailOpen(false)
  }

  function handleEditTrade(trade: Trade) {
    setSelectedDate(trade.date)
    setMonthValue(monthFromDate(trade.date))
    setEditingTrade(trade)
    setPrefillPair('')
    setViewingTrade(null)
    setFormOpen(true)
    setDetailOpen(false)
  }

  const handleCurrencyChange = useCallback(async (next: AppCurrency) => {
    setCurrency((prev) => {
      void (async () => {
        try {
          await saveCurrency(next)
        } catch (err) {
          console.error(err)
          setCurrency(prev)
          setError(firestoreLoadHint(err) || 'Failed to save currency.')
        }
      })()
      return next
    })
    setError('')
  }, [])

  async function handleSaveInitialEquity(value: number) {
    setSaving(true)
    setError('')
    try {
      await saveInitialEquity(value)
      setInitialEquity(value)
    } catch (err) {
      console.error(err)
      setError(firestoreLoadHint(err) || 'Failed to save starting capital.')
    } finally {
      setSaving(false)
    }
  }

  async function handleAddWithdraw(input: WithdrawalInput) {
    setSaving(true)
    setError('')
    try {
      await addWithdrawal(input)
      await loadData()
    } catch (err) {
      console.error(err)
      setError(firestoreLoadHint(err))
      throw err
    } finally {
      setSaving(false)
    }
  }

  async function handleDeleteWithdraw(id: string) {
    setSaving(true)
    setError('')
    try {
      await deleteWithdrawal(id)
      await loadData()
    } catch (err) {
      console.error(err)
      setError(firestoreLoadHint(err))
    } finally {
      setSaving(false)
    }
  }

  async function handleSave(input: TradeInput, imageFile: File | null) {
    setSaving(true)
    setError('')
    try {
      await saveTrade(input, imageFile, editingTrade)
      setSelectedDate(input.date)
      setMonthValue(monthFromDate(input.date))
      setEditingTrade(null)
      setFormOpen(false)
      await loadData()
    } catch (err) {
      console.error(err)
      setError(err instanceof Error ? err.message : 'Failed to save trade.')
    } finally {
      setSaving(false)
    }
  }

  async function handleImportCsv(inputs: TradeInput[]) {
    setSaving(true)
    setError('')
    try {
      await importTrades(inputs)
      const latest = [...inputs].sort((a, b) => b.date.localeCompare(a.date))[0]
      if (latest) {
        setSelectedDate(latest.date)
        setMonthValue(monthFromDate(latest.date))
      }
      setImportOpen(false)
      await loadData()
    } catch (err) {
      console.error(err)
      const message =
        err instanceof Error ? err.message : 'Failed to import CSV.'
      setError(message)
      throw err instanceof Error ? err : new Error(message)
    } finally {
      setSaving(false)
    }
  }

  async function handleDelete(trade: Trade) {
    setSaving(true)
    setError('')
    try {
      await deleteTrade(trade)
      setEditingTrade(null)
      setFormOpen(false)
      await loadData()
    } catch (err) {
      console.error(err)
      setError('Failed to delete trade.')
    } finally {
      setSaving(false)
    }
  }

  const detailWithdrawals = allWithdrawals.filter((w) => w.date === selectedDate)

  const handleChallengeCheck = useCallback(
    async (date: string, checked: boolean) => {
      const nextChecks = { ...challengeChecks, [date]: checked }
      setChallengeChecks(nextChecks)
      persistLocalChallengeChecks(nextChecks)
      setChallengeSave('saving')
      setError('')
      try {
        if (isFirebaseConfigured) {
          await saveChallengeChecks(nextChecks, CHALLENGE_CHECKS_VERSION)
        }
        setChallengeSave('saved')
      } catch (err) {
        console.error(err)
        setChallengeSave('error')
        setError(firestoreLoadHint(err) || 'Failed to save challenge checklist.')
      }
    },
    [challengeChecks],
  )

  function handleTab(next: TabId) {
    setTab(next)
    localStorage.setItem('fikz-tab', next)
    if (window.innerWidth <= 800) setNavOpen(false)
  }

  function handleNavToggle() {
    setNavOpen((open) => {
      const next = !open
      if (window.innerWidth > 800) {
        localStorage.setItem('fikz-nav', next ? '1' : '0')
      }
      return next
    })
  }

  return (
    <div className="shell">
      <SideNav
        open={navOpen}
        tab={tab}
        onToggle={handleNavToggle}
        onTab={handleTab}
      />
      <div className="shell-main">
        {tab === 'chrono' ? (
          <ChronoHeatmap />
        ) : tab === 'challenge' ? (
          <ChallengePage
            loading={loading}
            error={error}
            initialEquity={initialEquity}
            trades={trades}
            withdrawals={allWithdrawals}
            currency={currency}
            checks={challengeChecks}
            saveState={challengeSave}
            onCheck={handleChallengeCheck}
          />
        ) : (
    <div className="app">
      <header className="hero">
        <div className="brand-row">
          <img className="brand-logo" src="/favicon.svg" alt="" />
          <div>
            <p className="brand">Fikz Tracker</p>
            <h1>Account & portfolio overview</h1>
          </div>
        </div>
      </header>

      {error && <p className="banner error">{error}</p>}
      {loading && <p className="banner">Loading data…</p>}

      {!loading && (
        <CurrencyProvider currency={currency} onChange={handleCurrencyChange}>
          <InitialEquitySetup
            initialEquity={initialEquity}
            withdrawals={allWithdrawals}
            saving={saving}
            onSave={handleSaveInitialEquity}
            onAddWithdraw={handleAddWithdraw}
            onDeleteWithdraw={handleDeleteWithdraw}
          />

          <SummaryCards
            monthEntries={monthEntries}
            allEntries={allEntries}
            selectedEntry={selectedEntry}
            todayEntry={todayEntry}
            initialEquity={initialEquity}
            withdrawals={allWithdrawals}
          />

          <PairBar
            trades={trades}
            onAddTrade={openNewTrade}
            onImportCsv={() => setImportOpen(true)}
          />

          <div className="dashboard">
            <div className="history-stack">
              <DailyLimits
                selectedDate={selectedDate}
                previousClose={previousClose}
                dayProfit={selectedEntry?.dailyProfit ?? 0}
              />
              <TradeHistory
                trades={filteredTrades}
                selectedDate={selectedDate}
                selectedTradeId={viewingTrade?.id ?? editingTrade?.id}
                onSelect={handleViewTrade}
                onAdd={() => openNewTrade()}
              />
            </div>
            <MonthCalendar
              monthValue={monthValue}
              entries={calendarMonthEntries}
              withdrawals={monthWithdrawals}
              selectedDate={selectedDate}
              pairs={pairs}
              pairFilter={pairFilter}
              onPairFilter={setPairFilter}
              onSelectDate={handleCalendarSelect}
              onMonthChange={handleMonthChange}
            />
          </div>

          {viewingTrade && (
            <TradeDetailModal
              trade={viewingTrade}
              onClose={() => setViewingTrade(null)}
              onEdit={handleEditTrade}
            />
          )}

          <ImportCsvModal
            open={importOpen}
            trades={trades}
            hasInitialEquity={initialEquity !== null}
            saving={saving}
            onImport={handleImportCsv}
            onClose={() => setImportOpen(false)}
          />

          <TradeDialog
            open={formOpen}
            selectedDate={selectedDate}
            existing={editingTrade}
            prefillPair={prefillPair}
            hasInitialEquity={initialEquity !== null}
            saving={saving}
            onSave={handleSave}
            onDelete={handleDelete}
            onSelectDate={handleDateChange}
            onClose={() => {
              setFormOpen(false)
              setEditingTrade(null)
            }}
          />

          {detailOpen && (
            <DayDetailModal
              date={selectedDate}
              entry={selectedEntry}
              trades={dayTrades}
              dayWithdrawals={detailWithdrawals}
              dayEquity={
                selectedEntry?.startingEquity ?? initialEquity
              }
              onClose={() => setDetailOpen(false)}
              onAdd={() => openNewTrade()}
              onEditTrade={handleViewTrade}
            />
          )}
        </CurrencyProvider>
      )}
    </div>
        )}
      </div>
    </div>
  )
}
