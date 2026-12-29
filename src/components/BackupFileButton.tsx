import { Upload } from 'lucide-react'
import { useRef, useState } from 'react'
import { parseBackup, type Backup } from '../lib/backup'
import { RestoreDialog } from './RestoreDialog'
import { ErrorNote, errorText } from './ui'

/** Picks a backup file, checks it, then asks how to restore it. */
export function BackupFileButton({ label, onDone }: { label: string; onDone?: () => void }) {
  const input = useRef<HTMLInputElement>(null)
  const [backup, setBackup] = useState<Backup | null>(null)
  const [error, setError] = useState('')
  return (
    <div>
      <button type="button" className="btn-quiet w-full" onClick={() => input.current?.click()}>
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
          e.target.value = ''
          if (!file) return
          setError('')
          try {
            setBackup(parseBackup(await file.text()))
          } catch (err) {
            setError(errorText(err, 'That file could not be read. Try another one.'))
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
