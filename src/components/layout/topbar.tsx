'use client'

import { useEffect, useState, useTransition } from 'react'
import { usePathname, useRouter } from 'next/navigation'
import { useTheme } from '@/components/theme'
import {
  Search,
  Plus,
  Sun,
  Moon,
  Monitor,
  LogOut,
  KeyRound,
  CarFront,
  Container,
  ShoppingCart,
  Receipt,
  ArrowLeftRight,
  BadgeDollarSign,
  Wallet,
  Users,
  Truck,
  Loader2,
} from 'lucide-react'
import { Button } from '@/components/ui/button'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuShortcut,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import {
  Command,
  CommandDialog,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from '@/components/ui/command'
import { ALL_NAV, isActive } from './nav'
import { useForms, type FormKind } from '@/components/forms/form-host'
import { searchAll, type SearchHit } from '@/lib/actions/records'
import { logout } from '@/lib/actions/auth'
import type { SessionUser } from '@/lib/auth/session'

export const QUICK_ADD: { kind: FormKind; label: string; icon: typeof CarFront; key?: string }[] = [
  { kind: 'vehicle', label: 'Vehicle', icon: CarFront, key: 'V' },
  { kind: 'container', label: 'Container', icon: Container },
  { kind: 'purchase', label: 'Purchase', icon: ShoppingCart },
  { kind: 'expense', label: 'Expense', icon: Receipt, key: 'E' },
  { kind: 'investment', label: 'Investment (PKR → JPY)', icon: ArrowLeftRight },
  { kind: 'sale', label: 'Sale', icon: BadgeDollarSign },
  { kind: 'payment', label: 'Payment', icon: Wallet, key: 'P' },
  { kind: 'buyer', label: 'Buyer', icon: Users },
  { kind: 'supplier', label: 'Supplier', icon: Truck },
]

const KIND_ICON: Record<string, typeof CarFront> = {
  vehicle: CarFront,
  container: Container,
  sale: BadgeDollarSign,
  buyer: Users,
  supplier: Truck,
  payment: Wallet,
  purchase: ShoppingCart,
  expense: Receipt,
}

function CommandMenu({ open, setOpen }: { open: boolean; setOpen: (v: boolean) => void }) {
  const router = useRouter()
  const { open: openForm } = useForms()
  const [term, setTerm] = useState('')
  const [hits, setHits] = useState<SearchHit[]>([])
  const [pending, start] = useTransition()

  useEffect(() => {
    const t = term.trim()
    if (!t) return
    const id = setTimeout(() => start(async () => setHits(await searchAll(t))), 160)
    return () => clearTimeout(id)
  }, [term])

  const go = (href: string) => {
    setOpen(false)
    setTerm('')
    router.push(href)
  }
  const shown = term.trim() ? hits : []

  return (
    <CommandDialog open={open} onOpenChange={setOpen} title="Search" description="Search records or jump to a page">
      <Command loop>
      <CommandInput placeholder="Search vehicles, chassis, containers, BL, buyers, payments…" value={term} onValueChange={setTerm} />
      <CommandList className="max-h-[min(60vh,440px)]">
        <CommandEmpty>{pending ? 'Searching…' : 'No results.'}</CommandEmpty>
        {pending && term && (
          <div className="flex items-center gap-2 px-3 py-2 text-xs text-muted-foreground">
            <Loader2 className="size-3 animate-spin" /> Searching…
          </div>
        )}
        {shown.length > 0 && (
          <CommandGroup heading="Records">
            {shown.map(h => {
              const Icon = KIND_ICON[h.kind] ?? Search
              return (
                <CommandItem key={h.kind + h.id} value={`${h.code} ${h.title} ${h.subtitle} ${h.id}`} onSelect={() => go(h.href)}>
                  <Icon className="text-muted-foreground" />
                  <span className="num font-medium">{h.code}</span>
                  <span className="truncate">{h.title}</span>
                  <span className="ml-auto truncate text-xs text-muted-foreground">{h.subtitle}</span>
                </CommandItem>
              )
            })}
          </CommandGroup>
        )}
        <CommandGroup heading="Create">
          {QUICK_ADD.map(q => (
            <CommandItem
              key={q.kind}
              value={`new ${q.label}`}
              onSelect={() => {
                setOpen(false)
                openForm(q.kind)
              }}
            >
              <Plus className="text-muted-foreground" /> New {q.label.toLowerCase()}
            </CommandItem>
          ))}
        </CommandGroup>
        <CommandSeparator />
        <CommandGroup heading="Go to">
          {ALL_NAV.map(n => (
            <CommandItem key={n.href} value={`go ${n.label}`} onSelect={() => go(n.href)}>
              <n.icon className="text-muted-foreground" /> {n.label}
            </CommandItem>
          ))}
        </CommandGroup>
      </CommandList>
      </Command>
    </CommandDialog>
  )
}

export function Topbar({ user, leading }: { user: SessionUser; leading?: React.ReactNode }) {
  const pathname = usePathname()
  const { setTheme, theme } = useTheme()
  const { open: openForm } = useForms()
  const [cmdOpen, setCmdOpen] = useState(false)
  const current = ALL_NAV.filter(n => isActive(pathname, n.href)).sort((a, b) => b.href.length - a.href.length)[0]

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement
      const typing = target.isContentEditable || ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
      if ((e.key === 'k' || e.key === 'K') && (e.metaKey || e.ctrlKey)) {
        e.preventDefault()
        setCmdOpen(o => !o)
      } else if (e.key === '/' && !typing) {
        e.preventDefault()
        setCmdOpen(true)
      } else if (e.altKey && e.shiftKey && !typing) {
        const q = QUICK_ADD.find(x => x.key && e.code === `Key${x.key}`)
        if (q) {
          e.preventDefault()
          openForm(q.kind)
        }
      }
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [openForm])

  const initials = (user.fullName ?? user.email)
    .split(/[\s@.]+/)
    .filter(Boolean)
    .slice(0, 2)
    .map(s => s[0]?.toUpperCase())
    .join('')

  return (
    <header className="no-print sticky top-0 z-30 flex h-14 items-center gap-2 border-b bg-background/85 px-3 backdrop-blur-md supports-[backdrop-filter]:bg-background/70 sm:px-5 lg:px-8">
      {leading}
      <div className="min-w-0 flex-1">
        <span className="truncate text-sm font-medium text-muted-foreground lg:hidden">{current?.label}</span>
        <button
          type="button"
          onClick={() => setCmdOpen(true)}
          className="hidden h-8 w-full max-w-md items-center gap-2 rounded-lg border bg-muted/40 px-2.5 text-sm text-muted-foreground transition-colors hover:bg-muted hover:text-foreground lg:flex"
        >
          <Search className="size-4" />
          <span className="truncate">Search vehicles, chassis, containers, buyers…</span>
          <kbd className="ml-auto rounded border bg-background px-1.5 font-mono text-[10px]">Ctrl K</kbd>
        </button>
      </div>
      <Button variant="ghost" size="icon" className="lg:hidden" onClick={() => setCmdOpen(true)} aria-label="Search">
        <Search />
      </Button>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button size="sm" className="gap-1.5">
            <Plus /> <span className="hidden sm:inline">New</span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel className="text-xs text-muted-foreground">Create</DropdownMenuLabel>
          {QUICK_ADD.map(q => (
            <DropdownMenuItem key={q.kind} onSelect={() => openForm(q.kind)}>
              <q.icon /> {q.label}
              {q.key && <DropdownMenuShortcut>Alt⇧{q.key}</DropdownMenuShortcut>}
            </DropdownMenuItem>
          ))}
        </DropdownMenuContent>
      </DropdownMenu>

      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button variant="ghost" size="icon" className="rounded-full" aria-label="Account menu">
            <span className="grid size-7 place-items-center rounded-full bg-secondary text-[11px] font-semibold ring-1 ring-border">
              {initials || 'O'}
            </span>
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end" className="w-60">
          <DropdownMenuLabel className="font-normal">
            <div className="truncate text-sm font-medium">{user.fullName ?? 'Owner'}</div>
            <div className="truncate text-xs text-muted-foreground">{user.email}</div>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuLabel className="text-xs text-muted-foreground">Theme</DropdownMenuLabel>
          <div className="grid grid-cols-3 gap-1 px-1 pb-1">
            {([
              { v: 'light', icon: Sun, l: 'Light' },
              { v: 'dark', icon: Moon, l: 'Dark' },
              { v: 'system', icon: Monitor, l: 'Auto' },
            ] as const).map(t => (
              <button
                key={t.v}
                type="button"
                onClick={() => setTheme(t.v)}
                className={`flex flex-col items-center gap-1 rounded-md py-1.5 text-[11px] transition-colors hover:bg-muted ${
                  theme === t.v ? 'bg-muted font-medium text-foreground' : 'text-muted-foreground'
                }`}
              >
                <t.icon className="size-4" /> {t.l}
              </button>
            ))}
          </div>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <a href="/settings#security">
              <KeyRound /> Change password
            </a>
          </DropdownMenuItem>
          <DropdownMenuItem
            variant="destructive"
            onSelect={() => {
              void logout()
            }}
          >
            <LogOut /> Sign out
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>

      <CommandMenu open={cmdOpen} setOpen={setCmdOpen} />
    </header>
  )
}
