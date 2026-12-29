import { ChevronRight, Download, FileSpreadsheet, Plus, Smartphone, Tags, Trash2, TriangleAlert, X } from 'lucide-react'
import { useEffect, useState, type ReactNode } from 'react'
import { Link } from 'react-router-dom'
import { BackupFileButton } from '../components/BackupFileButton'
import { StartFreshDialog } from '../components/StartFreshDialog'
import { useToast } from '../components/toast'
import { ErrorNote, errorText, PageHeader, plural, Segmented } from '../components/ui'
import { repo } from '../db/repo'
import { isIOS } from '../hooks/browser'
import { useAppData, useExpenses } from '../hooks/data'
import type { AutoBackup } from '../lib/autoBackup'
import { formatWhen } from '../lib/dates'
import { exportBackupFile, exportCsv } from '../lib/exports'
import { requestPersistentStorage } from '../lib/files'
import { CURRENCIES } from '../lib/money'
import { sortExpenses } from '../lib/reports'
import { DEFAULT_PAYMENT_MODES, type ThemeMode, type WeekStart } from '../lib/types'
import { LIMITS } from '../lib/validation'

const DAY = 86_400_000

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
  const [erasing, setErasing] = useState(false)
  const [newMode, setNewMode] = useState('')
  const [modeError, setModeError] = useState('')
  const [now] = useState(() => Date.now())
  const [persisted, setPersisted] = useState<boolean | null>(null)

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
    <div className="space-y-4">
      <PageHeader title="Settings" />

      <Section title="Backup file">
        <div className={`mb-4 rounded-xl p-3 ${stale ? 'bg-gold text-on-gold' : 'bg-sunken'}`}>
          <p className="flex items-start gap-2 font-semibold">
            {stale && <TriangleAlert size={20} className="mt-0.5 shrink-0" aria-hidden />}
            <span data-testid="backup-status">
              {last ? `Last backup file created ${formatWhen(last)}` : 'No backup file created on this device yet'}
            </span>
          </p>
          {count > 0 && changed > 0 && (
            <p className="mt-0.5 text-[15px]">
              {plural(changed, 'expense')} {last ? 'added or edited since then.' : 'not in a backup file.'}
            </p>
          )}
        </div>
        <p className="mb-4 text-[15px] text-muted">
          {isIOS()
            ? 'Choose “Save to Files” and the backup file stays on your iPhone even if you remove the app.'
            : 'Backup files go to your Downloads folder and stay there even if you remove the app.'}{' '}
          If you lose the phone they are lost too, so also keep a copy elsewhere, such as in your email.
        </p>
        <label className="mb-4 block">
          <span className="label">{isIOS() ? 'Remind me to save a backup' : 'Save a backup automatically'}</span>
          <select
            className="field"
            value={settings.autoBackup ?? 'daily'}
            onChange={(e) => save({ autoBackup: e.target.value as AutoBackup })}
          >
            <option value="daily">Every day I add or edit expenses</option>
            <option value="weekly">Once a week</option>
            <option value="off">Never</option>
          </select>
          {!isIOS() && (
            <span className="mt-1.5 block text-sm text-muted">
              Each backup is a complete new file, so you can delete older ones.
            </span>
          )}
        </label>
        <div className="grid gap-2">
          <button
            type="button"
            className="btn-primary"
            onClick={() => run(exportBackupFile, isIOS() ? 'Backup file created' : 'Backup file saved in Downloads', 'The backup was not created. Try again.')}
          >
            <Download size={20} aria-hidden /> Export backup file
          </button>
          <BackupFileButton label="Restore backup file" />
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
            <FileSpreadsheet size={20} aria-hidden /> Export CSV for Excel
          </button>
        </div>
        <p className="mt-3 text-sm text-muted">Only a backup file can be restored, not a CSV. Neither file is encrypted.</p>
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
          {plural(count, 'expense')} and {plural(topicsById.size, 'topic')} stored here, not encrypted. Nothing is sent to a
          server.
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
          <Trash2 size={20} aria-hidden /> Start fresh…
        </button>
      </Section>

      <p className="text-center text-sm text-muted">Version of {formatWhen(__BUILD_TIME__)}</p>

      {erasing && <StartFreshDialog expenses={count} topics={topicsById.size} onClose={() => setErasing(false)} />}
    </div>
  )
}
