import { Download } from 'lucide-react'
import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { repo } from '../db/repo'
import { exportBackupFile } from '../lib/exports'
import { useToast } from './toast'
import { ConfirmDialog, ErrorNote, errorText, plural } from './ui'

/** Erases this device and returns to the welcome screen. Offers a backup file first. */
export function StartFreshDialog(props: { expenses: number; topics: number; onClose: () => void }) {
  const toast = useToast()
  const navigate = useNavigate()
  const [agreed, setAgreed] = useState(false)
  const [exported, setExported] = useState(false)
  const [exportError, setExportError] = useState('')

  return (
    <ConfirmDialog
      title="Start fresh?"
      confirmLabel="Erase everything"
      disabled={!agreed}
      onClose={props.onClose}
      onConfirm={async () => {
        await repo.eraseAll()
        toast({ text: 'Everything erased. You can start again.' })
        navigate('/welcome', { replace: true })
      }}
    >
      <p>
        This erases {plural(props.expenses, 'expense')}, {plural(props.topics, 'topic')} and your settings from this device.
        Only a backup file can bring them back.
      </p>
      {props.expenses > 0 && (
        <button
          type="button"
          className="btn-quiet w-full"
          onClick={async () => {
            setExportError('')
            try {
              setExported(await exportBackupFile())
            } catch (e) {
              setExportError(errorText(e, 'The backup was not created. Try again.'))
            }
          }}
        >
          <Download size={20} aria-hidden /> {exported ? 'Backup file created' : 'Export backup file first'}
        </button>
      )}
      {exportError && <ErrorNote>{exportError}</ErrorNote>}
      <label className="flex min-h-11 items-center gap-3 font-medium">
        <input
          type="checkbox"
          className="size-5 shrink-0 accent-danger"
          checked={agreed}
          onChange={(e) => setAgreed(e.target.checked)}
        />
        I understand this cannot be undone
      </label>
    </ConfirmDialog>
  )
}
