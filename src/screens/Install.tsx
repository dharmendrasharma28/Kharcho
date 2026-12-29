import { Download } from 'lucide-react'
import type { ReactNode } from 'react'
import { PageHeader } from '../components/ui'
import { isIOS, isStandalone, useInstallPrompt } from '../hooks/browser'

function Steps({ title, steps, children }: { title: string; steps: ReactNode[]; children?: ReactNode }) {
  return (
    <section className="card">
      <h2 className="mb-3 text-lg font-bold">{title}</h2>
      {children}
      <ol className="list-decimal space-y-2 pl-5 marker:font-semibold marker:text-accent">
        {steps.map((s, i) => (
          <li key={i} className="pl-1">
            {s}
          </li>
        ))}
      </ol>
    </section>
  )
}

export function InstallScreen() {
  const install = useInstallPrompt()
  const android = (
    <Steps
      key="android"
      title="Android"
      steps={[
        <>Open this page in Chrome.</>,
        <>
          Tap the <b>⋮</b> menu at the top right.
        </>,
        <>
          Tap <b>Add to Home screen</b> or <b>Install app</b>. The wording depends on your browser version.
        </>,
        <>
          Confirm with <b>Install</b> or <b>Add</b>.
        </>,
      ]}
    >
      {install && (
        <button type="button" className="btn-gold mb-4 w-full" onClick={() => void install()}>
          <Download size={20} aria-hidden /> Install now
        </button>
      )}
    </Steps>
  )
  const iphone = (
    <Steps
      key="iphone"
      title="iPhone and iPad"
      steps={[
        <>Open this page in Safari. Other iPhone browsers may not offer the same option.</>,
        <>
          Tap the <b>Share</b> button. In newer iOS versions it can be inside the <b>⋯</b> menu.
        </>,
        <>
          Scroll down and tap <b>Add to Home Screen</b>.
        </>,
        <>
          Tap <b>Add</b>.
        </>,
      ]}
    >
      <p className="mb-3 rounded-xl bg-sunken p-3 text-[15px]">
        <b>Do this before adding expenses.</b> On iPhone, the home screen app and Safari store data separately. If you
        already added expenses in Safari, export a backup there and restore it in the home screen app.
      </p>
    </Steps>
  )
  return (
    <div className="space-y-4">
      <PageHeader title="Put on your home screen" back="/settings" />
      {isStandalone() ? (
        <p className="card font-semibold">You’re already using the home screen app.</p>
      ) : (
        <p className="text-muted">
          This is a web app, so there is no app store download. From the home screen it opens in its own window and works
          offline.
        </p>
      )}
      {isIOS() ? [iphone, android] : [android, iphone]}
      <section className="card">
        <h2 className="mb-2 text-lg font-bold">Removing the app</h2>
        <p>
          Deleting the home screen app or clearing the browser’s site data can erase your expenses. Tap <b>Export backup
          file</b> in Settings first. The file stays on your phone. After installing again, choose{' '}
          <b>Restore from a backup file</b> and pick the newest one.
        </p>
      </section>
    </div>
  )
}
