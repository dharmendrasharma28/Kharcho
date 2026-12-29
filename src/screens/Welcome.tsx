import { Link, Navigate, useNavigate } from 'react-router-dom'
import { BackupFileButton } from '../components/BackupFileButton'
import { APP_NAME } from '../config/app'
import { repo } from '../db/repo'
import { isIOS, isStandalone } from '../hooks/browser'
import { useAppData } from '../hooks/data'

/** Shown the first time the app opens on a device. */
export function WelcomeScreen() {
  const navigate = useNavigate()
  const { settings, topics } = useAppData()
  // Restoring marks the welcome as done, which leads straight to the home screen.
  if (settings.welcomed || topics.length > 0) return <Navigate to="/" replace />
  return (
    <div className="flex min-h-[calc(100dvh-2rem)] flex-col pb-6">
      <header className="pt-8 pb-7">
        <img src="./icon-192.png" alt="" width={72} height={72} />
        <h1 className="mt-5 text-3xl leading-tight font-bold">{APP_NAME}</h1>
        <p className="mt-1 text-lg text-muted">Record what you spend and see where it goes.</p>
      </header>
      {isIOS() && !isStandalone() && (
        <p className="mb-4 rounded-xl bg-gold p-3 font-medium text-on-gold">
          On iPhone, add this app to your home screen before you start.{' '}
          <Link to="/install" className="font-bold underline underline-offset-2">
            Show me how
          </Link>
        </p>
      )}
      <section className="card">
        <h2 className="text-lg font-bold">Used this app before?</h2>
        <p className="mt-1 mb-4 text-[15px] text-muted">
          Choose your newest backup file, and your expenses, topics and settings come back.
        </p>
        <BackupFileButton label="Restore from a backup file" />
      </section>
      <section className="card mt-4">
        <h2 className="text-lg font-bold">No backup file?</h2>
        <p className="mt-1 mb-4 text-[15px] text-muted">Start with an empty app and add your first expense.</p>
        <button
          type="button"
          className="btn-primary w-full"
          onClick={async () => {
            await repo.updateSettings({ welcomed: true })
            navigate('/', { replace: true })
          }}
        >
          Start fresh
        </button>
      </section>
      <p className="mt-auto pt-6 text-sm text-muted">
        {isIOS()
          ? 'Everything stays on this device. The app will remind you to save a backup file.'
          : 'Everything stays on this device. On days you add expenses, a backup file is saved in your Downloads.'}
      </p>
    </div>
  )
}
