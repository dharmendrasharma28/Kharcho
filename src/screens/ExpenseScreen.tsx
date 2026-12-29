import { useLiveQuery } from 'dexie-react-hooks'
import { Plus, Trash2 } from 'lucide-react'
import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { TopicIcon } from '../components/icons'
import { useToast } from '../components/toast'
import { TopicDialog } from '../components/TopicDialog'
import { ConfirmDialog, EmptyState, ErrorNote, errorText, Loading, PageHeader, useGoBack } from '../components/ui'
import { repo } from '../db/repo'
import { useToday } from '../hooks/browser'
import { useAppData } from '../hooks/data'
import { addDays, formatDate, isValidISODate } from '../lib/dates'
import { requestPersistentStorage } from '../lib/files'
import { currencySymbol } from '../lib/money'
import { DEFAULT_PAYMENT_MODES, type Expense } from '../lib/types'
import { expenseFormSchema, LIMITS, type ExpenseFormErrors } from '../lib/validation'

export function AddExpenseScreen() {
  const navigate = useNavigate()
  const toast = useToast()
  const { topicsById, amount } = useAppData()
  return (
    <>
      <PageHeader title="Add expense" back="/" />
      <ExpenseForm
        submitLabel="Save expense"
        onSaved={(e, topicName) => {
          void requestPersistentStorage()
          toast({
            text: `${amount(e.amount)} saved to ${topicsById.get(e.topicId)?.name ?? topicName}`,
            action: { label: 'Add another', run: () => navigate('/add') },
          })
          navigate('/', { replace: true })
        }}
      />
    </>
  )
}

export function EditExpenseScreen() {
  const { id = '' } = useParams()
  const expense = useLiveQuery(() => repo.getExpense(id), [id])
  const { topicsById, amount } = useAppData()
  const [confirming, setConfirming] = useState(false)
  const goBack = useGoBack('/history')
  const toast = useToast()

  if (expense === undefined) return <Loading className="h-96" />
  if (expense === null) {
    return (
      <>
        <PageHeader title="Expense" back="/history" />
        <EmptyState
          title="This expense no longer exists"
          action={
            <Link to="/history" className="btn-primary">
              See all expenses
            </Link>
          }
        >
          It may have been deleted.
        </EmptyState>
      </>
    )
  }
  return (
    <>
      <PageHeader
        title="Edit expense"
        back="/history"
        action={
          <button type="button" className="icon-btn text-danger" onClick={() => setConfirming(true)} aria-label="Delete expense">
            <Trash2 size={22} />
          </button>
        }
      />
      <ExpenseForm
        key={expense.id}
        initial={expense}
        submitLabel="Save changes"
        onSaved={() => {
          toast({ text: 'Changes saved' })
          goBack()
        }}
      />
      {confirming && (
        <ConfirmDialog
          title="Delete this expense?"
          confirmLabel="Delete"
          onClose={() => setConfirming(false)}
          onConfirm={async () => {
            await repo.deleteExpense(expense.id)
            toast({ text: 'Expense deleted' })
            goBack()
          }}
        >
          <p>
            {amount(expense.amount)} for {topicsById.get(expense.topicId)?.name ?? 'an unknown topic'} on{' '}
            {formatDate(expense.expenseDate)} will be removed from all reports. This cannot be undone.
          </p>
        </ConfirmDialog>
      )}
    </>
  )
}

function ExpenseForm(props: {
  initial?: Expense
  submitLabel: string
  onSaved: (e: Pick<Expense, 'amount' | 'topicId'>, topicName: string) => void
}) {
  const { initial } = props
  const today = useToday()
  const { settings, topics, topicsById } = useAppData()
  const [amount, setAmount] = useState(initial ? initial.amount.toFixed(2).replace(/\.00$/, '') : '')
  const [topicId, setTopicId] = useState(initial?.topicId ?? '')
  const [expenseDate, setExpenseDate] = useState(initial?.expenseDate ?? today)
  const [description, setDescription] = useState(initial?.description ?? '')
  const [paymentMode, setPaymentMode] = useState(initial?.paymentMode ?? '')
  const [errors, setErrors] = useState<ExpenseFormErrors>({})
  const [saveError, setSaveError] = useState('')
  const [busy, setBusy] = useState(false)
  const [addingTopic, setAddingTopic] = useState(false)

  // Archived topics are hidden, except the one this expense already uses.
  const choices = topics.filter((t) => !t.isArchived || t.id === initial?.topicId)
  const modes: string[] = [...DEFAULT_PAYMENT_MODES, ...settings.customPaymentModes]
  if (initial?.paymentMode && !modes.includes(initial.paymentMode)) modes.push(initial.paymentMode)

  const clearError = (field: keyof ExpenseFormErrors) => setErrors((e) => ({ ...e, [field]: undefined }))

  async function save() {
    const parsed = expenseFormSchema.safeParse({ amount, topicId, expenseDate, description, paymentMode })
    if (!parsed.success) {
      const found: ExpenseFormErrors = {}
      for (const issue of parsed.error.issues) {
        const field = issue.path[0] as keyof ExpenseFormErrors
        found[field] ??= issue.message
      }
      setErrors(found)
      const first = (['amount', 'topicId', 'expenseDate', 'description'] as const).find((f) => found[f])
      if (first) document.getElementById(`expense-${first}`)?.focus()
      return
    }
    setBusy(true)
    setSaveError('')
    try {
      if (initial) await repo.updateExpense(initial.id, parsed.data)
      else await repo.addExpense(parsed.data)
      props.onSaved(parsed.data, topicsById.get(parsed.data.topicId)?.name ?? '')
    } catch (e) {
      setSaveError(errorText(e, 'The expense was not saved. Try again.'))
      setBusy(false)
    }
  }

  return (
    <>
      <form
        noValidate
        className="space-y-6"
        onSubmit={(e) => {
          e.preventDefault()
          void save()
        }}
      >
        <div>
          <label className="label" htmlFor="expense-amount">
            Amount
          </label>
          <div className="flex items-center gap-2 rounded-2xl border border-line bg-surface px-4 focus-within:outline-3 focus-within:outline-offset-2 focus-within:outline-gold">
            <span className="text-3xl font-semibold text-muted" aria-hidden>
              {currencySymbol(settings.currency)}
            </span>
            <input
              id="expense-amount"
              className="money h-18 w-full min-w-0 bg-transparent text-4xl font-bold outline-none placeholder:text-line"
              inputMode="decimal"
              autoComplete="off"
              placeholder="0"
              autoFocus={!initial}
              value={amount}
              onChange={(e) => {
                setAmount(e.target.value)
                clearError('amount')
              }}
              aria-invalid={!!errors.amount}
              aria-describedby={errors.amount ? 'amount-error' : undefined}
            />
          </div>
          {errors.amount && <ErrorNote id="amount-error">{errors.amount}</ErrorNote>}
        </div>

        <fieldset
          id="expense-topicId"
          tabIndex={-1}
          className="outline-none"
          aria-describedby={errors.topicId ? 'topic-choice-error' : undefined}
        >
          <legend className="label">Topic</legend>
          {choices.length === 0 && (
            <p className="mb-2 text-muted">Topics group your spending. Create one, such as Food or Travel.</p>
          )}
          <div className="flex flex-wrap gap-2">
            {choices.map((t) => (
              <label key={t.id} className="chip max-w-full pl-1.5">
                <input
                  type="radio"
                  name="topic"
                  className="sr-only"
                  checked={topicId === t.id}
                  onChange={() => {
                    setTopicId(t.id)
                    clearError('topicId')
                  }}
                />
                <TopicIcon topic={t} size={32} />
                <span className="truncate">{t.name}</span>
              </label>
            ))}
            <button
              type="button"
              className="chip border-dashed border-muted font-semibold text-accent"
              onClick={() => setAddingTopic(true)}
            >
              <Plus size={18} aria-hidden /> Add new topic
            </button>
          </div>
          {errors.topicId && <ErrorNote id="topic-choice-error">{errors.topicId}</ErrorNote>}
        </fieldset>

        <div>
          <label className="label" htmlFor="expense-expenseDate">
            Date
          </label>
          <div className="flex flex-wrap gap-2">
            <input
              id="expense-expenseDate"
              type="date"
              className="field w-auto flex-1 basis-32 px-2.5"
              value={expenseDate}
              onChange={(e) => {
                setExpenseDate(e.target.value)
                clearError('expenseDate')
              }}
              aria-invalid={!!errors.expenseDate}
              aria-describedby={errors.expenseDate ? 'date-error' : undefined}
            />
            {(
              [
                ['Today', today],
                ['Yesterday', addDays(today, -1)],
              ] as const
            ).map(([label, value]) => (
              <button
                key={label}
                type="button"
                aria-pressed={expenseDate === value}
                className="chip min-h-12 aria-pressed:border-accent aria-pressed:ring-1 aria-pressed:ring-accent"
                onClick={() => {
                  setExpenseDate(value)
                  clearError('expenseDate')
                }}
              >
                {label}
              </button>
            ))}
          </div>
          {errors.expenseDate && <ErrorNote id="date-error">{errors.expenseDate}</ErrorNote>}
          {isValidISODate(expenseDate) && expenseDate > today && (
            <p className="mt-1.5 text-sm text-muted">This date is in the future. You can still save it.</p>
          )}
        </div>

        <fieldset>
          <legend className="label">
            Payment mode <span className="font-normal text-muted">(optional)</span>
          </legend>
          <div className="flex flex-wrap gap-2">
            {modes.map((m) => (
              <label key={m} className="chip max-w-full">
                <input
                  type="radio"
                  name="payment-mode"
                  className="sr-only"
                  checked={paymentMode === m}
                  onChange={() => setPaymentMode(m)}
                  // A second tap clears the choice, since this field is optional.
                  onClick={() => paymentMode === m && setPaymentMode('')}
                />
                <span className="truncate">{m}</span>
              </label>
            ))}
          </div>
        </fieldset>

        <div>
          <label className="label" htmlFor="expense-description">
            Note <span className="font-normal text-muted">(optional)</span>
          </label>
          <input
            id="expense-description"
            className="field"
            value={description}
            maxLength={LIMITS.description}
            autoComplete="off"
            placeholder="What was it for?"
            onChange={(e) => setDescription(e.target.value)}
          />
        </div>

        {/* Stays at the bottom of the screen, within reach of the thumb. */}
        <div className="sticky bottom-0 -mx-4 border-t border-line bg-bg px-4 pt-3 pb-[max(0.75rem,env(safe-area-inset-bottom))]">
          {saveError && (
            <div className="mb-3">
              <ErrorNote>{saveError}</ErrorNote>
            </div>
          )}
          <button type="submit" className="btn-primary min-h-14 w-full text-lg" disabled={busy}>
            {props.submitLabel}
          </button>
        </div>
      </form>

      {/* Outside the form, so creating a topic never submits or resets the expense being typed. */}
      {addingTopic && (
        <TopicDialog
          onClose={() => setAddingTopic(false)}
          onSaved={(id) => {
            setTopicId(id)
            clearError('topicId')
            setAddingTopic(false)
          }}
        />
      )}
    </>
  )
}
