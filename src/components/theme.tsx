'use client'

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from 'react'
import { THEME_STORAGE_KEY } from '@/lib/theme-script'

export type Theme = 'light' | 'dark' | 'system'

interface ThemeContextValue {
  theme: Theme
  resolvedTheme: 'light' | 'dark'
  setTheme: (theme: Theme) => void
}

const ThemeContext = createContext<ThemeContextValue | null>(null)
const DARK_QUERY = '(prefers-color-scheme: dark)'
const themeListeners = new Set<() => void>()

function readStored(): Theme {
  try {
    const t = localStorage.getItem(THEME_STORAGE_KEY)
    return t === 'light' || t === 'dark' ? t : 'system'
  } catch {
    return 'system'
  }
}

function systemDark() {
  return window.matchMedia(DARK_QUERY).matches
}

function resolve(theme: Theme): 'light' | 'dark' {
  return theme === 'system' ? (systemDark() ? 'dark' : 'light') : theme
}

/** Apply the theme class without animating every colour transition on the page. */
function apply(resolved: 'light' | 'dark') {
  const root = document.documentElement
  if (root.classList.contains('dark') === (resolved === 'dark')) return
  const style = document.createElement('style')
  style.appendChild(document.createTextNode('*,*::before,*::after{transition:none!important}'))
  document.head.appendChild(style)
  root.classList.toggle('dark', resolved === 'dark')
  root.style.colorScheme = resolved
  // Force a reflow, then re-enable transitions on the next frame.
  void window.getComputedStyle(document.body).opacity
  requestAnimationFrame(() => style.remove())
}

// The initial class is set by the init script before hydration; after that, changes are applied
// directly when they happen (choice, OS setting, another tab), so no effect is needed.
function subscribeTheme(cb: () => void) {
  themeListeners.add(cb)
  const onStorage = (e: StorageEvent) => {
    if (e.key !== THEME_STORAGE_KEY) return
    apply(resolve(readStored()))
    cb()
  }
  window.addEventListener('storage', onStorage)
  return () => {
    themeListeners.delete(cb)
    window.removeEventListener('storage', onStorage)
  }
}

function subscribeSystem(cb: () => void) {
  const mq = window.matchMedia(DARK_QUERY)
  const onChange = () => {
    if (readStored() === 'system') apply(resolve('system'))
    cb()
  }
  mq.addEventListener('change', onChange)
  return () => mq.removeEventListener('change', onChange)
}

export function ThemeProvider({ children }: { children: React.ReactNode }) {
  const theme = useSyncExternalStore(subscribeTheme, readStored, () => 'system' as Theme)
  const isDark = useSyncExternalStore(subscribeSystem, systemDark, () => false)
  const resolvedTheme: 'light' | 'dark' = theme === 'system' ? (isDark ? 'dark' : 'light') : theme

  const setTheme = useCallback((next: Theme) => {
    try {
      localStorage.setItem(THEME_STORAGE_KEY, next)
    } catch {}
    apply(resolve(next))
    themeListeners.forEach(l => l())
  }, [])

  const value = useMemo(() => ({ theme, resolvedTheme, setTheme }), [theme, resolvedTheme, setTheme])
  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
}

export function useTheme() {
  const ctx = useContext(ThemeContext)
  if (!ctx) throw new Error('useTheme must be used inside ThemeProvider')
  return ctx
}
