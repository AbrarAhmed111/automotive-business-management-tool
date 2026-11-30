'use client'

import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

/** Offset of the sticky top bar; a section counts as "current" once its top passes this line. */
const TOP_OFFSET = 96

/** Settings sidebar that highlights the section currently in view (scroll spy). */
export function SettingsNav({ items }: { items: readonly (readonly [id: string, label: string])[] }) {
  const [active, setActive] = useState<string>(items[0]?.[0] ?? '')
  // After a click, keep the clicked item highlighted while the page scrolls to it. Sections near
  // the end can't reach the top line, so scroll position alone would pick a later one.
  const lockedUntil = useRef(0)

  useEffect(() => {
    let frame = 0
    const update = () => {
      frame = 0
      if (Date.now() < lockedUntil.current) return
      const sections = items
        .map(([id]) => document.getElementById(id))
        .filter((el): el is HTMLElement => !!el)
      if (!sections.length) return
      // At the very bottom the last sections may never reach the top line: pick the last one.
      const last = sections[sections.length - 1]
      if (last.getBoundingClientRect().bottom <= window.innerHeight + 2) {
        setActive(last.id)
        return
      }
      let current = sections[0].id
      for (const s of sections) {
        if (s.getBoundingClientRect().top - TOP_OFFSET <= 1) current = s.id
        else break
      }
      setActive(current)
    }
    const onScroll = () => {
      if (Date.now() < lockedUntil.current) {
        // Still scrolling from a click: extend the hold until scrolling stops.
        lockedUntil.current = Date.now() + 150
        return
      }
      if (!frame) frame = requestAnimationFrame(update)
    }
    // Capture phase so it works whichever element scrolls (window or the app's main area).
    window.addEventListener('scroll', onScroll, { capture: true, passive: true })
    window.addEventListener('resize', onScroll, { passive: true })
    update()
    return () => {
      window.removeEventListener('scroll', onScroll, { capture: true })
      window.removeEventListener('resize', onScroll)
      if (frame) cancelAnimationFrame(frame)
    }
  }, [items])

  return (
    <nav className="no-print hidden lg:block" aria-label="Settings sections">
      <ul className="sticky top-20 space-y-0.5 text-sm">
        {items.map(([id, label]) => {
          const isActive = active === id
          return (
            <li key={id}>
              <a
                href={`#${id}`}
                onClick={() => {
                  lockedUntil.current = Date.now() + 600
                  setActive(id)
                }}
                aria-current={isActive ? 'location' : undefined}
                className={cn(
                  'block rounded-md px-2.5 py-1.5 transition-colors',
                  isActive
                    ? 'bg-muted font-medium text-foreground'
                    : 'text-muted-foreground hover:bg-muted/60 hover:text-foreground',
                )}
              >
                {label}
              </a>
            </li>
          )
        })}
      </ul>
    </nav>
  )
}
