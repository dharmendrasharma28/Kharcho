import { useState } from 'react'
import { repo } from '../db/repo'
import { useAppData } from '../hooks/data'
import { TOPIC_COLORS, type Topic } from '../lib/types'
import { LIMITS } from '../lib/validation'
import { TOPIC_ICONS, topicColor, TopicIcon } from './icons'
import { Dialog, ErrorNote, errorText } from './ui'

/** Creates a topic, or edits the one given. */
export function TopicDialog(props: { topic?: Topic; onClose: () => void; onSaved: (id: string, name: string) => void }) {
  const { topics } = useAppData()
  const { topic } = props
  const [name, setName] = useState(topic?.name ?? '')
  const [icon, setIcon] = useState(topic?.icon ?? 'tag')
  // Start each new topic on the next colour so neighbours in a chart look different.
  const [color, setColor] = useState(topic?.color ?? TOPIC_COLORS[topics.length % TOPIC_COLORS.length]!)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  async function save() {
    setBusy(true)
    setError('')
    try {
      const input = { name, icon, color }
      if (topic) await repo.updateTopic(topic.id, input)
      const id = topic ? topic.id : (await repo.createTopic(input)).id
      props.onSaved(id, name.trim())
    } catch (e) {
      setError(errorText(e, 'The topic was not saved. Try again.'))
      setBusy(false)
    }
  }

  return (
    <Dialog title={topic ? 'Edit topic' : 'New topic'} onClose={props.onClose}>
      <form
        noValidate
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <label className="label" htmlFor="topic-name">
          Name
        </label>
        <div className="flex items-center gap-3">
          <TopicIcon topic={{ icon, color }} size={48} />
          <input
            id="topic-name"
            className="field"
            value={name}
            onChange={(e) => setName(e.target.value)}
            maxLength={LIMITS.topicName}
            placeholder="Food, rent, fuel…"
            autoComplete="off"
            autoCapitalize="sentences"
            data-autofocus
            aria-invalid={!!error}
            aria-describedby={error ? 'topic-error' : undefined}
          />
        </div>
        {error && <ErrorNote id="topic-error">{error}</ErrorNote>}

        <fieldset className="mt-5">
          <legend className="label">Colour</legend>
          <div className="grid grid-cols-8 gap-1">
            {TOPIC_COLORS.map((c) => (
              <label key={c} className="flex h-11 items-center justify-center rounded-xl has-checked:bg-sunken has-focus-visible:outline-3 has-focus-visible:outline-gold">
                <input
                  type="radio"
                  name="topic-color"
                  className="peer sr-only"
                  checked={color === c}
                  onChange={() => setColor(c)}
                  aria-label={c}
                />
                <span
                  className="size-6 rounded-full ring-ink ring-offset-2 ring-offset-sunken peer-checked:ring-2"
                  style={{ background: topicColor(c) }}
                />
              </label>
            ))}
          </div>
        </fieldset>

        <fieldset className="mt-4">
          <legend className="label">Icon</legend>
          <div className="grid grid-cols-7 gap-1">
            {Object.entries(TOPIC_ICONS).map(([key, [Icon, label]]) => (
              <label
                key={key}
                title={label}
                className="flex h-11 items-center justify-center rounded-xl text-muted has-checked:bg-accent has-checked:text-on-accent has-focus-visible:outline-3 has-focus-visible:outline-gold"
              >
                <input
                  type="radio"
                  name="topic-icon"
                  className="sr-only"
                  checked={icon === key}
                  onChange={() => setIcon(key)}
                  aria-label={label}
                />
                <Icon size={22} aria-hidden />
              </label>
            ))}
          </div>
        </fieldset>

        <button type="submit" className="btn-primary mt-5 w-full" disabled={busy}>
          {topic ? 'Save changes' : 'Create topic'}
        </button>
      </form>
    </Dialog>
  )
}
