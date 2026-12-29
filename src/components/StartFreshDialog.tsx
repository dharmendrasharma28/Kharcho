import { useState } from 'react'
import { useNavigate } from 'react-router-dom'
import { repo } from '../db/repo'
import { useCloud } from '../hooks/cloud'
import { useAppData } from '../hooks/data'
import { useToast } from './toast'
import { ConfirmDialog, plural } from './ui'

/** Erases this device and, unless the box is unticked, every Google backup. */
export function StartFreshDialog(props: { expenses: number; topics: number; onClose: () => void }) {
  const { settings } = useAppData()
  const cloud = useCloud()
  const toast = useToast()
  const navigate = useNavigate()
  const [agreed, setAgreed] = useState(false)
  // Kept from when the dialog opened, because deleting the backups also unlinks the account.
  const [email] = useState(settings.cloud?.email)
  const [withGoogle, setWithGoogle] = useState(!!email)

  return (
    <ConfirmDialog
      title="Start fresh?"
      confirmLabel={withGoogle ? 'Delete everything' : 'Erase device'}
      disabled={!agreed || cloud.busy}
      onClose={props.onClose}
      onConfirm={async () => {
        // Google first: if that fails, the data on this device is still here.
        if (withGoogle && settings.cloud) await cloud.deleteBackups()
        await cloud.disconnect()
        await repo.eraseAll()
        toast({ text: withGoogle ? 'Everything deleted, including Google backups' : 'All data on this device erased' })
        navigate('/welcome', { replace: true })
      }}
    >
      <p>
        This erases {plural(props.expenses, 'expense')}, {plural(props.topics, 'topic')} and your settings from this device,
        and the app starts again from the beginning.
      </p>
      {email ? (
        <label className="flex gap-3 rounded-xl border border-line p-3 has-checked:border-danger has-checked:ring-1 has-checked:ring-danger">
          <input
            type="checkbox"
            className="mt-0.5 size-5 shrink-0 accent-danger"
            checked={withGoogle}
            onChange={(e) => {
              setWithGoogle(e.target.checked)
              setAgreed(false)
            }}
          />
          <span>
            <span className="block font-semibold">Also delete all Google backups</span>
            <span className="text-[15px] text-muted">
              {withGoogle
                ? `Every backup in ${email} is deleted, including those from your other phones.`
                : `Backups in ${email} are kept, so you can restore them later.`}
            </span>
          </span>
        </label>
      ) : (
        <p className="text-[15px] text-muted">
          Google is not connected, so any Google backups are kept. To delete them too, connect Google first.
        </p>
      )}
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
