import { ArrowLeft, CircleAlert, X } from 'lucide-react'
import { useEffect, useId, useRef, useState, type ReactNode } from 'react'
import { useLocation, useNavigate } from 'react-router-dom'
import { UserError } from '../lib/types'

export const errorText = (e: unknown, fallback: string): string => {
  if (e instanceof UserError) return e.message
  const name = (e as { name?: string; inner?: { name?: string } } | null)?.inner?.name ?? (e as Error | null)?.name
  if (name === 'QuotaExceededError') return 'This device is out of storage space. Free some up, then try again.'
  console.error(e)
  return fallback
}

/** A modal on the native dialog element, which handles focus trapping and the Escape key. */
export function Dialog({ title, onClose, children }: { title: string; onClose: () => void; children: ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()
  useEffect(() => {
    const el = ref.current
    if (!el || el.open) return
    el.showModal()
    // showModal focuses the first button, so point it at the main field, or at the dialog itself.
    ;(el.querySelector<HTMLElement>('[data-autofocus]') ?? el).focus()
  }, [])
  return (
    <dialog
      ref={ref}
      tabIndex={-1}
      aria-labelledby={titleId}
      onCancel={(e) => {
        e.preventDefault()
        onClose()
      }}
      onMouseDown={(e) => e.target === e.currentTarget && onClose()}
      className="mx-auto mt-auto mb-0 max-h-[92dvh] w-full max-w-lg overflow-y-auto rounded-t-3xl bg-surface p-0 text-ink outline-none sm:my-auto sm:rounded-3xl"
    >
      <div className="p-5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
        <div className="mb-3 flex items-start justify-between gap-3">
          <h2 id={titleId} className="pt-1.5 text-xl font-bold">
            {title}
          </h2>
          <button type="button" className="icon-btn -mr-2" onClick={onClose} aria-label="Close">
            <X size={22} />
          </button>
        </div>
        {children}
      </div>
    </dialog>
  )
}

export function ConfirmDialog(props: {
  title: string
  children: ReactNode
  confirmLabel: string
  onConfirm: () => Promise<void> | void
  onClose: () => void
  disabled?: boolean
}) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  return (
    <Dialog title={props.title} onClose={props.onClose}>
      <div className="space-y-3 text-base">{props.children}</div>
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="mt-5 grid grid-cols-2 gap-3">
        <button type="button" className="btn-quiet" onClick={props.onClose}>
          Cancel
        </button>
        <button
          type="button"
          className="btn-danger"
          disabled={busy || props.disabled}
          onClick={async () => {
            setBusy(true)
            setError('')
            try {
              await props.onConfirm()
            } catch (e) {
              setError(errorText(e, 'That did not work. Nothing was changed. Try again.'))
              setBusy(false)
            }
          }}
        >
          {props.confirmLabel}
        </button>
      </div>
    </Dialog>
  )
}

export function ErrorNote({ children, id }: { children: ReactNode; id?: string }) {
  return (
    <p id={id} role="alert" className="mt-1.5 flex items-start gap-1.5 text-sm font-medium text-danger">
      <CircleAlert size={16} className="mt-0.5 shrink-0" aria-hidden />
      <span>{children}</span>
    </p>
  )
}

export function Segmented<T extends string>(props: {
  label: string
  value: T
  options: readonly (readonly [T, string])[]
  onChange: (v: T) => void
}) {
  return (
    <div role="group" aria-label={props.label} className="flex rounded-xl bg-sunken p-1">
      {props.options.map(([value, text]) => (
        <button
          key={value}
          type="button"
          aria-pressed={value === props.value}
          onClick={() => props.onChange(value)}
          className="min-h-10 min-w-0 flex-1 rounded-lg px-1.5 text-[15px] font-semibold text-muted aria-pressed:bg-surface aria-pressed:text-ink"
        >
          {text}
        </button>
      ))}
    </div>
  )
}

export function PageHeader({ title, back, action }: { title: string; back?: string; action?: ReactNode }) {
  const goBack = useGoBack(back ?? '/')
  return (
    <header className="mb-4 flex min-h-12 items-center gap-1">
      {back && (
        <button type="button" className="icon-btn -ml-2" onClick={goBack} aria-label="Back">
          <ArrowLeft size={24} />
        </button>
      )}
      <h1 className="min-w-0 flex-1 text-2xl font-bold">{title}</h1>
      {action}
    </header>
  )
}

/** Goes to the previous screen, or to `fallback` when this screen was opened directly. */
export function useGoBack(fallback: string) {
  const navigate = useNavigate()
  const { key } = useLocation()
  return () => (key === 'default' ? navigate(fallback, { replace: true }) : navigate(-1))
}

export function EmptyState({ title, children, action }: { title: string; children: ReactNode; action?: ReactNode }) {
  return (
    <div className="card flex flex-col items-start gap-2 py-7">
      <h2 className="text-lg font-bold">{title}</h2>
      <p className="max-w-prose text-muted">{children}</p>
      {action && <div className="mt-2 flex flex-wrap gap-3">{action}</div>}
    </div>
  )
}

export const Loading = ({ className = 'h-40' }: { className?: string }) => (
  <div role="status" aria-label="Loading" className={`animate-pulse rounded-2xl bg-sunken ${className}`} />
)

export const plural = (n: number, one: string, many = `${one}s`) => `${n.toLocaleString('en-IN')} ${n === 1 ? one : many}`
