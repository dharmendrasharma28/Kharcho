import { Component, useEffect, type ReactNode } from 'react'
import { HashRouter, Navigate, Route, Routes } from 'react-router-dom'
import { Layout } from './components/Layout'
import { ToastProvider } from './components/toast'
import { Loading } from './components/ui'
import { CloudProvider } from './hooks/cloud'
import { DataProvider, useAppData } from './hooks/data'
import { Dashboard } from './screens/Dashboard'
import { AddExpenseScreen, EditExpenseScreen } from './screens/ExpenseScreen'
import { HistoryScreen } from './screens/History'
import { InstallScreen } from './screens/Install'
import { ReportsScreen } from './screens/Reports'
import { SettingsScreen } from './screens/Settings'
import { TopicsScreen } from './screens/Topics'
import { WelcomeScreen } from './screens/Welcome'

class ErrorBoundary extends Component<{ children: ReactNode }, { error: Error | null }> {
  state = { error: null as Error | null }
  static getDerivedStateFromError(error: Error) {
    return { error }
  }
  render() {
    if (!this.state.error) return this.props.children
    return (
      <div role="alert" className="mx-auto max-w-lg p-6">
        <div className="card">
          <h1 className="mb-2 text-xl font-bold">The app could not open</h1>
          <p>
            Your saved expenses have not been changed. Reload to try again. If this keeps happening, check that the
            browser is not in private mode and that the device has free storage.
          </p>
          <button type="button" className="btn-primary mt-4" onClick={() => location.reload()}>
            Reload
          </button>
          <p className="mt-4 text-sm break-words text-muted">{this.state.error.message}</p>
        </div>
      </div>
    )
  }
}

/** Applies the theme setting and keeps the browser bar colour in step. */
function Theme() {
  const { theme } = useAppData().settings
  useEffect(() => {
    const media = matchMedia('(prefers-color-scheme: dark)')
    const apply = () => {
      const dark = theme === 'dark' || (theme === 'system' && media.matches)
      document.documentElement.dataset.theme = dark ? 'dark' : 'light'
      const bg = getComputedStyle(document.documentElement).getPropertyValue('--bg').trim()
      document.querySelector('meta[name="theme-color"]')?.setAttribute('content', bg)
    }
    try {
      localStorage.setItem('theme', theme)
    } catch {
      // Only affects the colour shown while the app is starting.
    }
    apply()
    media.addEventListener('change', apply)
    return () => media.removeEventListener('change', apply)
  }, [theme])
  return null
}

export function App() {
  return (
    <ErrorBoundary>
      <DataProvider
        fallback={
          <div className="app-column p-4">
            <Loading className="h-96" />
          </div>
        }
      >
        <Theme />
        <HashRouter>
          <ToastProvider>
            <CloudProvider>
            <Routes>
              <Route element={<Layout />}>
                <Route index element={<Dashboard />} />
                <Route path="welcome" element={<WelcomeScreen />} />
                <Route path="history" element={<HistoryScreen />} />
                <Route path="add" element={<AddExpenseScreen />} />
                <Route path="expense/:id" element={<EditExpenseScreen />} />
                <Route path="reports" element={<ReportsScreen />} />
                <Route path="topics" element={<TopicsScreen />} />
                <Route path="settings" element={<SettingsScreen />} />
                <Route path="install" element={<InstallScreen />} />
                <Route path="*" element={<Navigate to="/" replace />} />
              </Route>
            </Routes>
            </CloudProvider>
          </ToastProvider>
        </HashRouter>
      </DataProvider>
    </ErrorBoundary>
  )
}
