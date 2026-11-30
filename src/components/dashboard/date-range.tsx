'use client'

import { useState, useTransition } from 'react'
import { usePathname, useRouter, useSearchParams } from 'next/navigation'
import { CalendarRange, Loader2 } from 'lucide-react'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Input } from '@/components/ui/input'
import { Button } from '@/components/ui/button'
import { RANGE_PRESETS } from '@/lib/range'

export function DateRangeFilter({ preset, from, to }: { preset: string; from: string | null; to: string | null }) {
  const router = useRouter()
  const pathname = usePathname()
  const params = useSearchParams()
  const [pending, start] = useTransition()
  const [f, setF] = useState(from ?? '')
  const [t, setT] = useState(to ?? '')

  const push = (next: Record<string, string | null>) => {
    const sp = new URLSearchParams(params.toString())
    for (const [k, v] of Object.entries(next)) {
      if (v) sp.set(k, v)
      else sp.delete(k)
    }
    start(() => router.push(`${pathname}?${sp.toString()}`, { scroll: false }))
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {pending && <Loader2 className="size-4 animate-spin text-muted-foreground" />}
      <Select
        value={preset}
        onValueChange={v => push({ range: v === 'all' ? null : v, from: v === 'custom' ? f || null : null, to: v === 'custom' ? t || null : null })}
      >
        <SelectTrigger className="w-[168px]" aria-label="Date range">
          <CalendarRange className="text-muted-foreground" />
          <SelectValue />
        </SelectTrigger>
        <SelectContent align="end">
          {RANGE_PRESETS.map(p => (
            <SelectItem key={p.value} value={p.value}>
              {p.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
      {preset === 'custom' && (
        <form
          className="flex items-center gap-1.5"
          onSubmit={e => {
            e.preventDefault()
            push({ range: 'custom', from: f || null, to: t || null })
          }}
        >
          <Input type="date" value={f} onChange={e => setF(e.target.value)} className="w-[140px]" aria-label="From" />
          <span className="text-xs text-muted-foreground">to</span>
          <Input type="date" value={t} onChange={e => setT(e.target.value)} className="w-[140px]" aria-label="To" />
          <Button type="submit" size="sm" variant="outline">
            Apply
          </Button>
        </form>
      )}
    </div>
  )
}
