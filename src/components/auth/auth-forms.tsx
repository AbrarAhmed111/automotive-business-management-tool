'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { Loader2, Eye, EyeOff, CarFront } from 'lucide-react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { login, requestPasswordReset, setupOwner, updatePassword } from '@/lib/actions/auth'
import { loginSchema, setupSchema } from '@/lib/validations'
import { z } from 'zod'

function Header({ title, subtitle }: { title: string; subtitle: string }) {
  return (
    <div className="mb-8 space-y-2">
      <span className="mb-6 grid size-10 place-items-center rounded-xl bg-primary text-primary-foreground lg:hidden">
        <CarFront className="size-5" />
      </span>
      <h1 className="text-2xl font-semibold tracking-tight">{title}</h1>
      <p className="text-sm text-muted-foreground">{subtitle}</p>
    </div>
  )
}

function FieldRow({
  id,
  label,
  error,
  children,
  aside,
}: {
  id: string
  label: string
  error?: string
  children: React.ReactNode
  aside?: React.ReactNode
}) {
  return (
    <div className="space-y-1.5">
      <div className="flex items-center justify-between">
        <Label htmlFor={id}>{label}</Label>
        {aside}
      </div>
      {children}
      {error && (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {error}
        </p>
      )}
    </div>
  )
}

function PasswordInput(props: React.ComponentProps<typeof Input>) {
  const [show, setShow] = useState(false)
  return (
    <div className="relative">
      <Input {...props} type={show ? 'text' : 'password'} className="h-10 pr-10" />
      <button
        type="button"
        onClick={() => setShow(s => !s)}
        className="absolute inset-y-0 right-0 grid w-10 place-items-center text-muted-foreground hover:text-foreground"
        aria-label={show ? 'Hide password' : 'Show password'}
      >
        {show ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
      </button>
    </div>
  )
}

export function LoginForm({ canReset }: { canReset: boolean }) {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const form = useForm<z.input<typeof loginSchema>>({
    resolver: zodResolver(loginSchema),
    defaultValues: { email: '', password: '' },
  })
  const onSubmit = form.handleSubmit(values =>
    start(async () => {
      setError(null)
      const res = await login(null, values)
      if (!res.ok) return setError(res.error)
      router.replace(res.data.redirect)
      router.refresh()
    }),
  )
  const e = form.formState.errors
  return (
    <>
      <Header title="Welcome back" subtitle="Sign in to your business dashboard." />
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FieldRow id="email" label="Email" error={e.email?.message}>
          <Input id="email" type="email" autoComplete="email" autoFocus className="h-10" {...form.register('email')} aria-invalid={!!e.email} />
        </FieldRow>
        <FieldRow
          id="password"
          label="Password"
          error={e.password?.message}
          aside={
            canReset ? (
              <Link href="/forgot-password" className="text-xs text-muted-foreground hover:text-foreground">
                Forgot password?
              </Link>
            ) : null
          }
        >
          <PasswordInput id="password" autoComplete="current-password" {...form.register('password')} aria-invalid={!!e.password} />
        </FieldRow>
        {error && <p role="alert" className="rounded-lg bg-negative-soft px-3 py-2 text-sm text-negative">{error}</p>}
        <Button type="submit" className="h-10 w-full" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />} Sign in
        </Button>
      </form>
    </>
  )
}

export function SetupForm() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const form = useForm<z.input<typeof setupSchema>>({
    resolver: zodResolver(setupSchema),
    defaultValues: { full_name: '', email: '', password: '', confirm: '' },
  })
  const onSubmit = form.handleSubmit(values =>
    start(async () => {
      setError(null)
      const res = await setupOwner(null, values)
      if (!res.ok) return setError(res.error)
      toast.success('Owner account created')
      router.replace('/')
      router.refresh()
    }),
  )
  const e = form.formState.errors
  return (
    <>
      <Header title="Create the owner account" subtitle="This is a one-time step. Only this account can sign in." />
      <form onSubmit={onSubmit} className="space-y-4" noValidate>
        <FieldRow id="full_name" label="Your name" error={e.full_name?.message}>
          <Input id="full_name" autoFocus className="h-10" {...form.register('full_name')} />
        </FieldRow>
        <FieldRow id="email" label="Email" error={e.email?.message}>
          <Input id="email" type="email" autoComplete="email" className="h-10" {...form.register('email')} />
        </FieldRow>
        <FieldRow id="password" label="Password" error={e.password?.message}>
          <PasswordInput id="password" autoComplete="new-password" {...form.register('password')} />
        </FieldRow>
        <FieldRow id="confirm" label="Confirm password" error={e.confirm?.message}>
          <PasswordInput id="confirm" autoComplete="new-password" {...form.register('confirm')} />
        </FieldRow>
        {error && <p role="alert" className="rounded-lg bg-negative-soft px-3 py-2 text-sm text-negative">{error}</p>}
        <Button type="submit" className="h-10 w-full" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />} Create account
        </Button>
      </form>
    </>
  )
}

export function ForgotForm() {
  const [pending, start] = useTransition()
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null)
  const [email, setEmail] = useState('')
  return (
    <>
      <Header title="Reset your password" subtitle="We'll email you a secure link to choose a new password." />
      <form
        className="space-y-4"
        onSubmit={e => {
          e.preventDefault()
          start(async () => {
            const res = await requestPasswordReset(null, { email })
            setMsg(res.ok ? { ok: true, text: res.message ?? 'Check your email.' } : { ok: false, text: res.error })
          })
        }}
      >
        <FieldRow id="email" label="Email">
          <Input id="email" type="email" required value={email} onChange={e => setEmail(e.target.value)} className="h-10" />
        </FieldRow>
        {msg && (
          <p role="status" className={`rounded-lg px-3 py-2 text-sm ${msg.ok ? 'bg-positive-soft text-positive' : 'bg-negative-soft text-negative'}`}>
            {msg.text}
          </p>
        )}
        <Button type="submit" className="h-10 w-full" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />} Send reset link
        </Button>
        <Link href="/login" className="block text-center text-sm text-muted-foreground hover:text-foreground">
          Back to sign in
        </Link>
      </form>
    </>
  )
}

export function ResetForm() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const [error, setError] = useState<string | null>(null)
  const [password, setPassword] = useState('')
  const [confirm, setConfirm] = useState('')
  return (
    <>
      <Header title="Choose a new password" subtitle="Use at least 10 characters." />
      <form
        className="space-y-4"
        onSubmit={e => {
          e.preventDefault()
          start(async () => {
            const res = await updatePassword(null, { current: '', password, confirm })
            if (!res.ok) return setError(res.fieldErrors?.password ?? res.fieldErrors?.confirm ?? res.error)
            toast.success('Password updated')
            router.replace('/')
          })
        }}
      >
        <FieldRow id="password" label="New password">
          <PasswordInput id="password" value={password} onChange={e => setPassword(e.target.value)} autoComplete="new-password" />
        </FieldRow>
        <FieldRow id="confirm" label="Confirm password">
          <PasswordInput id="confirm" value={confirm} onChange={e => setConfirm(e.target.value)} autoComplete="new-password" />
        </FieldRow>
        {error && <p role="alert" className="rounded-lg bg-negative-soft px-3 py-2 text-sm text-negative">{error}</p>}
        <Button type="submit" className="h-10 w-full" disabled={pending}>
          {pending && <Loader2 className="animate-spin" />} Update password
        </Button>
      </form>
    </>
  )
}
