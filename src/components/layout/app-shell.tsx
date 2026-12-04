'use client'

import { useEffect, useState } from 'react'
import Link from 'next/link'
import { usePathname } from 'next/navigation'
import { CarFront, PanelLeftClose, PanelLeftOpen, Menu } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetTitle } from '@/components/ui/sheet'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import { NAV, isActive } from './nav'
import { Topbar } from './topbar'
import type { SessionUser } from '@/lib/auth/session'

function Brand({ collapsed, name }: { collapsed?: boolean; name: string }) {
  return (
    <Link href="/" className="flex min-w-0 items-center gap-2.5 rounded-lg outline-none focus-visible:ring-3 focus-visible:ring-ring/50">
      <span className="grid size-8 shrink-0 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm dark:bg-brand dark:text-brand-foreground">
        <CarFront className="size-4.5" />
      </span>
      {!collapsed && (
        <span className="min-w-0">
          <span className="block truncate text-sm font-semibold leading-tight">{name}</span>
          <span className="block text-[11px] leading-tight text-muted-foreground">Business dashboard</span>
        </span>
      )}
    </Link>
  )
}

function NavList({
  collapsed,
  attention,
  onNavigate,
}: {
  collapsed?: boolean
  attention: number
  onNavigate?: () => void
}) {
  const pathname = usePathname()
  return (
    <nav className="flex flex-col gap-4" aria-label="Main">
      {NAV.map(group => (
        <div key={group.label} className="flex flex-col gap-0.5">
          {!collapsed && (
            <div className="px-2.5 pb-1 text-[11px] font-medium uppercase tracking-wider text-muted-foreground/80">
              {group.label}
            </div>
          )}
          {group.items.map(item => {
            const active = isActive(pathname, item.href)
            const Icon = item.icon
            const badge = item.badge === 'attention' && attention > 0 ? attention : null
            const link = (
              <Link
                key={item.href}
                href={item.href}
                onClick={onNavigate}
                aria-current={active ? 'page' : undefined}
                className={cn(
                  'group relative flex h-8 items-center gap-2.5 rounded-lg px-2.5 text-sm text-sidebar-foreground outline-none transition-colors',
                  'hover:bg-sidebar-accent hover:text-sidebar-accent-foreground focus-visible:ring-3 focus-visible:ring-ring/50',
                  active && 'bg-sidebar-accent font-medium text-sidebar-accent-foreground',
                  collapsed && 'justify-center px-0',
                )}
              >
                {active && (
                  <span aria-hidden className="absolute top-1.5 bottom-1.5 left-0 w-0.5 rounded-full bg-brand" />
                )}
                <Icon className={cn('size-4 shrink-0', active ? 'text-foreground' : 'text-muted-foreground group-hover:text-foreground')} />
                {!collapsed && <span className="truncate">{item.label}</span>}
                {badge !== null && (
                  <span
                    className={cn(
                      'num ml-auto rounded-full bg-warning-soft px-1.5 text-[11px] font-semibold text-warning',
                      collapsed && 'absolute -top-0.5 -right-0.5 ml-0 min-w-4 px-1 text-[10px]',
                    )}
                  >
                    {badge}
                  </span>
                )}
              </Link>
            )
            return collapsed ? (
              <Tooltip key={item.href}>
                <TooltipTrigger asChild>{link}</TooltipTrigger>
                <TooltipContent side="right">{item.label}</TooltipContent>
              </Tooltip>
            ) : (
              link
            )
          })}
        </div>
      ))}
    </nav>
  )
}

export function AppShell({
  user,
  businessName,
  attention,
  children,
}: {
  user: SessionUser
  businessName: string
  attention: number
  children: React.ReactNode
}) {
  const [collapsed, setCollapsed] = useState(false)
  const [mobileOpen, setMobileOpen] = useState(false)

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setCollapsed(localStorage.getItem('sidebar-collapsed') === '1')
  }, [])
  const toggle = () => {
    setCollapsed(c => {
      localStorage.setItem('sidebar-collapsed', c ? '0' : '1')
      return !c
    })
  }

  return (
    <div className="flex min-h-dvh">
      <aside
        className={cn(
          'no-print sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-sidebar-border bg-sidebar transition-[width] duration-200 ease-out lg:flex',
          collapsed ? 'w-[60px]' : 'w-60',
        )}
      >
        <div className={cn('flex h-14 items-center px-3', collapsed && 'justify-center px-0')}>
          <Brand collapsed={collapsed} name={businessName} />
        </div>
        <div className="scrollbar-thin flex-1 overflow-y-auto px-2.5 py-3">
          <NavList collapsed={collapsed} attention={attention} />
        </div>
        <div className={cn('border-t border-sidebar-border p-2', collapsed && 'flex justify-center')}>
          <Button
            variant="ghost"
            size={collapsed ? 'icon' : 'sm'}
            className={cn('text-muted-foreground', !collapsed && 'w-full justify-start')}
            onClick={toggle}
            aria-label={collapsed ? 'Expand sidebar' : 'Collapse sidebar'}
          >
            {collapsed ? <PanelLeftOpen /> : <PanelLeftClose />}
            {!collapsed && 'Collapse'}
          </Button>
        </div>
      </aside>

      <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
        <SheetContent side="left" className="w-72 gap-0 bg-sidebar p-0">
          <SheetTitle className="sr-only">Navigation</SheetTitle>
          <div className="flex h-14 items-center px-4">
            <Brand name={businessName} />
          </div>
          <div className="flex-1 overflow-y-auto px-3 py-3">
            <NavList attention={attention} onNavigate={() => setMobileOpen(false)} />
          </div>
        </SheetContent>
      </Sheet>

      <div className="flex min-w-0 flex-1 flex-col">
        <Topbar
          user={user}
          leading={
            <Button
              variant="ghost"
              size="icon"
              className="lg:hidden"
              onClick={() => setMobileOpen(true)}
              aria-label="Open navigation"
            >
              <Menu />
            </Button>
          }
        />
        <main className="print-full mx-auto w-full max-w-[1600px] flex-1 px-4 py-5 sm:px-6 lg:px-8 lg:py-7">
          {children}
        </main>
      </div>
    </div>
  )
}
