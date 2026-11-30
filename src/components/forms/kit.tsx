'use client'
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useMemo, useState } from 'react'
import { Controller, useWatch, type UseFormReturn } from 'react-hook-form'
import { Check, ChevronsUpDown, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from '@/components/ui/command'
import { convertToTzs, formatMoney, formatNumber, toDecimal } from '@/lib/format'
import { CURRENCY_INFO } from '@/lib/constants'

type F = UseFormReturn<any>

export function errorOf(form: F, name: string): string | undefined {
  const e = name.split('.').reduce<any>((acc, k) => acc?.[k], form.formState.errors)
  return e?.message as string | undefined
}

export function Field({
  label,
  htmlFor,
  error,
  hint,
  required,
  className,
  children,
}: {
  label: React.ReactNode
  htmlFor?: string
  error?: string
  hint?: React.ReactNode
  required?: boolean
  className?: string
  children: React.ReactNode
}) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-1.5', className)}>
      <Label htmlFor={htmlFor} className="text-[13px] font-medium text-foreground/90">
        {label}
        {required && <span className="text-brand">*</span>}
      </Label>
      {children}
      {error ? (
        <p className="text-xs text-destructive" role="alert">
          {error}
        </p>
      ) : hint ? (
        <p className="text-xs text-muted-foreground">{hint}</p>
      ) : null}
    </div>
  )
}

export function FormSection({
  title,
  description,
  children,
  className,
  tone,
}: {
  title: string
  description?: string
  children: React.ReactNode
  className?: string
  tone?: 'private' | 'money'
}) {
  return (
    <fieldset className={cn('space-y-3.5', className)}>
      <legend className="mb-3 flex w-full items-center gap-2">
        <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">{title}</span>
        {tone === 'money' && (
          <span className="rounded bg-brand-soft px-1.5 py-px text-[10px] font-medium text-brand-foreground dark:text-brand">
            Money
          </span>
        )}
        <span className="h-px flex-1 bg-border" />
      </legend>
      {description && <p className="-mt-2 text-xs text-muted-foreground">{description}</p>}
      {children}
    </fieldset>
  )
}

export function Grid({ children, cols = 2, className }: { children: React.ReactNode; cols?: 1 | 2 | 3; className?: string }) {
  return (
    <div
      className={cn(
        'grid gap-3.5',
        cols === 2 && 'sm:grid-cols-2',
        cols === 3 && 'sm:grid-cols-3',
        className,
      )}
    >
      {children}
    </div>
  )
}

export function TextField({
  form,
  name,
  label,
  hint,
  required,
  className,
  ...props
}: { form: F; name: string; label: string; hint?: React.ReactNode; required?: boolean; className?: string } & Omit<
  React.ComponentProps<typeof Input>,
  'form' | 'name'
>) {
  const error = errorOf(form, name)
  const id = `f-${name}`
  return (
    <Field label={label} htmlFor={id} error={error} hint={hint} required={required} className={className}>
      <Input id={id} aria-invalid={!!error} {...props} {...form.register(name)} />
    </Field>
  )
}

export function NumberField(props: Parameters<typeof TextField>[0]) {
  return <TextField inputMode="decimal" autoComplete="off" className={cn('num', props.className)} {...props} />
}

export function DateField(props: Parameters<typeof TextField>[0]) {
  return <TextField type="date" {...props} />
}

export function TextareaField({
  form,
  name,
  label,
  hint,
  rows = 3,
  className,
  placeholder,
}: {
  form: F
  name: string
  label: string
  hint?: string
  rows?: number
  className?: string
  placeholder?: string
}) {
  const error = errorOf(form, name)
  const id = `f-${name}`
  return (
    <Field label={label} htmlFor={id} error={error} hint={hint} className={className}>
      <Textarea id={id} rows={rows} placeholder={placeholder} aria-invalid={!!error} {...form.register(name)} />
    </Field>
  )
}

export type Option = { value: string; label: string; hint?: string; keywords?: string }

export function SelectField({
  form,
  name,
  label,
  options,
  placeholder = 'Select…',
  allowNone,
  noneLabel = 'None',
  hint,
  required,
  className,
  onValueChange,
}: {
  form: F
  name: string
  label: string
  options: Option[]
  placeholder?: string
  allowNone?: boolean
  noneLabel?: string
  hint?: React.ReactNode
  required?: boolean
  className?: string
  onValueChange?: (v: string) => void
}) {
  const error = errorOf(form, name)
  const id = `f-${name}`
  return (
    <Field label={label} htmlFor={id} error={error} hint={hint} required={required} className={className}>
      <Controller
        control={form.control}
        name={name}
        render={({ field }) => {
          const current = field.value == null ? '' : String(field.value)
          const list = current && !options.some(o => o.value === current) ? [{ value: current, label: current }, ...options] : options
          return (
          <Select
            value={field.value === '' || field.value == null ? (allowNone ? 'none' : undefined) : String(field.value)}
            onValueChange={v => {
              const val = v === 'none' ? '' : v
              field.onChange(val)
              onValueChange?.(val)
            }}
          >
            <SelectTrigger id={id} className="w-full" aria-invalid={!!error} onBlur={field.onBlur}>
              <SelectValue placeholder={placeholder} />
            </SelectTrigger>
            <SelectContent position="popper" className="max-h-72">
              {allowNone && (
                <SelectItem value="none">
                  <span className="text-muted-foreground">{noneLabel}</span>
                </SelectItem>
              )}
              {list.map(o => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                  {o.hint && <span className="ml-1 text-xs text-muted-foreground">{o.hint}</span>}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          )
        }}
      />
    </Field>
  )
}

/** Searchable select for long lists (vehicles, suppliers, records). */
export function ComboField({
  form,
  name,
  label,
  options,
  placeholder = 'Search…',
  emptyText = 'No matches',
  allowNone,
  hint,
  required,
  className,
  onValueChange,
  footer,
  disabled,
}: {
  form: F
  name: string
  label: string
  options: Option[]
  placeholder?: string
  emptyText?: string
  allowNone?: boolean
  hint?: React.ReactNode
  required?: boolean
  className?: string
  onValueChange?: (v: string) => void
  footer?: React.ReactNode
  disabled?: boolean
}) {
  const error = errorOf(form, name)
  const id = `f-${name}`
  const [open, setOpen] = useState(false)
  const value = useWatch({ control: form.control, name }) as string
  const selected = useMemo(() => options.find(o => o.value === value), [options, value])
  return (
    <Field label={label} htmlFor={id} error={error} hint={hint} required={required} className={className}>
      <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
          <button
            id={id}
            type="button"
            role="combobox"
            aria-expanded={open}
            aria-controls={`${id}-list`}
            aria-invalid={!!error}
            disabled={disabled}
            className={cn(
              'flex h-8 w-full min-w-0 items-center justify-between gap-2 rounded-lg border border-input bg-transparent px-2.5 text-left text-sm transition-colors outline-none',
              'focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 aria-invalid:border-destructive aria-invalid:ring-3 aria-invalid:ring-destructive/20',
              'disabled:cursor-not-allowed disabled:opacity-60 dark:bg-input/30 dark:hover:bg-input/50',
            )}
          >
            {selected ? (
              <span className="flex min-w-0 items-center gap-1.5">
                <span className="truncate">{selected.label}</span>
                {selected.hint && <span className="truncate text-xs text-muted-foreground">{selected.hint}</span>}
              </span>
            ) : (
              <span className="truncate text-muted-foreground">{allowNone ? 'None' : 'Select…'}</span>
            )}
            <span className="flex shrink-0 items-center gap-0.5">
              {allowNone && selected && !disabled && (
                <span
                  role="button"
                  tabIndex={-1}
                  aria-label="Clear"
                  className="rounded p-0.5 text-muted-foreground hover:bg-muted hover:text-foreground"
                  onClick={e => {
                    e.stopPropagation()
                    form.setValue(name, '', { shouldDirty: true, shouldValidate: true })
                    onValueChange?.('')
                  }}
                >
                  <X className="size-3.5" />
                </span>
              )}
              <ChevronsUpDown className="size-4 text-muted-foreground" />
            </span>
          </button>
        </PopoverTrigger>
        <PopoverContent id={`${id}-list`} className="w-(--radix-popover-trigger-width) min-w-72 p-0" align="start">
          <Command>
            <CommandInput placeholder={placeholder} />
            <CommandList className="max-h-72">
              <CommandEmpty>{emptyText}</CommandEmpty>
              <CommandGroup>
                {options.map(o => (
                  <CommandItem
                    key={o.value}
                    value={`${o.label} ${o.hint ?? ''} ${o.keywords ?? ''} ${o.value}`}
                    onSelect={() => {
                      form.setValue(name, o.value, { shouldDirty: true, shouldValidate: true })
                      onValueChange?.(o.value)
                      setOpen(false)
                    }}
                  >
                    <Check className={cn('size-4', value === o.value ? 'opacity-100' : 'opacity-0')} />
                    <span className="truncate">{o.label}</span>
                    {o.hint && <span className="ml-auto truncate pl-2 text-xs text-muted-foreground">{o.hint}</span>}
                  </CommandItem>
                ))}
              </CommandGroup>
            </CommandList>
            {footer && <div className="border-t p-1">{footer}</div>}
          </Command>
        </PopoverContent>
      </Popover>
    </Field>
  )
}

/**
 * Currency + amount + actual exchange rate, with a live, exact preview:
 * ¥508,480 × 17.5 TZS/JPY = TZS 8,898,400
 */
export function MoneyRateFields({
  form,
  amountName = 'amount',
  currencyName = 'currency',
  rateName = 'rate',
  amountLabel = 'Amount',
  currencies,
  defaultRates,
  required = true,
}: {
  form: F
  amountName?: string
  currencyName?: string
  rateName?: string
  amountLabel?: string
  currencies: readonly string[]
  defaultRates?: Record<string, string>
  required?: boolean
}) {
  const [amount, currency, rate] = useWatch({ control: form.control, name: [amountName, currencyName, rateName] }) as [
    string,
    string,
    string,
  ]
  const isTzs = currency === 'TZS'
  const tzs = convertToTzs(amount?.replace(/,/g, ''), currency, rate?.replace(/,/g, ''))
  const suggested = defaultRates?.[currency]
  const rateError = errorOf(form, rateName)

  return (
    <div className="space-y-2">
      <div className="grid gap-3.5 sm:grid-cols-[110px_1fr_1fr]">
        <SelectField
          form={form}
          name={currencyName}
          label="Currency"
          options={currencies.map(c => ({ value: c, label: c }))}
          onValueChange={v => {
            if (v === 'TZS') form.setValue(rateName, '')
            else if (!form.getValues(rateName) && defaultRates?.[v]) form.setValue(rateName, defaultRates[v])
          }}
        />
        <NumberField form={form} name={amountName} label={amountLabel} required={required} placeholder="0" />
        {isTzs ? (
          <Field label="Exchange rate" hint="Not needed for TZS">
            <Input disabled value="1" className="num" />
          </Field>
        ) : (
          <Field
            label={`Exchange rate (TZS for 1 ${currency || '—'})`}
            htmlFor={`f-${rateName}`}
            error={rateError}
            required
            hint={
              suggested && rate !== suggested ? (
                <button
                  type="button"
                  className="text-xs text-muted-foreground underline-offset-2 hover:text-foreground hover:underline"
                  onClick={() => form.setValue(rateName, suggested, { shouldValidate: true })}
                >
                  Use default {suggested}
                </button>
              ) : (
                'The actual rate used'
              )
            }
          >
            <Input
              id={`f-${rateName}`}
              inputMode="decimal"
              autoComplete="off"
              className="num"
              placeholder="e.g. 17.5"
              aria-invalid={!!rateError}
              {...form.register(rateName)}
            />
          </Field>
        )}
      </div>
      <ConversionPreview amount={amount} currency={currency} rate={rate} tzs={tzs?.toString() ?? null} />
    </div>
  )
}

export function ConversionPreview({
  amount,
  currency,
  rate,
  tzs,
}: {
  amount?: string
  currency?: string
  rate?: string
  tzs: string | null
}) {
  const a = toDecimal(amount?.replace(/,/g, ''))
  if (!a || !currency) return null
  const info = CURRENCY_INFO[currency]
  return (
    <div className="num flex flex-wrap items-center gap-x-1.5 gap-y-0.5 rounded-lg bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
      {currency === 'TZS' ? (
        <span>
          Recorded as <span className="font-semibold text-foreground">{formatMoney(a.toString(), 'TZS')}</span>
        </span>
      ) : tzs ? (
        <>
          <span>{formatMoney(a.toString(), currency, { decimals: info?.decimals })}</span>
          <span>×</span>
          <span>{rate} TZS/{currency}</span>
          <span>=</span>
          <span className="font-semibold text-foreground">{formatMoney(tzs, 'TZS')}</span>
          <span className="ml-auto hidden text-[11px] sm:inline">Saved at this rate · will not change later</span>
        </>
      ) : (
        <span>Enter the rate to see the TZS value</span>
      )}
    </div>
  )
}

export function FormError({ message }: { message?: string | null }) {
  if (!message) return null
  return (
    <div role="alert" className="rounded-lg border border-negative/20 bg-negative-soft px-3 py-2 text-sm text-negative">
      {message}
    </div>
  )
}

export function ReadOnlyStat({ label, value, tone }: { label: string; value: React.ReactNode; tone?: 'pos' | 'neg' }) {
  return (
    <div className="rounded-lg border bg-muted/30 px-3 py-2">
      <div className="text-[11px] text-muted-foreground">{label}</div>
      <div className={cn('num text-sm font-semibold', tone === 'pos' && 'text-positive', tone === 'neg' && 'text-negative')}>
        {value}
      </div>
    </div>
  )
}

export { formatNumber }
