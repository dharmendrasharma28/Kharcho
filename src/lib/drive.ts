import { GOOGLE_API } from '../config/google'
import { UserError } from './types'

export interface DriveBackup {
  id: string
  modifiedTime: string
  /** Number of expenses inside, when known. */
  expenses?: number
}

/** The parts of Google Drive the backup logic needs. Tests supply an in-memory version. */
export interface Drive {
  email(): Promise<string>
  /** Newest first. */
  list(): Promise<DriveBackup[]>
  read(id: string): Promise<string>
  create(name: string, content: string, expenses: number): Promise<string>
  /** Returns false if the file no longer exists. */
  update(id: string, content: string, expenses: number): Promise<boolean>
  remove(id: string): Promise<void>
}

/** Google no longer accepts the sign-in, so the user has to reconnect. */
export class SignInExpired extends UserError {}

class HttpError extends Error {
  constructor(readonly status: number) {
    super(`Google Drive answered ${status}`)
  }
}

export function createDrive(token: string, fetcher: typeof fetch = (...a) => fetch(...a)): Drive {
  async function call(path: string, init: RequestInit = {}): Promise<Response> {
    let response: Response
    try {
      response = await fetcher(GOOGLE_API + path, {
        ...init,
        headers: { ...init.headers, Authorization: `Bearer ${token}` },
      })
    } catch {
      throw new UserError('Google could not be reached. Check your internet connection, then try again.')
    }
    if (response.ok) return response
    if (response.status === 401) throw new SignInExpired('Your Google sign-in has expired. Tap the button to sign in again.')
    if (response.status === 403) {
      const reason = await response.text().catch(() => '')
      if (/storageQuotaExceeded/.test(reason)) throw new UserError('Your Google storage is full. Free some space, then try again.')
      if (/accessNotConfigured|SERVICE_DISABLED/.test(reason)) {
        throw new UserError('Google Drive is not switched on for this app yet. See step 2 in docs/GOOGLE_BACKUP.md.')
      }
      throw new UserError('Google did not allow this. Connect again and allow access when asked.')
    }
    throw new HttpError(response.status)
  }

  /** Metadata and content travel in one request, so they cannot get out of step. */
  const multipart = (metadata: object, content: string): RequestInit => {
    const boundary = `backup-${crypto.getRandomValues(new Uint32Array(4)).join('')}`
    return {
      headers: { 'Content-Type': `multipart/related; boundary=${boundary}` },
      body:
        `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(metadata)}\r\n` +
        `--${boundary}\r\nContent-Type: application/json\r\n\r\n${content}\r\n--${boundary}--`,
    }
  }

  return {
    async email() {
      const r = await call('/drive/v3/about?fields=user(emailAddress)')
      return ((await r.json()) as { user: { emailAddress: string } }).user.emailAddress
    },
    async list() {
      const query = 'spaces=appDataFolder&orderBy=modifiedTime%20desc&pageSize=100&fields=files(id,modifiedTime,appProperties)'
      const { files } = (await (await call(`/drive/v3/files?${query}`)).json()) as {
        files: { id: string; modifiedTime: string; appProperties?: { expenses?: string } }[]
      }
      return files.map((f) => ({
        id: f.id,
        modifiedTime: f.modifiedTime,
        ...(f.appProperties?.expenses ? { expenses: Number(f.appProperties.expenses) } : {}),
      }))
    },
    async read(id) {
      return (await call(`/drive/v3/files/${encodeURIComponent(id)}?alt=media`)).text()
    },
    async create(name, content, expenses) {
      const metadata = { name, parents: ['appDataFolder'], appProperties: { expenses: String(expenses) } }
      const r = await call('/upload/drive/v3/files?uploadType=multipart&fields=id', {
        method: 'POST',
        ...multipart(metadata, content),
      })
      return ((await r.json()) as { id: string }).id
    },
    async update(id, content, expenses) {
      try {
        await call(`/upload/drive/v3/files/${encodeURIComponent(id)}?uploadType=multipart&fields=id`, {
          method: 'PATCH',
          ...multipart({ appProperties: { expenses: String(expenses) } }, content),
        })
        return true
      } catch (e) {
        if (e instanceof HttpError && e.status === 404) return false
        throw e
      }
    },
    async remove(id) {
      try {
        await call(`/drive/v3/files/${encodeURIComponent(id)}`, { method: 'DELETE' })
      } catch (e) {
        // Already gone, for example deleted from another device.
        if (!(e instanceof HttpError && e.status === 404)) throw e
      }
    },
  }
}
