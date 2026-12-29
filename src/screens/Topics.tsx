import { Archive, ArchiveRestore, Pencil, Plus, Trash2 } from 'lucide-react'
import { useLiveQuery } from 'dexie-react-hooks'
import { useState } from 'react'
import { TopicIcon } from '../components/icons'
import { useToast } from '../components/toast'
import { TopicDialog } from '../components/TopicDialog'
import { ConfirmDialog, Dialog, EmptyState, errorText, Loading, PageHeader, plural } from '../components/ui'
import { repo } from '../db/repo'
import { useAppData } from '../hooks/data'
import type { Topic } from '../lib/types'

type Open = { kind: 'new' } | { kind: 'edit' | 'remove'; topic: Topic } | null

export function TopicsScreen() {
  const { topics } = useAppData()
  const toast = useToast()
  const [open, setOpen] = useState<Open>(null)
  const active = topics.filter((t) => !t.isArchived)
  const archived = topics.filter((t) => t.isArchived)
  const close = () => setOpen(null)

  return (
    <div className="max-w-2xl">
      <PageHeader
        title="Topics"
        back="/settings"
        action={
          <button type="button" className="btn-primary" onClick={() => setOpen({ kind: 'new' })}>
            <Plus size={20} aria-hidden /> New topic
          </button>
        }
      />
      {topics.length === 0 && (
        <EmptyState title="No topics yet">
          Topics group your spending. Create the ones you need, such as Food, Rent, Fuel or Medical.
        </EmptyState>
      )}
      {active.length > 0 && (
        <ul className="card py-2">
          {active.map((t) => (
            <li key={t.id} className="flex min-h-16 items-center gap-3">
              <TopicIcon topic={t} />
              <span className="min-w-0 flex-1 truncate font-semibold">{t.name}</span>
              <span className="-mr-2 flex">
                <button type="button" className="icon-btn" aria-label={`Edit ${t.name}`} onClick={() => setOpen({ kind: 'edit', topic: t })}>
                  <Pencil size={20} />
                </button>
                <button type="button" className="icon-btn" aria-label={`Archive or delete ${t.name}`} onClick={() => setOpen({ kind: 'remove', topic: t })}>
                  <Archive size={20} />
                </button>
              </span>
            </li>
          ))}
        </ul>
      )}
      {archived.length > 0 && (
        <section className="mt-6">
          <h2 className="mb-1 text-lg font-bold">Archived</h2>
          <p className="mb-2 text-muted">Hidden when you add an expense, but still counted in reports.</p>
          <ul className="card py-2">
            {archived.map((t) => (
              <li key={t.id} className="flex min-h-16 items-center gap-3">
                <TopicIcon topic={t} />
                <span className="min-w-0 flex-1 truncate font-semibold">{t.name}</span>
                <span className="-mr-2 flex">
                  <button
                    type="button"
                    className="icon-btn"
                    aria-label={`Restore ${t.name}`}
                    onClick={async () => {
                      try {
                        await repo.setTopicArchived(t.id, false)
                        toast({ text: `${t.name} restored` })
                      } catch (e) {
                        toast({ text: errorText(e, 'The topic was not restored. Try again.') })
                      }
                    }}
                  >
                    <ArchiveRestore size={20} />
                  </button>
                  <button type="button" className="icon-btn" aria-label={`Delete ${t.name}`} onClick={() => setOpen({ kind: 'remove', topic: t })}>
                    <Trash2 size={20} />
                  </button>
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {(open?.kind === 'new' || open?.kind === 'edit') && (
        <TopicDialog
          topic={open.kind === 'edit' ? open.topic : undefined}
          onClose={close}
          onSaved={(_, name) => {
            toast({ text: open.kind === 'edit' ? 'Topic updated' : `${name} created` })
            close()
          }}
        />
      )}
      {open?.kind === 'remove' && <RemoveTopic topic={open.topic} onClose={close} />}
    </div>
  )
}

function RemoveTopic({ topic, onClose }: { topic: Topic; onClose: () => void }) {
  const { topics } = useAppData()
  const toast = useToast()
  const count = useLiveQuery(() => repo.countTopicExpenses(topic.id), [topic.id])
  const [deleting, setDeleting] = useState(topic.isArchived)
  const [moveTo, setMoveTo] = useState('')
  const others = topics.filter((t) => t.id !== topic.id)

  if (count === undefined) {
    return (
      <Dialog title={topic.name} onClose={onClose}>
        <Loading />
      </Dialog>
    )
  }
  if (deleting) {
    const target = others.find((t) => t.id === moveTo)
    return (
      <ConfirmDialog
        title={`Delete ${topic.name}?`}
        confirmLabel={count > 0 ? 'Move and delete' : 'Delete'}
        disabled={count > 0 && !target}
        onClose={onClose}
        onConfirm={async () => {
          await repo.deleteTopic(topic.id, moveTo || undefined)
          toast({ text: target && count > 0 ? `${plural(count, 'expense')} moved to ${target.name}` : `${topic.name} deleted` })
          onClose()
        }}
      >
        {count === 0 ? (
          <p>No expenses use this topic, so nothing else changes. This cannot be undone.</p>
        ) : others.length === 0 ? (
          <p>
            {plural(count, 'expense')} {count === 1 ? 'uses' : 'use'} this topic and there is no other topic to move{' '}
            {count === 1 ? 'it' : 'them'} to. Create another topic first, or keep this one archived.
          </p>
        ) : (
          <>
            <p>
              {plural(count, 'expense')} {count === 1 ? 'uses' : 'use'} this topic. Choose where to move{' '}
              {count === 1 ? 'it' : 'them'}. Past reports will show the new topic. This cannot be undone.
            </p>
            <label className="block">
              <span className="label">Move expenses to</span>
              <select className="field" value={moveTo} onChange={(e) => setMoveTo(e.target.value)}>
                <option value="">Choose a topic</option>
                {others.map((t) => (
                  <option key={t.id} value={t.id}>
                    {t.name}
                    {t.isArchived ? ' (archived)' : ''}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
      </ConfirmDialog>
    )
  }
  return (
    <Dialog title={`Archive ${topic.name}?`} onClose={onClose}>
      <p>
        It will no longer appear when you add an expense.{' '}
        {count > 0
          ? `Its ${plural(count, 'expense')} ${count === 1 ? 'stays' : 'stay'} in your history and reports.`
          : 'No expenses use it yet.'}{' '}
        You can restore it at any time.
      </p>
      <div className="mt-5 grid gap-2">
        <button
          type="button"
          className="btn-primary"
          onClick={async () => {
            try {
              await repo.setTopicArchived(topic.id, true)
              toast({ text: `${topic.name} archived` })
            } catch (e) {
              toast({ text: errorText(e, 'The topic was not archived. Try again.') })
            }
            onClose()
          }}
        >
          <Archive size={20} aria-hidden /> Archive
        </button>
        <button type="button" className="btn text-danger" onClick={() => setDeleting(true)}>
          Delete permanently instead…
        </button>
      </div>
    </Dialog>
  )
}
