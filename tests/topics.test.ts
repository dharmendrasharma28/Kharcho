import { expect, it } from 'vitest'
import { freshRepo } from './helpers'

it('starts empty and lists topics once created', async () => {
  const { repo } = freshRepo()
  expect(await repo.listTopics()).toEqual([])
  await repo.createTopic({ name: '  Food   court ', icon: 'food', color: 'blue' })
  expect((await repo.listTopics()).map((t) => t.name)).toEqual(['Food court'])
})

it('refuses duplicate names ignoring case and spaces', async () => {
  const { repo } = freshRepo()
  const food = await repo.createTopic({ name: 'Food' })
  const rent = await repo.createTopic({ name: 'Rent' })
  await expect(repo.createTopic({ name: ' fOOd ' })).rejects.toThrow('already have a topic')
  await expect(repo.updateTopic(rent.id, { name: 'FOOD' })).rejects.toThrow('already have a topic')
  await expect(repo.createTopic({ name: '   ' })).rejects.toThrow('Enter a topic name')
  await repo.updateTopic(food.id, { name: 'FOOD' })
  await repo.setTopicArchived(food.id, true)
  await expect(repo.createTopic({ name: 'food' })).rejects.toThrow('archived')
})

it('the database itself blocks duplicates created at the same moment', async () => {
  const { repo } = freshRepo()
  const results = await Promise.allSettled([repo.createTopic({ name: 'Fuel' }), repo.createTopic({ name: 'fuel' })])
  expect(results.filter((r) => r.status === 'fulfilled')).toHaveLength(1)
  expect(await repo.listTopics()).toHaveLength(1)
})

it('archiving keeps past expenses', async () => {
  const { repo } = freshRepo()
  const t = await repo.createTopic({ name: 'Gym' })
  await repo.addExpense({ amount: 500, topicId: t.id, expenseDate: '2026-01-05' })
  await repo.setTopicArchived(t.id, true)
  expect((await repo.listExpenses())[0]!.topicId).toBe(t.id)
  expect((await repo.listTopics())[0]!.isArchived).toBe(true)
})

it('deleting a used topic requires moving its expenses', async () => {
  const { repo } = freshRepo()
  const a = await repo.createTopic({ name: 'Cabs' })
  const b = await repo.createTopic({ name: 'Travel' })
  await repo.addExpense({ amount: 200, topicId: a.id, expenseDate: '2026-01-05' })
  await expect(repo.deleteTopic(a.id)).rejects.toThrow('Choose a topic')
  await expect(repo.deleteTopic(a.id, a.id)).rejects.toThrow('Choose a topic')
  expect(await repo.listTopics()).toHaveLength(2)
  await repo.deleteTopic(a.id, b.id)
  expect(await repo.listTopics()).toHaveLength(1)
  expect(await repo.countTopicExpenses(b.id)).toBe(1)
})

it('adds, edits and deletes expenses, rejecting bad values', async () => {
  const { repo } = freshRepo()
  const t = await repo.createTopic({ name: 'Food' })
  const good = { amount: 120.5, topicId: t.id, expenseDate: '2026-01-05', description: ' Lunch ', paymentMode: 'UPI' }
  const e = await repo.addExpense(good)
  expect(e).toMatchObject({ amount: 120.5, description: 'Lunch', paymentMode: 'UPI' })
  for (const bad of [{ amount: 0 }, { amount: -1 }, { amount: 1.999 }, { expenseDate: '2026-02-30' }, { topicId: '' }]) {
    await expect(repo.addExpense({ ...good, ...bad })).rejects.toThrow()
  }
  await repo.updateExpense(e.id, { ...good, amount: 99, description: '' })
  const after = await repo.getExpense(e.id)
  expect(after).toMatchObject({ amount: 99, createdAt: e.createdAt })
  expect(after).not.toHaveProperty('description')
  await repo.deleteExpense(e.id)
  expect(await repo.listExpenses()).toEqual([])
})

it('manages custom payment modes', async () => {
  const { repo } = freshRepo()
  await repo.addPaymentMode('Wallet')
  await expect(repo.addPaymentMode('upi')).rejects.toThrow('already have')
  await expect(repo.addPaymentMode('wallet ')).rejects.toThrow('already have')
  await repo.removePaymentMode('Wallet')
  expect((await repo.getSettings()).customPaymentModes).toEqual([])
})
