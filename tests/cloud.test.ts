import { beforeEach, describe, expect, it, vi } from 'vitest'
import { backupToDrive, connectDrive, deleteDriveBackups, KEEP_BACKUPS } from '../src/db/cloud'
import { createDrive, SignInExpired, type Drive } from '../src/lib/drive'
import { freshRepo } from './helpers'

/** One Google account's storage, held in memory. */
function fakeAccount(email = 'me@gmail.com') {
  const files = new Map<string, { content: string; at: number; expenses: number }>()
  let clock = Date.parse('2026-01-01T00:00:00Z')
  let next = 1
  const drive: Drive = {
    email: async () => email,
    list: async () =>
      [...files]
        .sort((a, b) => b[1].at - a[1].at)
        .map(([id, f]) => ({ id, modifiedTime: new Date(f.at).toISOString(), expenses: f.expenses })),
    read: async (id) => files.get(id)!.content,
    create: async (_name, content, expenses) => {
      const id = `f${next++}`
      files.set(id, { content, expenses, at: (clock += 1000) })
      return id
    },
    update: async (id, content, expenses) => {
      if (!files.has(id)) return false
      files.set(id, { content, expenses, at: (clock += 1000) })
      return true
    },
    remove: async (id) => void files.delete(id),
  }
  return { files, drive }
}

type Repo = ReturnType<typeof freshRepo>['repo']
async function addExpenses(repo: Repo, topicName: string, amounts: number[]) {
  const existing = (await repo.listTopics()).find((t) => t.name === topicName)
  const topic = existing ?? (await repo.createTopic({ name: topicName }))
  for (const amount of amounts) await repo.addExpense({ amount, topicId: topic.id, expenseDate: '2026-01-05' })
}
const amounts = async (repo: Repo) => (await repo.listExpenses()).map((e) => e.amount).sort((a, b) => a - b)

let google: ReturnType<typeof fakeAccount>
beforeEach(() => {
  google = fakeAccount()
})

it('restores the last backup when the app first opens on a new phone', async () => {
  const phone = freshRepo().repo
  await addExpenses(phone, 'Food', [10, 20.5])
  await phone.updateSettings({ currency: 'USD' })
  expect(await connectDrive(phone, google.drive)).toEqual({ kind: 'connected' })
  expect(await backupToDrive(phone, google.drive)).toBe(true)

  const newPhone = freshRepo().repo
  expect(await connectDrive(newPhone, google.drive)).toEqual({ kind: 'restored', expenses: 2 })
  expect(await amounts(newPhone)).toEqual([10, 20.5])
  const s = await newPhone.getSettings()
  expect(s).toMatchObject({ currency: 'USD', welcomed: true, cloud: { email: 'me@gmail.com' } })
  // Nothing new to back up straight after restoring.
  expect(s.cloud!.signature).toBe(await newPhone.dataSignature())
})

it('never overwrites a good backup from an empty app', async () => {
  const phone = freshRepo().repo
  await addExpenses(phone, 'Food', [10])
  await connectDrive(phone, google.drive)
  await backupToDrive(phone, google.drive)
  const empty = freshRepo().repo
  await empty.updateSettings({ cloud: { email: 'me@gmail.com' } })
  expect(await backupToDrive(empty, google.drive)).toBe(false)
  expect(google.files.size).toBe(1)
})

it('asks first when both this device and Google have data, and keeps both backups', async () => {
  const a = freshRepo().repo
  await addExpenses(a, 'Food', [10])
  await connectDrive(a, google.drive)
  await backupToDrive(a, google.drive)

  const b = freshRepo().repo
  await addExpenses(b, 'Food', [99])
  const result = await connectDrive(b, google.drive)
  expect(result.kind).toBe('choose')
  expect(await amounts(b)).toEqual([99])
  await backupToDrive(b, google.drive)
  expect(google.files.size).toBe(2)
  if (result.kind === 'choose') await b.restoreBackup(result.backup, 'merge')
  expect(await amounts(b)).toEqual([10, 99])
  expect((await b.getSettings()).cloud?.email).toBe('me@gmail.com')
})

it('writes one file a day and keeps a limited history', async () => {
  const { repo } = freshRepo()
  await addExpenses(repo, 'Food', [1])
  await connectDrive(repo, google.drive)
  await backupToDrive(repo, google.drive, new Date(2026, 0, 1, 9))
  await backupToDrive(repo, google.drive, new Date(2026, 0, 1, 21))
  expect(google.files.size).toBe(1)
  for (let day = 2; day <= 15; day++) await backupToDrive(repo, google.drive, new Date(2026, 0, day, 9))
  expect(google.files.size).toBe(KEEP_BACKUPS)
  // A file removed from Google is written again.
  google.files.clear()
  await backupToDrive(repo, google.drive, new Date(2026, 0, 15, 22))
  expect(google.files.size).toBe(1)
})

describe('deleting Google backups', () => {
  async function phoneWithBackups() {
    const { repo } = freshRepo()
    await addExpenses(repo, 'Food', [10, 20])
    await connectDrive(repo, google.drive)
    for (let day = 1; day <= 3; day++) await backupToDrive(repo, google.drive, new Date(2026, 0, day, 9))
    return repo
  }

  it('removes them all, unlinks Google and keeps the expenses on the device', async () => {
    const repo = await phoneWithBackups()
    expect(await deleteDriveBackups(repo, google.drive)).toBe(3)
    expect(google.files.size).toBe(0)
    expect((await repo.getSettings()).cloud).toBeUndefined()
    expect(await amounts(repo)).toEqual([10, 20])
    // Nothing is uploaded again by the automatic backup.
    expect(await backupToDrive(repo, google.drive)).toBe(false)
  })

  it('refuses when a different Google account was signed in', async () => {
    const repo = await phoneWithBackups()
    const other = fakeAccount('other@gmail.com')
    await other.drive.create('x', '{}', 1)
    await expect(deleteDriveBackups(repo, other.drive)).rejects.toThrow('Nothing was deleted')
    expect(other.files.size).toBe(1)
    expect(google.files.size).toBe(3)
  })

  it('stays linked and says so when it stops half way', async () => {
    const repo = await phoneWithBackups()
    let calls = 0
    const flaky: Drive = {
      ...google.drive,
      remove: async (id) => {
        if (++calls === 2) throw new Error('network')
        await google.drive.remove(id)
      },
    }
    await expect(deleteDriveBackups(repo, flaky)).rejects.toThrow('Only some')
    expect((await repo.getSettings()).cloud?.email).toBe('me@gmail.com')
    expect(await deleteDriveBackups(repo, google.drive)).toBe(2)
  })

  it('a fresh start leaves nothing to restore', async () => {
    const repo = await phoneWithBackups()
    await deleteDriveBackups(repo, google.drive)
    await repo.eraseAll()
    expect(await repo.isEmpty()).toBe(true)
    expect(await connectDrive(repo, google.drive)).toEqual({ kind: 'connected' })
    expect(await repo.isEmpty()).toBe(true)
  })
})

it('notices every kind of change', async () => {
  const { repo } = freshRepo()
  await addExpenses(repo, 'Food', [1, 2])
  const seen = new Set([await repo.dataSignature()])
  const changed = async (what: string) => {
    const s = await repo.dataSignature()
    expect(seen.has(s), what).toBe(false)
    seen.add(s)
  }
  const [first] = await repo.listExpenses()
  const pause = () => new Promise((r) => setTimeout(r, 3))
  await pause()
  await repo.updateExpense(first!.id, { ...first!, amount: 5 })
  await changed('edit')
  await repo.deleteExpense(first!.id)
  await changed('delete')
  await pause()
  await repo.createTopic({ name: 'Rent' })
  await changed('new topic')
  await repo.updateSettings({ currency: 'EUR' })
  await changed('currency')
  const before = await repo.dataSignature()
  await repo.updateSettings({ theme: 'dark', lastBackupAt: 'x' })
  expect(await repo.dataSignature()).toBe(before)
})

it('a damaged Google backup changes nothing', async () => {
  await google.drive.create('x', '{"format":"expense-tracker-backup","version":1}', 3)
  const { repo } = freshRepo()
  await expect(connectDrive(repo, google.drive)).rejects.toThrow('damaged')
  expect(await repo.isEmpty()).toBe(true)
})

describe('Drive requests', () => {
  const reply = (status: number, body: unknown = {}) =>
    vi.fn<typeof fetch>(async () => new Response(JSON.stringify(body), { status }))

  it('upload to the hidden app folder with the content intact', async () => {
    const fetcher = reply(200, { id: 'abc' })
    expect(await createDrive('T', fetcher).create('b.json', '{"note":"₹ चाय"}', 7)).toBe('abc')
    const [url, init] = fetcher.mock.calls[0]!
    expect(url).toBe('https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&fields=id')
    expect(init).toMatchObject({ method: 'POST', headers: { Authorization: 'Bearer T' } })
    expect(init!.body).toContain('"parents":["appDataFolder"]')
    expect(init!.body).toContain('{"note":"₹ चाय"}')
  })
  it('explain what went wrong', async () => {
    await expect(createDrive('T', reply(401)).list()).rejects.toBeInstanceOf(SignInExpired)
    await expect(createDrive('T', reply(403, 'storageQuotaExceeded')).list()).rejects.toThrow('storage is full')
    await expect(createDrive('T', reply(500)).list()).rejects.toThrow('500')
    const offline = vi.fn<typeof fetch>(async () => Promise.reject(new TypeError('x')))
    await expect(createDrive('T', offline).list()).rejects.toThrow('internet connection')
    expect(await createDrive('T', reply(404)).update('gone', '{}', 1)).toBe(false)
  })
})
