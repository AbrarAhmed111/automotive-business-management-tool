'use client'

import { useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { Info, Loader2, MoreHorizontal, type LucideIcon } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from '@/components/ui/alert-dialog'
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Tooltip, TooltipContent, TooltipTrigger } from '@/components/ui/tooltip'
import type { ActionResult } from '@/lib/actions/helpers'

export function InfoTip({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <Tooltip>
      <TooltipTrigger asChild>
        <button type="button" className={cn('text-muted-foreground/70 hover:text-foreground', className)} aria-label="More info">
          <Info className="size-3.5" />
        </button>
      </TooltipTrigger>
      <TooltipContent className="max-w-xs text-xs leading-relaxed">{children}</TooltipContent>
    </Tooltip>
  )
}

// ---------------------------------------------------------------------------
type Act = () => Promise<ActionResult<unknown>>

/** Run a server action with a toast and refresh. */
export function useAction() {
  const router = useRouter()
  const [pending, start] = useTransition()
  const run = (fn: Act, opts: { success?: string; onSuccess?: () => void } = {}) =>
    start(async () => {
      const res = await fn()
      if (!res.ok) {
        toast.error(res.error)
        return
      }
      toast.success(opts.success ?? res.message ?? 'Done')
      router.refresh()
      opts.onSuccess?.()
    })
  return { run, pending }
}

export function ConfirmDialog({
  open,
  onOpenChange,
  title,
  description,
  confirmLabel = 'Confirm',
  destructive,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (o: boolean) => void
  title: string
  description?: React.ReactNode
  confirmLabel?: string
  destructive?: boolean
  onConfirm: Act
}) {
  const { run, pending } = useAction()
  return (
    <AlertDialog open={open} onOpenChange={onOpenChange}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          {description && <AlertDialogDescription asChild><div>{description}</div></AlertDialogDescription>}
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel disabled={pending}>Cancel</AlertDialogCancel>
          <AlertDialogAction
            variant={destructive ? 'destructive' : 'default'}
            disabled={pending}
            onClick={e => {
              e.preventDefault()
              run(onConfirm, { onSuccess: () => onOpenChange(false) })
            }}
          >
            {pending && <Loader2 className="animate-spin" />}
            {confirmLabel}
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}

export type RowAction =
  | { label: string; icon?: LucideIcon; onSelect: () => void; destructive?: boolean; href?: never }
  | { label: string; icon?: LucideIcon; href: string; onSelect?: never; destructive?: never }
  | { separator: true }

export function RowActions({ actions, label = 'Actions' }: { actions: RowAction[]; label?: string }) {
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button variant="ghost" size="icon-sm" aria-label={label} data-no-row-click className="opacity-60 group-hover:opacity-100 data-[state=open]:opacity-100">
          <MoreHorizontal />
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end" className="w-48">
        {actions.map((a, i) =>
          'separator' in a ? (
            <DropdownMenuSeparator key={i} />
          ) : a.href ? (
            <DropdownMenuItem key={i} asChild>
              <Link href={a.href}>
                {a.icon && <a.icon />} {a.label}
              </Link>
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem key={i} variant={a.destructive ? 'destructive' : 'default'} onSelect={a.onSelect}>
              {a.icon && <a.icon />} {a.label}
            </DropdownMenuItem>
          ),
        )}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

/** Confirm-and-run helper for archive buttons inside tables. */
export function useConfirm() {
  const [state, setState] = useState<{
    title: string
    description?: React.ReactNode
    confirmLabel?: string
    destructive?: boolean
    onConfirm: Act
  } | null>(null)
  const dialog = state ? (
    <ConfirmDialog open={!!state} onOpenChange={o => !o && setState(null)} {...state} />
  ) : null
  return { confirm: setState, dialog }
}

