import { useSyncExternalStore } from 'react'
import { GOOGLE_CLIENT_ID, GOOGLE_SCOPE, GOOGLE_SIGN_IN } from '../config/google'
import { UserError } from './types'

/**
 * Google sign-in through Google's own library. Without a server, Google issues access for about one
 * hour at a time, and renewing it needs a tap from the user.
 */
interface TokenResponse {
  access_token?: string
  expires_in?: string | number
  scope?: string
  error?: string
}
interface TokenClient {
  requestAccessToken(): void
}
interface GoogleOAuth {
  initTokenClient(config: {
    client_id: string
    scope: string
    prompt: string
    login_hint?: string
    callback: (r: TokenResponse) => void
    error_callback: (e: { type: string }) => void
  }): TokenClient
}
const getLibrary = () =>
  (window as { google?: { accounts?: { oauth2?: GoogleOAuth } } }).google?.accounts?.oauth2

let loading: Promise<void> | null = null
/** Loads Google's library. Called before the button is tapped, because browsers block late popups. */
export function loadGoogle(): Promise<void> {
  if (getLibrary()) return Promise.resolve()
  loading ??= new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.src = `${GOOGLE_SIGN_IN}client`
    script.async = true
    script.onload = () => resolve()
    script.onerror = () => {
      loading = null
      script.remove()
      reject(new UserError('Google could not be reached. Check your internet connection, then try again.'))
    }
    document.head.append(script)
  })
  return loading
}

// The token stays in this tab's session storage, so it survives a reload and is gone when the app closes.
const KEY = 'google-token'
const listeners = new Set<() => void>()

export function getToken(): string | null {
  try {
    const saved = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { token: string; expiresAt: number } | null
    return saved && saved.expiresAt > Date.now() ? saved.token : null
  } catch {
    return null
  }
}
function setToken(token: string | null, seconds = 0) {
  try {
    // Stop using it a minute early, so it cannot expire in the middle of an upload.
    if (token) sessionStorage.setItem(KEY, JSON.stringify({ token, expiresAt: Date.now() + (seconds - 60) * 1000 }))
    else sessionStorage.removeItem(KEY)
  } finally {
    listeners.forEach((l) => l())
  }
}
export const forgetToken = () => setToken(null)

export const useGoogleToken = () =>
  useSyncExternalStore((notify) => {
    listeners.add(notify)
    const timer = setInterval(notify, 30_000)
    return () => {
      listeners.delete(notify)
      clearInterval(timer)
    }
  }, getToken)

/** Opens Google's sign-in window. Must be called from a tap. */
export async function signIn(email: string | undefined): Promise<string> {
  await loadGoogle()
  const library = getLibrary()
  if (!library) throw new UserError('Google sign-in did not load. Reload the app, then try again.')
  return new Promise((resolve, reject) => {
    library
      .initTokenClient({
        client_id: GOOGLE_CLIENT_ID,
        scope: GOOGLE_SCOPE,
        // Ask for consent only the first time.
        prompt: '',
        ...(email ? { login_hint: email } : {}),
        callback: (r) => {
          if (r.access_token && r.scope?.split(' ').includes(GOOGLE_SCOPE)) {
            setToken(r.access_token, Number(r.expires_in ?? 3600))
            resolve(r.access_token)
          } else {
            reject(new UserError('Google backup needs your permission. Connect again and allow access when asked.'))
          }
        },
        error_callback: (e) =>
          reject(
            new UserError(
              e.type === 'popup_failed_to_open'
                ? 'The Google window was blocked. Allow pop-ups for this app, then try again.'
                : 'Google sign-in was closed before it finished.',
            ),
          ),
      })
      .requestAccessToken()
  })
}
