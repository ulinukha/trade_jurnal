import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'
import { createPortal } from 'react-dom'

export type SelectMenuOption = {
  value: string
  label: string
}

type SelectMenuProps = {
  value: string
  options: SelectMenuOption[]
  onChange: (value: string) => void
  ariaLabel: string
  className?: string
  disabled?: boolean
}

type ListBox = {
  top?: number
  bottom?: number
  left: number
  width: number
  maxHeight: number
}

export function SelectMenu({
  value,
  options,
  onChange,
  ariaLabel,
  className,
  disabled,
}: SelectMenuProps) {
  const [open, setOpen] = useState(false)
  const [box, setBox] = useState<ListBox | null>(null)
  const rootRef = useRef<HTMLDivElement>(null)
  const triggerRef = useRef<HTMLButtonElement>(null)
  const listRef = useRef<HTMLUListElement>(null)
  const alignedRef = useRef(false)
  const listId = useId()
  const selected = options.find((option) => option.value === value)

  useLayoutEffect(() => {
    if (!open) {
      setBox(null)
      return
    }

    function updateBox(event?: Event) {
      if (event && listRef.current?.contains(event.target as Node)) return
      const rect = triggerRef.current?.getBoundingClientRect()
      if (!rect) return
      const gap = 6
      const spaceBelow = window.innerHeight - rect.bottom - gap - 12
      const spaceAbove = rect.top - gap - 12
      const openUp = spaceBelow < 180 && spaceAbove > spaceBelow
      const maxHeight = Math.max(160, Math.min(380, openUp ? spaceAbove : spaceBelow))
      const viewportPad = 12
      const minListWidth =
        window.innerWidth <= 800
          ? Math.min(280, window.innerWidth - viewportPad * 2)
          : rect.width
      const width = Math.min(
        Math.max(rect.width, minListWidth),
        window.innerWidth - viewportPad * 2,
      )
      const left = Math.min(
        Math.max(viewportPad, rect.left),
        window.innerWidth - viewportPad - width,
      )
      setBox({
        top: openUp ? undefined : rect.bottom + gap,
        bottom: openUp ? window.innerHeight - rect.top + gap : undefined,
        left,
        width,
        maxHeight,
      })
    }

    updateBox()
    window.addEventListener('resize', updateBox)
    window.addEventListener('scroll', updateBox, true)
    return () => {
      window.removeEventListener('resize', updateBox)
      window.removeEventListener('scroll', updateBox, true)
    }
  }, [open])

  useEffect(() => {
    if (!open) return

    function handlePointer(event: MouseEvent) {
      const target = event.target as Node
      if (rootRef.current?.contains(target) || listRef.current?.contains(target)) {
        return
      }
      setOpen(false)
    }

    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(false)
    }

    document.addEventListener('mousedown', handlePointer)
    document.addEventListener('keydown', handleKey)
    return () => {
      document.removeEventListener('mousedown', handlePointer)
      document.removeEventListener('keydown', handleKey)
    }
  }, [open])

  useEffect(() => {
    if (!open) {
      alignedRef.current = false
      return
    }
    if (!box || alignedRef.current) return
    const list = listRef.current
    const active = list?.querySelector<HTMLElement>('.select-menu-option.active')
    if (!list || !active) return
    alignedRef.current = true
    const listRect = list.getBoundingClientRect()
    const activeRect = active.getBoundingClientRect()
    if (activeRect.top < listRect.top) {
      list.scrollTop -= listRect.top - activeRect.top
    } else if (activeRect.bottom > listRect.bottom) {
      list.scrollTop += activeRect.bottom - listRect.bottom
    }
  }, [open, box])

  return (
    <div
      className={className ? `select-menu ${className}` : 'select-menu'}
      ref={rootRef}
    >
      <button
        ref={triggerRef}
        type="button"
        className="select-menu-trigger"
        aria-label={ariaLabel}
        aria-haspopup="listbox"
        aria-expanded={open}
        aria-controls={listId}
        disabled={disabled}
        onClick={() => setOpen((current) => !current)}
      >
        <span>{selected?.label ?? value}</span>
      </button>
      {open &&
        box &&
        createPortal(
          <ul
            ref={listRef}
            className="select-menu-list"
            id={listId}
            role="listbox"
            style={{
              top: box.top,
              bottom: box.bottom,
              left: box.left,
              width: box.width,
              maxHeight: box.maxHeight,
            }}
          >
            {options.map((option) => {
              const active = option.value === value
              return (
                <li key={option.value}>
                  <button
                    type="button"
                    role="option"
                    aria-selected={active}
                    className={
                      active ? 'select-menu-option active' : 'select-menu-option'
                    }
                    onClick={() => {
                      onChange(option.value)
                      setOpen(false)
                    }}
                  >
                    {option.label}
                  </button>
                </li>
              )
            })}
          </ul>,
          document.body,
        )}
    </div>
  )
}
