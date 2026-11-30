'use client'
/* eslint-disable @typescript-eslint/no-explicit-any */

import { Plus, Pencil } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { useForms, type FormKind } from '@/components/forms/form-host'

export function OpenFormButton({
  kind,
  label,
  record,
  defaults,
  variant = 'default',
  size = 'sm',
  icon,
  className,
}: {
  kind: FormKind
  label?: string
  record?: Record<string, any> | null
  defaults?: Record<string, any>
  variant?: 'default' | 'outline' | 'secondary' | 'ghost'
  size?: 'sm' | 'default' | 'xs' | 'icon-sm'
  /** An icon element, e.g. <Receipt />. null hides the icon. */
  icon?: React.ReactNode | null
  className?: string
}) {
  const { open } = useForms()
  const iconEl = icon === null ? null : (icon ?? (record ? <Pencil /> : <Plus />))
  return (
    <Button variant={variant} size={size} className={className} onClick={() => open(kind, { record, defaults })}>
      {iconEl}
      {label}
    </Button>
  )
}
