'use client'
/* eslint-disable @typescript-eslint/no-explicit-any */

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useTransition } from 'react'
import { useRouter } from 'next/navigation'
import { useForm, type DefaultValues, type FieldValues, type UseFormReturn } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import type { z } from 'zod'
import { toast } from 'sonner'
import { Loader2 } from 'lucide-react'
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Button } from '@/components/ui/button'
import { Skeleton } from '@/components/ui/skeleton'
import { loadFormOptions } from '@/lib/actions/options'
import type { FormOptions } from '@/lib/data'
import type { ActionResult } from '@/lib/actions/helpers'
import { FormError } from './kit'
import { ENTITY_FORMS } from './entity-forms'

export type FormKind =
  | 'vehicle'
  | 'container'
  | 'purchase'
  | 'expense'
  | 'investment'
  | 'sale'
  | 'payment'
  | 'buyer'
  | 'supplier'

export type OpenArgs = {
  record?: Record<string, any> | null
  defaults?: Record<string, any>
  onSaved?: (id: string) => void
}

type StackItem = { key: number; kind: FormKind; args: OpenArgs; open: boolean }

type Ctx = {
  open: (kind: FormKind, args?: OpenArgs) => void
  options: FormOptions | null
  refreshOptions: () => Promise<void>
}

const FormsContext = createContext<Ctx | null>(null)

export function useForms() {
  const ctx = useContext(FormsContext)
  if (!ctx) throw new Error('useForms must be used inside FormHostProvider')
  return ctx
}

export function FormHostProvider({ children }: { children: React.ReactNode }) {
  const [options, setOptions] = useState<FormOptions | null>(null)
  const [stack, setStack] = useState<StackItem[]>([])
  const keyRef = useRef(0)
  const loading = useRef<Promise<void> | null>(null)

  const refreshOptions = useCallback(async () => {
    const p = loadFormOptions().then(setOptions)
    loading.current = p
    await p
  }, [])

  const open = useCallback(
    (kind: FormKind, args: OpenArgs = {}) => {
      if (!loading.current) void refreshOptions()
      keyRef.current += 1
      setStack(s => [...s, { key: keyRef.current, kind, args, open: true }])
    },
    [refreshOptions],
  )

  // Warm the option cache shortly after the app loads so forms open instantly.
  useEffect(() => {
    const id = setTimeout(() => {
      if (!loading.current) void refreshOptions()
    }, 600)
    return () => clearTimeout(id)
  }, [refreshOptions])

  const close = (key: number) => {
    setStack(s => s.map(i => (i.key === key ? { ...i, open: false } : i)))
    setTimeout(() => setStack(s => s.filter(i => i.key !== key)), 250)
  }

  const value = useMemo(() => ({ open, options, refreshOptions }), [open, options, refreshOptions])

  return (
    <FormsContext.Provider value={value}>
      {children}
      {stack.map(item => {
        const Entry = ENTITY_FORMS[item.kind]
        const isEdit = !!item.args.record?.id
        return (
          <Sheet key={item.key} open={item.open} onOpenChange={o => !o && close(item.key)}>
            <SheetContent
              side="right"
              className="w-full gap-0 p-0 data-[side=right]:sm:max-w-xl"
              onOpenAutoFocus={e => {
                // Focus the first field instead of the close button.
                e.preventDefault()
                const el = (e.currentTarget as HTMLElement).querySelector<HTMLElement>(
                  'input:not([disabled]):not([type=hidden]), textarea, button[role=combobox]',
                )
                el?.focus()
              }}
            >
              <SheetHeader className="border-b px-5 py-4">
                <SheetTitle className="text-base">
                  {isEdit ? `Edit ${Entry.title.toLowerCase()}` : `New ${Entry.title.toLowerCase()}`}
                  {isEdit && item.args.record?.code && (
                    <span className="num ml-2 font-normal text-muted-foreground">{item.args.record.code}</span>
                  )}
                </SheetTitle>
                <SheetDescription>{Entry.description}</SheetDescription>
              </SheetHeader>
              {options ? (
                <Entry.Component
                  options={options}
                  record={item.args.record ?? null}
                  defaults={item.args.defaults}
                  onDone={(id?: string) => {
                    if (id) item.args.onSaved?.(id)
                    close(item.key)
                  }}
                />
              ) : (
                <div className="space-y-4 p-5">
                  {Array.from({ length: 6 }).map((_, i) => (
                    <div key={i} className="space-y-2">
                      <Skeleton className="h-3 w-24" />
                      <Skeleton className="h-8 w-full" />
                    </div>
                  ))}
                </div>
              )}
            </SheetContent>
          </Sheet>
        )
      })}
    </FormsContext.Provider>
  )
}

/**
 * Shared behaviour for entity forms: zod validation, server errors mapped onto
 * fields, toasts, refresh, and "save & add another".
 */
export function useEntityForm<S extends z.ZodType<any, any>>({
  schema,
  defaultValues,
  save,
  onDone,
  isEdit,
  resetKeep,
}: {
  schema: S
  defaultValues: z.input<S>
  save: (values: z.input<S>) => Promise<ActionResult<{ id: string; code?: string }>>
  onDone: (id?: string) => void
  isEdit: boolean
  /** Fields kept when using "save & add another" (e.g. date, currency, rate). */
  resetKeep?: string[]
}) {
  const router = useRouter()
  const { refreshOptions } = useForms()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const form = useForm<FieldValues>({
    resolver: zodResolver(schema as any) as any,
    defaultValues: defaultValues as DefaultValues<FieldValues>,
    mode: 'onTouched',
  })

  const submit = (addAnother: boolean) =>
    form.handleSubmit(
      () =>
        start(async () => {
          setError(null)
          // Send the raw input; the server validates and transforms it again.
          const res = await save(form.getValues() as z.input<S>)
          if (!res.ok) {
            setError(res.error)
            for (const [k, msg] of Object.entries(res.fieldErrors ?? {})) form.setError(k as any, { message: msg })
            return
          }
          toast.success(res.message ?? 'Saved', {
            description: res.data.code ? `${res.data.code}` : undefined,
          })
          router.refresh()
          void refreshOptions()
          if (addAnother) {
            const keep = Object.fromEntries((resetKeep ?? []).map(k => [k, form.getValues(k)]))
            form.reset({ ...(defaultValues as any), ...keep })
            setTimeout(() => document.querySelector<HTMLElement>('[data-slot=sheet-content] input:not([disabled])')?.focus(), 30)
          } else {
            onDone(res.data.id)
          }
        }),
      () => setError('Please fix the highlighted fields.'),
    )

  return { form: form as UseFormReturn<any>, submit, pending, error, isEdit }
}

export function FormShell({
  children,
  ctl,
  onCancel,
  submitLabel,
  extraActions,
}: {
  children: React.ReactNode
  ctl: { submit: (another: boolean) => (e?: React.BaseSyntheticEvent) => Promise<void>; pending: boolean; error: string | null; isEdit: boolean }
  onCancel: () => void
  submitLabel?: string
  extraActions?: React.ReactNode
}) {
  return (
    <form
      onSubmit={ctl.submit(false)}
      onKeyDown={e => {
        if ((e.metaKey || e.ctrlKey) && e.key === 'Enter') {
          e.preventDefault()
          void ctl.submit(false)()
        }
      }}
      className="flex min-h-0 flex-1 flex-col"
      noValidate
    >
      <div className="scrollbar-thin flex-1 space-y-6 overflow-x-hidden overflow-y-auto px-5 py-5">{children}</div>
      <div className="flex flex-wrap items-center gap-2 border-t bg-muted/30 px-5 py-3">
        <div className="mr-auto min-w-0 flex-1">
          <FormError message={ctl.error} />
          {!ctl.error && <span className="hidden text-xs text-muted-foreground sm:inline">Ctrl + Enter to save</span>}
        </div>
        {extraActions}
        <Button type="button" variant="ghost" onClick={onCancel} disabled={ctl.pending}>
          Cancel
        </Button>
        {!ctl.isEdit && (
          <Button type="button" variant="outline" disabled={ctl.pending} onClick={() => void ctl.submit(true)()}>
            Save & add another
          </Button>
        )}
        <Button type="submit" disabled={ctl.pending} className="min-w-20">
          {ctl.pending && <Loader2 className="animate-spin" />}
          {submitLabel ?? (ctl.isEdit ? 'Save changes' : 'Save')}
        </Button>
      </div>
    </form>
  )
}
