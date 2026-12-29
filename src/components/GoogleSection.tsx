import { CloudUpload, History, Trash2, Unplug } from 'lucide-react'
import { useState } from 'react'
import { useCloud } from '../hooks/cloud'
import { useAppData } from '../hooks/data'
import { formatWhen } from '../lib/dates'
import type { DriveBackup } from '../lib/drive'
import { GoogleConnect } from './GoogleConnect'
import { useToast } from './toast'
import { ConfirmDialog, Dialog, ErrorNote, plural } from './ui'

/** The Google backup part of Settings. */
export function GoogleSection() {
  const { settings } = useAppData()
  const cloud = useCloud()
  const toast = useToast()
  const [backups, setBackups] = useState<DriveBackup[] | null>(null)
  const [leaving, setLeaving] = useState(false)
  const [deleting, setDeleting] = useState(false)
  const link = settings.cloud

  if (!link) {
    return (
      <section className="card">
        <h2 className="text-lg font-bold">Google backup</h2>
        <p className="mt-1 mb-4 text-[15px] text-muted">
          Keeps copies in your own Google Drive, in a folder only this app can open. Sign in with the same Gmail address
          on a new phone to get your expenses back.
        </p>
        <GoogleConnect />
      </section>
    )
  }

  const status = cloud.busy
    ? 'Working…'
    : !link.lastBackupAt
      ? 'No Google backup yet'
      : cloud.hasChanges
        ? 'Changes waiting to be backed up'
        : 'Everything is backed up'
  return (
    <section className="card">
      <h2 className="mb-3 text-lg font-bold">Google backup</h2>
      <div className={`mb-4 rounded-xl p-3 ${cloud.hasChanges && !cloud.isSignedIn ? 'bg-gold text-on-gold' : 'bg-sunken'}`}>
        <p data-testid="google-status" className="font-semibold">
          {status}
        </p>
        <p className="text-[15px] break-all">{link.email}</p>
        {link.lastBackupAt && <p className="text-[15px]">Last backup {formatWhen(link.lastBackupAt)}</p>}
      </div>
      <p className="mb-4 text-[15px] text-muted">
        {cloud.isSignedIn
          ? 'New expenses are backed up by themselves while Google stays signed in, which is about an hour.'
          : 'Google signs apps out after about an hour. Tap Back up now to sign in and save your latest expenses.'}
      </p>
      <div className="grid gap-2">
        <button type="button" className="btn-primary" disabled={cloud.busy} onClick={() => void cloud.backUpNow()}>
          <CloudUpload size={20} aria-hidden /> Back up now
        </button>
        <button
          type="button"
          className="btn-quiet"
          disabled={cloud.busy}
          onClick={async () => {
            const list = await cloud.listBackups()
            if (list?.length === 0) toast({ text: 'There are no Google backups yet' })
            else if (list) setBackups(list)
          }}
        >
          <History size={20} aria-hidden /> Restore from Google
        </button>
        <button type="button" className="btn text-danger" disabled={cloud.busy} onClick={() => setLeaving(true)}>
          <Unplug size={20} aria-hidden /> Disconnect
        </button>
        <button type="button" className="btn text-danger" disabled={cloud.busy} onClick={() => setDeleting(true)}>
          <Trash2 size={20} aria-hidden /> Delete Google backups…
        </button>
      </div>
      {cloud.error && <ErrorNote>{cloud.error}</ErrorNote>}

      {backups && (
        <Dialog title="Choose a backup" onClose={() => setBackups(null)}>
          <ul>
            {backups.map((b) => (
              <li key={b.id} className="border-line not-first:border-t">
                <button
                  type="button"
                  className="flex min-h-14 w-full items-center justify-between gap-3 text-left"
                  onClick={() => {
                    setBackups(null)
                    void cloud.openBackup(b)
                  }}
                >
                  <span className="font-semibold">{formatWhen(b.modifiedTime)}</span>
                  {b.expenses !== undefined && <span className="text-muted">{plural(b.expenses, 'expense')}</span>}
                </button>
              </li>
            ))}
          </ul>
        </Dialog>
      )}
      {deleting && (
        <ConfirmDialog
          title="Delete Google backups?"
          confirmLabel="Delete backups"
          onClose={() => setDeleting(false)}
          onConfirm={async () => {
            const count = await cloud.deleteBackups()
            setDeleting(false)
            toast({ text: count ? `${plural(count, 'Google backup')} deleted` : 'There were no Google backups to delete' })
          }}
        >
          <p>
            All backups of this app in {link.email} will be deleted, including those from your other phones. This cannot be
            undone.
          </p>
          <p>Google is then disconnected, so no new backup is made. The expenses on this device stay.</p>
        </ConfirmDialog>
      )}
      {leaving && (
        <ConfirmDialog
          title="Disconnect Google?"
          confirmLabel="Disconnect"
          onClose={() => setLeaving(false)}
          onConfirm={async () => {
            await cloud.disconnect()
            setLeaving(false)
            toast({ text: 'Google disconnected' })
          }}
        >
          <p>
            New expenses will no longer be backed up to {link.email}. Your expenses stay on this device, and backups
            already in Google Drive stay there.
          </p>
        </ConfirmDialog>
      )}
    </section>
  )
}
