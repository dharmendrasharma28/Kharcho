import { ChevronRight, Download, FileSpreadsheet, Plus, Smartphone, Tags, Trash2, TriangleAlert, Upload, X } from 'lucide-react'
import { useEffect, useRef, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { useToast } from '../components/toast'
import { ConfirmDialog, Dialog, ErrorNote, errorText, PageHeader, plural, Segmented } from '../components/ui'
import { repo, type RestoreMode } from '../db/repo'
import { useAppData, useExpenses } from '../hooks/data'
import { parseBackup, type Backup } from '../lib/backup'
import { exportBackupFile, exportCsv } from '../lib/exports'
import { requestPersistentStorage } from '../lib/files'
import { CURRENCIES } from '../lib/money'
import { sortExpenses } from '../lib/reports'
import { DEFAULT_PAYMENT_MODES, type ThemeMode, type WeekStart } from '../lib/types'
import { LIMITS } from '../lib/validation'

const DAY = 86_400_000
const formatWhen = (iso: string) =>
  new Date(iso).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section className="card">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      {children}
    </section>
  )
}

export function SettingsScreen() {
  const { settings, topicsById } = useAppData()
  const expenses = useExpenses()
  const toast = useToast()
  const [backup, setBackup] = useState<Backup | null>(null)
  const [fileError, setFileError] = useState('')
  const [erasing, setErasing] = useState(false)
  const [newMode, setNewMode] = useState('')
  const [modeError, setModeError] = useState('')
  const [now] = useState(() => Date.now())
  const [persisted, setPersisted] = useState<boolean | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)

  useEffect(() => {
    void navigator.storage?.persisted?.().then(setPersisted)
  }, [])

  const count = expenses?.length ?? 0
  const last = settings.lastBackupAt
  const changed = last ? (expenses ?? []).filter((e) => e.updatedAt > last).length : count
  const stale = count > 0 && (!last || (changed > 0 && now - Date.parse(last) > 7 * DAY))

  const save = async (patch: Parameters<typeof repo.updateSettings>[0]) => {
    try {
      await repo.updateSettings(patch)
    } catch (e) {
      toast({ text: errorText(e, 'The setting was not saved. Try again.') })
    }
  }
  const run = async (job: () => Promise<boolean>, done: string, failed: string) => {
    try {
      if (await job()) toast({ text: done })
    } catch (e) {
      toast({ text: errorText(e, failed) })
    }
  }

  return (
    <div className="max-w-2xl space-y-4">
      <PageHeader title="Settings" />

      <Section title="Backup and export">
        <div className={`mb-4 rounded-xl p-3 ${stale ? 'bg-gold text-on-gold' : 'bg-sunken'}`}>
          <p className="flex items-start gap-2 font-semibold">
            {stale && <TriangleAlert size={20} className="mt-0.5 shrink-0" aria-hidden />}
            <span data-testid="backup-status">
              {last ? `Last backup file created ${formatWhen(last)}` : 'No backup file created on this device yet'}
            </span>
          </p>
          {count > 0 && changed > 0 && (
            <p className="mt-0.5 text-[15px]">
              {plural(changed, 'expense')} {last ? 'added or edited since then.' : 'not backed up.'}
            </p>
          )}
        </div>
        <p className="mb-4 text-[15px] text-muted">
          Your data lives only in this browser on this device. It does not sync, and it is lost if you clear site data,
          remove the app or lose the phone. Keep a backup file somewhere else, such as your email or a computer.
        </p>
        <div className="grid gap-2 sm:grid-cols-2">
          <button
            type="button"
            className="btn-primary sm:col-span-2"
            onClick={() => run(exportBackupFile, 'Backup file created. Keep it somewhere safe.', 'The backup was not created. Try again.')}
          >
            <Download size={20} aria-hidden /> Export backup
          </button>
          <button type="button" className="btn-quiet" onClick={() => fileInput.current?.click()}>
            <Upload size={20} aria-hidden /> Restore backup
          </button>
          <button
            type="button"
            className="btn-quiet"
            disabled={count === 0}
            onClick={() =>
              run(
                () => exportCsv(sortExpenses(expenses ?? [], 'date-asc'), topicsById, settings.currency),
                `CSV file with ${plural(count, 'expense')} created`,
                'The CSV file was not created. Try again.',
              )
            }
          >
            <FileSpreadsheet size={20} aria-hidden /> Export CSV
          </button>
        </div>
        <input
          ref={fileInput}
          type="file"
          accept=".json,application/json"
          className="hidden"
          aria-label="Backup file"
          onChange={async (e) => {
            const file = e.target.files?.[0]
            e.target.value = ''
            if (!file) return
            setFileError('')
            try {
              setBackup(parseBackup(await file.text()))
            } catch (err) {
              setFileError(errorText(err, 'That file could not be read. Try another one.'))
            }
          }}
        />
        {fileError && <ErrorNote>{fileError}</ErrorNote>}
        <p className="mt-3 text-sm text-muted">
          CSV opens in Excel or Google Sheets, but only a backup file can be restored. Neither file is encrypted.
        </p>
      </Section>

      <nav aria-label="More" className="card py-1">
        {(
          [
            ['/topics', 'Manage topics', Tags],
            ['/install', 'Put this app on your home screen', Smartphone],
          ] as const
        ).map(([to, label, Icon]) => (
          <Link key={to} to={to} className="flex min-h-14 items-center gap-3 border-line font-semibold not-first:border-t">
            <Icon size={21} className="text-accent" aria-hidden />
            <span className="flex-1">{label}</span>
            <ChevronRight size={20} className="text-muted" aria-hidden />
          </Link>
        ))}
      </nav>

      <Section title="Preferences">
        <div className="space-y-4">
          <div>
            <p className="label">Theme</p>
            <Segmented<ThemeMode>
              label="Theme"
              value={settings.theme}
              options={[
                ['system', 'System'],
                ['light', 'Light'],
                ['dark', 'Dark'],
              ]}
              onChange={(theme) => save({ theme })}
            />
          </div>
          <label className="block">
            <span className="label">Currency</span>
            <select className="field" value={settings.currency} onChange={(e) => save({ currency: e.target.value })}>
              {CURRENCIES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.name} ({c.code})
                </option>
              ))}
            </select>
            <span className="mt-1.5 block text-sm text-muted">Changes the symbol only. Amounts are not converted.</span>
          </label>
          <label className="block">
            <span className="label">Week starts on</span>
            <select
              className="field"
              value={settings.weekStartsOn}
              onChange={(e) => save({ weekStartsOn: Number(e.target.value) as WeekStart })}
            >
              <option value={1}>Monday</option>
              <option value={0}>Sunday</option>
              <option value={6}>Saturday</option>
            </select>
          </label>
        </div>
      </Section>

      <Section title="Payment modes">
        <ul className="mb-3 flex flex-wrap gap-2">
          {DEFAULT_PAYMENT_MODES.map((m) => (
            <li key={m} className="chip">
              {m}
            </li>
          ))}
          {settings.customPaymentModes.map((m) => (
            <li key={m} className="chip max-w-full pr-0">
              <span className="truncate">{m}</span>
              <button
                type="button"
                className="icon-btn"
                aria-label={`Remove ${m}`}
                onClick={() =>
                  run(async () => (await repo.removePaymentMode(m), true), `${m} removed. Past expenses keep it.`, 'It was not removed. Try again.')
                }
              >
                <X size={18} />
              </button>
            </li>
          ))}
        </ul>
        <form
          className="flex gap-2"
          onSubmit={async (e) => {
            e.preventDefault()
            setModeError('')
            try {
              await repo.addPaymentMode(newMode)
              setNewMode('')
            } catch (err) {
              setModeError(errorText(err, 'It was not added. Try again.'))
            }
          }}
        >
          <input
            className="field"
            aria-label="New payment mode"
            placeholder="Add another, such as Wallet"
            value={newMode}
            maxLength={LIMITS.paymentMode}
            autoComplete="off"
            onChange={(e) => setNewMode(e.target.value)}
          />
          <button type="submit" className="btn-quiet shrink-0">
            <Plus size={20} aria-hidden /> Add
          </button>
        </form>
        {modeError && <ErrorNote>{modeError}</ErrorNote>}
      </Section>

      <Section title="Data on this device">
        <p className="text-[15px] text-muted">
          {plural(count, 'expense')} and {plural(topicsById.size, 'topic')} stored here, not encrypted. Nothing is sent
          to a server.
        </p>
        <p className="mt-2 text-[15px] text-muted">
          {persisted
            ? 'The browser has agreed not to clear this data when storage runs low.'
            : 'The browser may clear this data if the device runs very low on storage.'}
        </p>
        {persisted === false && (
          <button
            type="button"
            className="btn-quiet mt-3"
            onClick={async () => {
              const ok = await requestPersistentStorage()
              setPersisted(ok)
              toast({ text: ok ? 'Storage protection is on' : 'The browser declined. Installing the app can help.' })
            }}
          >
            Ask the browser to keep it
          </button>
        )}
        <button type="button" className="btn mt-3 -ml-4 flex text-danger" onClick={() => setErasing(true)}>
          <Trash2 size={20} aria-hidden /> Erase all data…
        </button>
      </Section>

      {backup && <RestoreDialog backup={backup} currentCount={count} onClose={() => setBackup(null)} />}
      {erasing && (
        <ConfirmDialog
          title="Erase all data?"
          confirmLabel="Erase everything"
          onClose={() => setErasing(false)}
          onConfirm={async () => {
            await repo.eraseAll()
            setErasing(false)
            toast({ text: 'All data erased' })
          }}
        >
          <p>
            This removes {plural(count, 'expense')}, {plural(topicsById.size, 'topic')} and your settings from this
            device. It cannot be undone.
          </p>
          {count > 0 && <p className="font-semibold">Export a backup first if you might need any of it.</p>}
        </ConfirmDialog>
      )}
    </div>
  )
}

function RestoreDialog({ backup, currentCount, onClose }: { backup: Backup; currentCount: number; onClose: () => void }) {
  const toast = useToast()
  const [mode, setMode] = useState<RestoreMode>('merge')
  const [agreed, setAgreed] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const replacing = mode === 'replace'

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
      <div className="mt-4 space-y-2">
        {options.map(([value, title, text]) => (
          <label key={value} className="flex gap-3 rounded-xl border border-line p-3 has-checked:border-accent has-checked:ring-1 has-checked:ring-accent">
            <input
              type="radio"
              name="restore-mode"
              className="mt-0.5 size-5 shrink-0 accent-accent"
              checked={mode === value}
              onChange={() => setMode(value)}
            />
            <span>
              <span className="block font-semibold">{title}</span>
              <span className="text-[15px] text-muted">{text}</span>
            </span>
          </label>
        ))}
      </div>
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
          disabled={busy || (replacing && currentCount > 0 && !agreed)}
          onClick={async () => {
            setBusy(true)
            setError('')
            try {
              const r = await repo.restoreBackup(backup, mode)
              toast({
                text: replacing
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
          {replacing ? 'Replace' : 'Add'}
        </button>
      </div>
    </Dialog>
  )
}
