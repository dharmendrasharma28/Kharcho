import { Upload } from 'lucide-react'
import { useEffect, useRef, useState } from 'react'
import { parseBackup, type Backup } from '../lib/backup'
import { whileBusy } from '../lib/busy'
import { RestoreDialog } from './RestoreDialog'
import { ErrorNote, errorText } from './ui'

/** Picks a backup file, checks it, then asks how to restore it. */
export function BackupFileButton({ label, onDone }: { label: string; onDone?: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [backup, setBackup] = useState<Backup | null>(null)
  const [error, setError] = useState('')

  // The phone's file picker sends the app to the background, where updates are installed.
  // Counting it as work in progress stops an update from cutting the restore short.
  const finishPicking = useRef(() => {})
  const pick = () => {
    finishPicking.current()
    void whileBusy(() => new Promise<void>((resolve) => (finishPicking.current = resolve)))
    input.current?.click()
  }
  useEffect(() => {
    const el = input.current
    const cancel = () => finishPicking.current()
    el?.addEventListener('cancel', cancel)
    return () => {
      el?.removeEventListener('cancel', cancel)
      cancel()
    }
  }, [])

  return (
    <div>
      <button type="button" className="btn-quiet w-full" onClick={pick}>
        <Upload size={20} aria-hidden /> {label}
      </button>
      <input
        ref={input}
        type="file"
        accept=".json,application/json"
        className="hidden"
        aria-label="Backup file"
        onChange={async (e) => {
          const file = e.target.files?.[0]
          setError('')
          try {
            if (file) setBackup(parseBackup(await file.text()))
          } catch (err) {
            setError(errorText(err, 'That file could not be read. Try another one.'))
          } finally {
            // Cleared so that choosing the same file again is noticed.
            if (input.current) input.current.value = ''
            finishPicking.current()
          }
        }}
      />
      {error && <ErrorNote>{error}</ErrorNote>}
      {backup && (
        <RestoreDialog
          backup={backup}
          onClose={() => {
            setBackup(null)
            onDone?.()
          }}
        />
      )}
    </div>
  )
}
