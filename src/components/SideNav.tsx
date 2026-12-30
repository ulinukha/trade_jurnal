type TabId = 'logging' | 'chrono' | 'challenge'

type SideNavProps = {
  open: boolean
  tab: TabId
  onToggle: () => void
  onTab: (tab: TabId) => void
}

function LoggingIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <rect x="5" y="3.5" width="14" height="17" rx="2.4" />
      <path d="M8.2 8h7.6M8.2 12h7.6M8.2 16h4.8" />
    </svg>
  )
}

function ChronoIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <circle cx="12" cy="12" r="8.2" />
      <path d="M12 7.6v4.7l3.1 1.9" />
    </svg>
  )
}

function ChallengeIcon() {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      <path d="M8 4.5h8.2A1.8 1.8 0 0 1 18 6.3v13.2l-6-2.6-6 2.6V6.3A1.8 1.8 0 0 1 7.8 4.5H8Z" />
      <path d="m9.2 11.1 1.8 1.8 3.8-4" />
    </svg>
  )
}

function MenuIcon({ open }: { open: boolean }) {
  return (
    <svg viewBox="0 0 24 24" aria-hidden="true">
      {open ? (
        <path d="M7 7l10 10M17 7 7 17" />
      ) : (
        <path d="M5 7h14M5 12h14M5 17h14" />
      )}
    </svg>
  )
}

export function SideNav({ open, tab, onToggle, onTab }: SideNavProps) {
  return (
    <>
      <button
        type="button"
        className="side-nav-burger"
        onClick={onToggle}
        aria-expanded={open}
        aria-label={open ? 'Tutup menu' : 'Buka menu'}
      >
        <MenuIcon open={open} />
      </button>
      {open && (
        <button
          type="button"
          className="side-nav-backdrop"
          aria-label="Tutup menu"
          onClick={onToggle}
        />
      )}
      <aside className={open ? 'side-nav open' : 'side-nav'}>
        <div className="side-nav-brand">
          <span className="side-nav-logo" aria-hidden="true">
            <span className="side-nav-logo-dot" />
          </span>
          <span className="side-nav-brand-text">
            <strong>Fikz</strong>
            <em>Tracker</em>
          </span>
        </div>
        <button
          type="button"
          className="side-nav-toggle"
          onClick={onToggle}
          aria-expanded={open}
          aria-label={open ? 'Tutup menu' : 'Buka menu'}
        >
          <svg viewBox="0 0 24 24" aria-hidden="true">
            {open ? (
              <path d="M14.5 6.5 9 12l5.5 5.5" />
            ) : (
              <path d="M9.5 6.5 15 12l-5.5 5.5" />
            )}
          </svg>
        </button>
        <nav className="side-nav-list">
          <button
            type="button"
            className={tab === 'logging' ? 'side-nav-item active' : 'side-nav-item'}
            onClick={() => onTab('logging')}
          >
            <span className="side-nav-icon">
              <LoggingIcon />
            </span>
            <span className="side-nav-label">Logging</span>
          </button>
          <button
            type="button"
            className={tab === 'chrono' ? 'side-nav-item active' : 'side-nav-item'}
            onClick={() => onTab('chrono')}
          >
            <span className="side-nav-icon">
              <ChronoIcon />
            </span>
            <span className="side-nav-label">Chrono</span>
          </button>
          <button
            type="button"
            className={
              tab === 'challenge' ? 'side-nav-item active' : 'side-nav-item'
            }
            onClick={() => onTab('challenge')}
          >
            <span className="side-nav-icon">
              <ChallengeIcon />
            </span>
            <span className="side-nav-label">Challenge</span>
          </button>
        </nav>
      </aside>
    </>
  )
}

export type { TabId }
