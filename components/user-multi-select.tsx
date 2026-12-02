'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Check, ChevronDown, Loader2, Search, X } from 'lucide-react'
import {
  getUsersForPicker,
  searchUsersForPicker,
  type UserPickerOption,
} from '@/app/actions/users'
import { cn } from '@/lib/utils'

/** Matches the server's USER_PICKER_LIMIT, to say when there are more matches */
const RESULT_LIMIT = 25

function userLabel(user: UserPickerOption) {
  return user.full_name?.trim() || user.email || user.phone || user.id
}

function userDetail(user: UserPickerOption) {
  return [user.email, user.phone].filter(Boolean).join(' · ')
}

function placeholderUser(id: string): UserPickerOption {
  return { id, full_name: null, email: null, phone: null }
}

/**
 * Searchable multi-select of customers. Posts the picked user ids as one
 * comma-separated form field, the format the promo code actions already read.
 */
export function UserMultiSelect({
  id,
  name,
  defaultUserIds = [],
  disabled = false,
}: {
  id?: string
  name: string
  defaultUserIds?: string[]
  disabled?: boolean
}) {
  const listId = useId()
  const [selected, setSelected] = useState<UserPickerOption[]>(() =>
    defaultUserIds.map(placeholderUser)
  )
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState('')
  const [results, setResults] = useState<UserPickerOption[]>([])
  const [loading, setLoading] = useState(false)
  const [active, setActive] = useState(0)
  const rootRef = useRef<HTMLDivElement>(null)
  const inputRef = useRef<HTMLInputElement>(null)
  const defaultKey = defaultUserIds.join(',')

  // Fill in names for users already assigned (edit form)
  useEffect(() => {
    const ids = defaultKey ? defaultKey.split(',') : []
    if (ids.length === 0) return
    let cancelled = false
    void getUsersForPicker(ids).then((rows) => {
      if (cancelled) return
      const byId = new Map(rows.map((row) => [row.id, row]))
      setSelected((current) => current.map((user) => byId.get(user.id) ?? user))
    })
    return () => {
      cancelled = true
    }
  }, [defaultKey])

  // Search as the admin types
  useEffect(() => {
    if (!open) return
    let cancelled = false
    const timer = setTimeout(
      () => {
        setLoading(true)
        searchUsersForPicker(query)
          .then((rows) => {
            if (cancelled) return
            setResults(rows)
            setActive(0)
          })
          .finally(() => {
            if (!cancelled) setLoading(false)
          })
      },
      query ? 250 : 0
    )
    return () => {
      cancelled = true
      clearTimeout(timer)
    }
  }, [open, query])

  // Close on a click outside, and let Escape close the list without also
  // closing the dialog around it (Radix listens on the document).
  useEffect(() => {
    if (!open) return
    const onPointerDown = (event: PointerEvent) => {
      if (!rootRef.current?.contains(event.target as Node)) setOpen(false)
    }
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      event.stopPropagation()
      setOpen(false)
    }
    document.addEventListener('pointerdown', onPointerDown)
    window.addEventListener('keydown', onKeyDown, true)
    return () => {
      document.removeEventListener('pointerdown', onPointerDown)
      window.removeEventListener('keydown', onKeyDown, true)
    }
  }, [open])

  const selectedIds = useMemo(() => new Set(selected.map((user) => user.id)), [selected])

  const toggle = (user: UserPickerOption) => {
    setSelected((current) =>
      current.some((row) => row.id === user.id)
        ? current.filter((row) => row.id !== user.id)
        : [...current, user]
    )
    inputRef.current?.focus()
  }

  const remove = (userId: string) => {
    setSelected((current) => current.filter((row) => row.id !== userId))
  }

  const onInputKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === 'ArrowDown') {
      event.preventDefault()
      setOpen(true)
      setActive((index) => Math.min(index + 1, Math.max(results.length - 1, 0)))
    } else if (event.key === 'ArrowUp') {
      event.preventDefault()
      setActive((index) => Math.max(index - 1, 0))
    } else if (event.key === 'Enter') {
      // Pick the highlighted user instead of submitting the form
      event.preventDefault()
      if (open && results[active]) toggle(results[active])
    } else if (event.key === 'Backspace' && !query && selected.length > 0) {
      remove(selected[selected.length - 1].id)
    }
  }

  return (
    <div ref={rootRef} className="space-y-2">
      <input type="hidden" name={name} value={selected.map((user) => user.id).join(', ')} />
      <div
        className={cn(
          'flex min-h-9 w-full flex-wrap items-center gap-1.5 rounded-md border border-input bg-white px-2 py-1.5 text-sm shadow-xs transition-[color,box-shadow]',
          open && 'border-ring ring-[3px] ring-ring/50',
          disabled && 'pointer-events-none opacity-50'
        )}
        onClick={() => {
          setOpen(true)
          inputRef.current?.focus()
        }}
      >
        {selected.map((user) => (
          <span
            key={user.id}
            className="inline-flex max-w-full items-center gap-1 rounded-md bg-secondary px-2 py-0.5 text-xs font-medium text-secondary-foreground"
            title={userDetail(user) || user.id}
          >
            <span className="max-w-[14rem] truncate">{userLabel(user)}</span>
            <button
              type="button"
              aria-label={`Remove ${userLabel(user)}`}
              className="rounded-sm opacity-60 hover:opacity-100"
              onClick={(event) => {
                event.stopPropagation()
                remove(user.id)
              }}
            >
              <X className="h-3 w-3" />
            </button>
          </span>
        ))}
        <div className="flex min-w-[12rem] flex-1 items-center gap-1.5 px-1">
          <Search className="h-4 w-4 shrink-0 text-muted-foreground" />
          <input
            ref={inputRef}
            id={id}
            role="combobox"
            aria-expanded={open}
            aria-controls={listId}
            aria-autocomplete="list"
            autoComplete="off"
            value={query}
            disabled={disabled}
            placeholder={selected.length > 0 ? 'Add more users' : 'Search by name, email or phone'}
            className="h-6 min-w-0 flex-1 bg-transparent outline-none placeholder:text-muted-foreground"
            onChange={(event) => {
              setQuery(event.target.value)
              setOpen(true)
            }}
            onFocus={() => setOpen(true)}
            onKeyDown={onInputKeyDown}
          />
          <ChevronDown
            className={cn(
              'h-4 w-4 shrink-0 opacity-50 transition-transform',
              open && 'rotate-180'
            )}
          />
        </div>
      </div>

      {open && (
        <div
          id={listId}
          role="listbox"
          aria-multiselectable="true"
          className="max-h-64 overflow-y-auto rounded-md border bg-popover p-1 text-popover-foreground shadow-md"
        >
          {loading && results.length === 0 ? (
            <div className="flex items-center gap-2 px-2 py-3 text-sm text-muted-foreground">
              <Loader2 className="h-4 w-4 animate-spin" />
              Searching...
            </div>
          ) : results.length === 0 ? (
            <div className="px-2 py-3 text-sm text-muted-foreground">
              {query ? `No users match "${query}".` : 'No users yet.'}
            </div>
          ) : (
            results.map((user, index) => {
              const isSelected = selectedIds.has(user.id)
              const detail = userDetail(user)
              return (
                <div
                  key={user.id}
                  role="option"
                  aria-selected={isSelected}
                  className={cn(
                    'flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm',
                    index === active && 'bg-accent text-accent-foreground'
                  )}
                  onMouseEnter={() => setActive(index)}
                  // Keep focus in the search box while picking
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => toggle(user)}
                >
                  <span
                    className={cn(
                      'flex h-4 w-4 shrink-0 items-center justify-center rounded-sm border border-primary',
                      isSelected ? 'bg-primary text-primary-foreground' : 'opacity-50'
                    )}
                  >
                    {isSelected && <Check className="h-3 w-3" />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className="block truncate font-medium">{userLabel(user)}</span>
                    {detail && (
                      <span
                        className={cn(
                          'block truncate text-xs',
                          index === active ? 'text-accent-foreground/85' : 'text-muted-foreground'
                        )}
                      >
                        {detail}
                      </span>
                    )}
                  </span>
                </div>
              )
            })
          )}
          {results.length >= RESULT_LIMIT && (
            <div className="px-2 py-1.5 text-xs text-muted-foreground">
              Showing the newest {RESULT_LIMIT} matches. Type more to narrow it down.
            </div>
          )}
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        {selected.length === 0
          ? 'No users picked yet.'
          : `${selected.length} user${selected.length === 1 ? '' : 's'} picked.`}
      </p>
    </div>
  )
}
