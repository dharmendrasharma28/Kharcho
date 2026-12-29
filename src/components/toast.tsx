import { CircleCheck } from 'lucide-react'
import { createContext, useCallback, useContext, useRef, useState, type ReactNode } from 'react'

interface Toast {
  text: string
  action?: { label: string; run: () => void }
}
const Context = createContext<(t: Toast) => void>(() => {})
export const useToast = () => useContext(Context)

export function ToastProvider({ children }: { children: ReactNode }) {
  const [toast, setToast] = useState<Toast | null>(null)
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined)
  const show = useCallback((t: Toast) => {
    clearTimeout(timer.current)
    setToast(t)
    timer.current = setTimeout(() => setToast(null), t.action ? 6000 : 4000)
  }, [])
  return (
    <Context value={show}>
      {children}
      <div
        aria-live="polite"
        className="pointer-events-none fixed inset-x-0 bottom-[calc(6.5rem+env(safe-area-inset-bottom))] z-40 flex justify-center px-4 lg:bottom-8"
      >
        {toast && (
          <div className="pointer-events-auto flex min-h-12 max-w-md items-center gap-2.5 rounded-xl bg-ink px-4 py-2 font-medium text-bg shadow-lg">
            <CircleCheck size={20} className="shrink-0" aria-hidden />
            <span>{toast.text}</span>
            {toast.action && (
              <button
                type="button"
                className="-mr-2 min-h-11 shrink-0 rounded-lg px-2 font-bold underline underline-offset-4"
                onClick={() => {
                  setToast(null)
                  toast.action?.run()
                }}
              >
                {toast.action.label}
              </button>
            )}
          </div>
        )}
      </div>
    </Context>
  )
}
