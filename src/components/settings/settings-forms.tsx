'use client'
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { toast } from 'sonner'
import { ArrowDown, ArrowUp, Eye, EyeOff, Loader2, Pencil, Plus, Trash2, Check, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Switch } from '@/components/ui/switch'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Field, FormError, Grid, NumberField, TextField } from '@/components/forms/kit'
import { Pill, useConfirm } from '@/components/common'
import { changePasswordSchema, settingsSchema } from '@/lib/validations'
import {
  addLookup,
  deleteCategory,
  deleteLookup,
  deleteStatus,
  moveStatus,
  saveCategory,
  saveSettings,
  saveStatus,
  toggleCategory,
  toggleLookup,
} from '@/lib/actions/settings'
import { updatePassword } from '@/lib/actions/auth'
import type { ActionResult } from '@/lib/actions/helpers'
import { STATUS_COLORS } from '@/lib/constants'

function useRun() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const run = (fn: () => Promise<ActionResult<unknown>>, after?: () => void) =>
    start(async () => {
      const r = await fn()
      if (!r.ok) toast.error(r.error)
      else {
        if (r.message) toast.success(r.message)
        router.refresh()
        after?.()
      }
    })
  return { run, pending }
}

// ---------------------------------------------------------------------------
export function BusinessSettingsForm({
  settings,
}: {
  settings: { business_name: string; address: string | null; phone: string | null; email: string | null; timezone: string; long_in_stock_days: number; default_rates: Record<string, string> }
}) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const form = useForm<any>({
    resolver: zodResolver(settingsSchema as any) as any,
    defaultValues: {
      business_name: settings.business_name,
      address: settings.address ?? '',
      phone: settings.phone ?? '',
      email: settings.email ?? '',
      timezone: settings.timezone,
      long_in_stock_days: String(settings.long_in_stock_days),
      rate_JPY: settings.default_rates.JPY ?? '',
      rate_USD: settings.default_rates.USD ?? '',
      rate_PKR_JPY: settings.default_rates.PKR_JPY ?? '',
    },
  })
  return (
    <form
      noValidate
      onSubmit={form.handleSubmit(() =>
        start(async () => {
          setError(null)
          const v = form.getValues()
          const r = await saveSettings(v)
          if (!r.ok) {
            setError(r.error)
            Object.entries(r.fieldErrors ?? {}).forEach(([k, m]) => form.setError(k as never, { message: m }))
          } else {
            toast.success('Settings saved')
            form.reset(v)
            router.refresh()
          }
        }),
      )}
      className="space-y-6"
    >
      <Grid>
        <TextField form={form} name="business_name" label="Business name" required hint="Shown in the sidebar and on printed receipts and reports." />
        <TextField form={form} name="phone" label="Phone" type="tel" />
        <TextField form={form} name="email" label="Email" type="email" />
        <TextField form={form} name="address" label="Address" />
        <Field label="Timezone">
          <Select value={form.watch('timezone')} onValueChange={v => form.setValue('timezone', v, { shouldDirty: true })}>
            <SelectTrigger className="w-full">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              {['Africa/Dar_es_Salaam', 'Asia/Karachi', 'Asia/Tokyo', 'Asia/Dubai', 'UTC'].map(t => (
                <SelectItem key={t} value={t}>
                  {t}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
        </Field>
        <NumberField form={form} name="long_in_stock_days" label="Flag vehicles in stock longer than (days)" />
      </Grid>
      <div>
        <h4 className="mb-1 text-sm font-medium">Default exchange rates</h4>
        <p className="mb-3 text-xs text-muted-foreground">
          Suggestions only — pre-filled in new forms so entry is faster. Every record still stores the actual rate you confirm, and
          changing these never changes existing records. These are not live market rates.
        </p>
        <Grid cols={3}>
          <NumberField form={form} name="rate_JPY" label="TZS per 1 JPY" placeholder="e.g. 17.5" />
          <NumberField form={form} name="rate_USD" label="TZS per 1 USD" placeholder="e.g. 2600" />
          <NumberField form={form} name="rate_PKR_JPY" label="JPY per 1 PKR" placeholder="e.g. 0.53" />
        </Grid>
      </div>
      <div className="flex items-center justify-end gap-3">
        <FormError message={error} />
        <Button type="submit" disabled={pending || !form.formState.isDirty}>
          {pending && <Loader2 className="animate-spin" />} Save settings
        </Button>
      </div>
    </form>
  )
}

// ---------------------------------------------------------------------------
type Status = { name: string; is_in_transit: boolean; is_system: boolean; color: string; used: number; sort: number }

const DOT: Record<string, string> = {
  slate: 'bg-slate-500', sky: 'bg-sky-500', indigo: 'bg-indigo-500', violet: 'bg-violet-500', emerald: 'bg-emerald-500',
  amber: 'bg-amber-500', rose: 'bg-rose-500', zinc: 'bg-zinc-500', stone: 'bg-stone-400', teal: 'bg-teal-500', orange: 'bg-orange-500',
}

function ColorPicker({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  return (
    <div className="flex flex-wrap gap-1">
      {STATUS_COLORS.map(c => (
        <button
          key={c}
          type="button"
          aria-label={c}
          onClick={() => onChange(c)}
          className={cn('size-5 rounded-full ring-offset-2 ring-offset-background', DOT[c], value === c && 'ring-2 ring-foreground')}
        />
      ))}
    </div>
  )
}

export function StatusesEditor({ statuses }: { statuses: Status[] }) {
  const { run, pending } = useRun()
  const { confirm, dialog } = useConfirm()
  const [editing, setEditing] = useState<string | null>(null)
  const [draft, setDraft] = useState({ name: '', is_in_transit: false, color: 'slate' })
  const [adding, setAdding] = useState(false)
  const list = statuses.filter(s => s.sort < 99)

  const editor = (original: string | null) => (
    <div className="flex flex-wrap items-center gap-3 rounded-lg border bg-muted/30 p-3">
      <Input value={draft.name} onChange={e => setDraft(d => ({ ...d, name: e.target.value }))} placeholder="Status name" className="w-48" autoFocus />
      <ColorPicker value={draft.color} onChange={c => setDraft(d => ({ ...d, color: c }))} />
      <label className="flex items-center gap-2 text-xs">
        <Switch checked={draft.is_in_transit} onCheckedChange={v => setDraft(d => ({ ...d, is_in_transit: v }))} /> Counts as in transit
      </label>
      <div className="ml-auto flex gap-1">
        <Button size="sm" variant="ghost" onClick={() => (original ? setEditing(null) : setAdding(false))}>
          <X /> Cancel
        </Button>
        <Button
          size="sm"
          disabled={pending}
          onClick={() =>
            run(() => saveStatus(original, draft), () => {
              setEditing(null)
              setAdding(false)
            })
          }
        >
          <Check /> Save
        </Button>
      </div>
    </div>
  )

  return (
    <div className="space-y-2">
      <ul className="divide-y rounded-lg border">
        {list.map((s, i) =>
          editing === s.name ? (
            <li key={s.name} className="p-2">
              {editor(s.name)}
            </li>
          ) : (
            <li key={s.name} className="flex items-center gap-3 px-3 py-2">
              <span className={cn('size-2.5 rounded-full', DOT[s.color])} />
              <span className="text-sm font-medium">{s.name}</span>
              {s.is_in_transit && <Pill color="sky">In transit</Pill>}
              {s.is_system && <Pill color="stone">Built-in</Pill>}
              <span className="num ml-auto text-xs text-muted-foreground">{s.used} vehicles</span>
              <div className="flex">
                <Button size="icon-xs" variant="ghost" disabled={i === 0 || pending} onClick={() => run(() => moveStatus(s.name, -1))} aria-label="Move up">
                  <ArrowUp />
                </Button>
                <Button size="icon-xs" variant="ghost" disabled={i === list.length - 1 || pending} onClick={() => run(() => moveStatus(s.name, 1))} aria-label="Move down">
                  <ArrowDown />
                </Button>
                <Button
                  size="icon-xs"
                  variant="ghost"
                  aria-label="Edit"
                  onClick={() => {
                    setDraft({ name: s.name, is_in_transit: s.is_in_transit, color: s.color })
                    setEditing(s.name)
                  }}
                >
                  <Pencil />
                </Button>
                {!s.is_system && (
                  <Button
                    size="icon-xs"
                    variant="ghost"
                    aria-label="Remove"
                    onClick={() => confirm({ title: `Remove status “${s.name}”?`, destructive: true, confirmLabel: 'Remove', onConfirm: () => deleteStatus(s.name) })}
                  >
                    <Trash2 />
                  </Button>
                )}
              </div>
            </li>
          ),
        )}
      </ul>
      {adding ? (
        editor(null)
      ) : (
        <Button
          size="sm"
          variant="outline"
          onClick={() => {
            setDraft({ name: '', is_in_transit: false, color: 'teal' })
            setAdding(true)
          }}
        >
          <Plus /> Add status
        </Button>
      )}
      {dialog}
    </div>
  )
}

// ---------------------------------------------------------------------------
type Category = { id: string; name: string; type: 'vehicle' | 'general'; is_system: boolean; is_active: boolean; used: number }

export function CategoriesEditor({ categories }: { categories: Category[] }) {
  const { run, pending } = useRun()
  const { confirm, dialog } = useConfirm()
  const [editing, setEditing] = useState<string | null>(null)
  const [name, setName] = useState('')
  const [newName, setNewName] = useState('')
  const [newType, setNewType] = useState<'vehicle' | 'general'>('vehicle')

  const section = (type: 'vehicle' | 'general', title: string, desc: string) => (
    <div>
      <h4 className="text-sm font-medium">{title}</h4>
      <p className="mb-2 text-xs text-muted-foreground">{desc}</p>
      <ul className="divide-y rounded-lg border">
        {categories
          .filter(c => c.type === type)
          .map(c => (
            <li key={c.id} className={cn('flex items-center gap-2 px-3 py-1.5', !c.is_active && 'opacity-50')}>
              {editing === c.id ? (
                <>
                  <Input value={name} onChange={e => setName(e.target.value)} className="h-7 max-w-64" autoFocus />
                  <Button size="icon-xs" disabled={pending} onClick={() => run(() => saveCategory(c.id, { name, type: c.type }), () => setEditing(null))} aria-label="Save">
                    <Check />
                  </Button>
                  <Button size="icon-xs" variant="ghost" onClick={() => setEditing(null)} aria-label="Cancel">
                    <X />
                  </Button>
                </>
              ) : (
                <>
                  <span className="text-sm">{c.name}</span>
                  {!c.is_active && <Pill color="stone">Hidden</Pill>}
                  <span className="num ml-auto text-xs text-muted-foreground">{c.used} used</span>
                  <Button size="icon-xs" variant="ghost" aria-label="Rename" onClick={() => { setName(c.name); setEditing(c.id) }}>
                    <Pencil />
                  </Button>
                  <Button size="icon-xs" variant="ghost" aria-label={c.is_active ? 'Hide' : 'Show'} onClick={() => run(() => toggleCategory(c.id, !c.is_active))}>
                    {c.is_active ? <EyeOff /> : <Eye />}
                  </Button>
                  {c.used === 0 && (
                    <Button size="icon-xs" variant="ghost" aria-label="Remove" onClick={() => confirm({ title: `Remove “${c.name}”?`, destructive: true, confirmLabel: 'Remove', onConfirm: () => deleteCategory(c.id) })}>
                      <Trash2 />
                    </Button>
                  )}
                </>
              )}
            </li>
          ))}
      </ul>
    </div>
  )

  return (
    <div className="space-y-5">
      <div className="grid gap-5 lg:grid-cols-2">
        {section('vehicle', 'Vehicle cost categories', 'Added to the landed cost of the selected vehicle.')}
        {section('general', 'General business categories', 'Overheads — never part of a vehicle’s cost.')}
      </div>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={e => {
          e.preventDefault()
          run(() => saveCategory(null, { name: newName, type: newType }), () => setNewName(''))
        }}
      >
        <Field label="New category" className="w-64">
          <Input value={newName} onChange={e => setNewName(e.target.value)} placeholder="e.g. Tyres" />
        </Field>
        <Select value={newType} onValueChange={v => setNewType(v as 'vehicle')}>
          <SelectTrigger className="w-44">
            <SelectValue />
          </SelectTrigger>
          <SelectContent>
            <SelectItem value="vehicle">Vehicle cost</SelectItem>
            <SelectItem value="general">General business</SelectItem>
          </SelectContent>
        </Select>
        <Button type="submit" variant="outline" disabled={!newName.trim() || pending}>
          <Plus /> Add
        </Button>
      </form>
      {dialog}
    </div>
  )
}

// ---------------------------------------------------------------------------
type Lookup = { id: string; kind: string; value: string; is_active: boolean; is_system: boolean }

export function LookupEditor({ kind, title, items }: { kind: 'vehicle_source' | 'payment_method' | 'supplier_type' | 'purchase_source'; title: string; items: Lookup[] }) {
  const { run, pending } = useRun()
  const [value, setValue] = useState('')
  return (
    <div>
      <h4 className="mb-2 text-sm font-medium">{title}</h4>
      <div className="flex flex-wrap gap-1.5">
        {items.map(i => (
          <span key={i.id} className={cn('inline-flex h-7 items-center gap-1 rounded-full border pr-1 pl-2.5 text-xs', !i.is_active && 'opacity-50 line-through')}>
            {i.value}
            <button
              type="button"
              className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
              aria-label={i.is_active ? `Hide ${i.value}` : `Show ${i.value}`}
              title={i.is_active ? 'Hide from dropdowns' : 'Show in dropdowns'}
              onClick={() => run(() => toggleLookup(i.id, !i.is_active))}
            >
              {i.is_active ? <EyeOff className="size-3" /> : <Eye className="size-3" />}
            </button>
            {!i.is_system && (
              <button type="button" className="rounded-full p-1 text-muted-foreground hover:bg-muted hover:text-destructive" aria-label={`Remove ${i.value}`} onClick={() => run(() => deleteLookup(i.id))}>
                <X className="size-3" />
              </button>
            )}
          </span>
        ))}
        <form
          className="inline-flex"
          onSubmit={e => {
            e.preventDefault()
            if (value.trim()) run(() => addLookup({ kind, value }), () => setValue(''))
          }}
        >
          <Input value={value} onChange={e => setValue(e.target.value)} placeholder="Add…" className="h-7 w-32 rounded-full text-xs" disabled={pending} />
        </form>
      </div>
    </div>
  )
}

// ---------------------------------------------------------------------------
export function ChangePasswordForm({ local }: { local: boolean }) {
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const form = useForm<any>({
    resolver: zodResolver(changePasswordSchema as any) as any,
    defaultValues: { current: '', password: '', confirm: '' },
  })
  return (
    <form
      noValidate
      className="max-w-md space-y-3"
      onSubmit={form.handleSubmit(() =>
        start(async () => {
          setError(null)
          const r = await updatePassword(null, form.getValues())
          if (!r.ok) {
            setError(r.error)
            Object.entries(r.fieldErrors ?? {}).forEach(([k, m]) => form.setError(k as never, { message: m }))
          } else {
            toast.success('Password updated')
            form.reset()
          }
        }),
      )}
    >
      {local && <TextField form={form} name="current" label="Current password" type="password" autoComplete="current-password" />}
      <TextField form={form} name="password" label="New password" type="password" autoComplete="new-password" hint="At least 10 characters" />
      <TextField form={form} name="confirm" label="Confirm new password" type="password" autoComplete="new-password" />
      <FormError message={error} />
      <Button type="submit" disabled={pending}>
        {pending && <Loader2 className="animate-spin" />} Update password
      </Button>
    </form>
  )
}
