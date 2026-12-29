import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { repo, type RestoreMode } from '../db/repo'
import type { Backup } from '../lib/backup'
import { whileBusy } from '../lib/busy'
import { formatWhen } from '../lib/dates'
import { useToast } from './toast'
import { Dialog, ErrorNote, errorText, plural } from './ui'

/** Lets the user add a backup to this device's data or replace the data with it. */
export function RestoreDialog(props: { backup: Backup; onClose: () => void }) {
  const { backup, onClose } = props
  const current = useLiveQuery(async () => ({ count: (await repo.listExpenses()).length, isEmpty: await repo.isEmpty() }))
  const currentCount = current?.count ?? 0
  // With nothing on this device there is nothing to choose: load the whole backup.
  const isEmpty = current?.isEmpty ?? false
  const toast = useToast()
  const [choice, setChoice] = useState<RestoreMode>('merge')
  const mode = isEmpty ? 'replace' : choice
  const [agreed, setAgreed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const replacing = mode === 'replace' && !isEmpty

  const options: [RestoreMode, string, string][] = [
    [
      'merge',
      'Add to what is here',
      'Keeps everything on this device and adds what is missing. If an expense is in both, the one edited last is kept. Your settings stay the same.',
    ],
    [
      'replace',
      'Replace everything',
      `Erases ${plural(currentCount, 'expense')} on this device, then loads the backup and its settings.`,
    ],
  ]

  return (
    <Dialog title="Restore this backup?" onClose={onClose}>
      <p>
        Made {formatWhen(backup.exportedAt)}. It has {plural(backup.expenses.length, 'expense')} and{' '}
        {plural(backup.topics.length, 'topic')}.
      </p>
      {!isEmpty && (
      <div className="mt-4 space-y-2">
        {options.map(([value, title, text]) => (
          <label key={value} className="flex gap-3 rounded-xl border border-line p-3 has-checked:border-accent has-checked:ring-1 has-checked:ring-accent">
            <input
              type="radio"
              name="restore-mode"
              className="mt-0.5 size-5 shrink-0 accent-accent"
              checked={mode === value}
              onChange={() => setChoice(value)}
            />
            <span>
              <span className="block font-semibold">{title}</span>
              <span className="text-[15px] text-muted">{text}</span>
            </span>
          </label>
        ))}
      </div>
      )}
      {replacing && currentCount > 0 && (
        <label className="mt-3 flex min-h-11 items-center gap-3 font-medium">
          <input type="checkbox" className="size-5 shrink-0 accent-accent" checked={agreed} onChange={(e) => setAgreed(e.target.checked)} />
          I understand the expenses on this device will be erased
        </label>
      )}
      {error && <ErrorNote>{error}</ErrorNote>}
      <div className="mt-5 grid grid-cols-2 gap-3">
        <button type="button" className="btn-quiet" onClick={onClose}>
          Cancel
        </button>
        <button
          type="button"
          className={replacing ? 'btn-danger' : 'btn-primary'}
          disabled={!current || busy || (replacing && currentCount > 0 && !agreed)}
          onClick={async () => {
            setBusy(true)
            setError('')
            try {
              const r = await whileBusy(() => repo.restoreBackup(backup, mode))
              toast({
                text: mode === 'replace'
                  ? `Restored ${plural(r.expensesAdded, 'expense')}`
                  : [
                      `${plural(r.expensesAdded, 'expense')} added`,
                      r.expensesUpdated && `${r.expensesUpdated} updated`,
                      r.expensesUnchanged && `${r.expensesUnchanged} already here`,
                    ]
                      .filter(Boolean)
                      .join(', '),
              })
              onClose()
            } catch (e) {
              setError(errorText(e, 'The restore failed and nothing was changed. Try again.'))
              setBusy(false)
            }
          }}
        >
          {isEmpty ? 'Restore' : replacing ? 'Replace' : 'Add'}
        </button>
      </div>
    </Dialog>
  )
}
