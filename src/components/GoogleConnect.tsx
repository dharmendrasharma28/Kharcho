import { useEffect, useState } from 'react'
import { isGoogleConfigured } from '../config/google'
import { useOnline } from '../hooks/browser'
import { useCloud } from '../hooks/cloud'
import { loadGoogle } from '../lib/googleAuth'
import { ErrorNote } from './ui'

/** Asks for a Gmail address and opens Google sign-in for it. */
export function GoogleConnect() {
  const { connect, busy, error } = useCloud()
  const online = useOnline()
  const [email, setEmail] = useState('')
  const [invalid, setInvalid] = useState(false)

  useEffect(() => {
    if (isGoogleConfigured && online) loadGoogle().catch(() => {})
  }, [online])

  if (!isGoogleConfigured) {
    return (
      <p className="rounded-xl bg-sunken p-3 text-[15px]">
        Google backup is built in but not switched on yet. The person who publishes this app needs to add a Google client
        ID once. The steps are in docs/GOOGLE_BACKUP.md.
      </p>
    )
  }
  return (
    <form
      noValidate
      onSubmit={(e) => {
        e.preventDefault()
        const value = email.trim()
        const ok = /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)
        setInvalid(!ok)
        if (ok) void connect(value)
      }}
    >
      <label className="label" htmlFor="google-email">
        Gmail address
      </label>
      <input
        id="google-email"
        type="email"
        inputMode="email"
        autoComplete="email"
        autoCapitalize="none"
        className="field"
        placeholder="you@gmail.com"
        value={email}
        onChange={(e) => {
          setEmail(e.target.value)
          setInvalid(false)
        }}
        aria-invalid={invalid}
        aria-describedby={invalid ? 'google-email-error' : undefined}
      />
      {invalid && <ErrorNote id="google-email-error">Enter your full Gmail address, such as you@gmail.com.</ErrorNote>}
      <button type="submit" className="btn-primary mt-3 w-full" disabled={busy || !online}>
        {busy ? 'Connecting…' : 'Continue with Google'}
      </button>
      {!online && <p className="mt-1.5 text-sm text-muted">Connect to the internet to use Google backup.</p>}
      {error && <ErrorNote>{error}</ErrorNote>}
    </form>
  )
}
