'use client'
/* eslint-disable @typescript-eslint/no-explicit-any */

import type { ColumnDef } from '@tanstack/react-table'
import { History } from 'lucide-react'
import { DataTable } from '@/components/data-table/data-table'
import { EmptyState, Pill } from '@/components/common'
import { AuditDiff } from '@/components/details/audit-diff'
import { formatDateTime } from '@/lib/format'

const ENTITY: Record<string, string> = {
  vehicles: 'Vehicle',
  containers: 'Container',
  vehicle_purchases: 'Purchase',
  expenses: 'Expense',
  investments: 'Investment',
  sales: 'Sale',
  payments: 'Payment',
  buyers: 'Buyer',
  suppliers: 'Supplier',
  documents: 'Document',
  business_settings: 'Settings',
  import: 'Excel import',
}

export function AuditTable({ rows }: { rows: any[] }) {
  const columns: ColumnDef<any>[] = [
    {
      accessorKey: 'created_at',
      header: 'When',
      cell: ({ getValue }) => <span className="num text-muted-foreground">{formatDateTime(getValue() as string)}</span>,
      meta: { label: 'When', value: r => r.created_at },
    },
    {
      accessorKey: 'action',
      header: 'Action',
      cell: ({ getValue }) => {
        const a = getValue() as string
        return <Pill color={a === 'create' ? 'emerald' : a === 'archive' || a === 'delete' ? 'rose' : a === 'import' ? 'violet' : 'sky'}>{a}</Pill>
      },
      meta: { label: 'Action' },
    },
    {
      id: 'entity',
      accessorFn: r => ENTITY[r.entity_type] ?? r.entity_type,
      header: 'Record type',
      meta: { label: 'Record type' },
    },
    {
      accessorKey: 'entity_code',
      header: 'Record',
      cell: ({ getValue }) => <span className="num font-medium">{(getValue() as string) ?? '—'}</span>,
      meta: { label: 'Record' },
    },
    {
      id: 'changes',
      header: 'What changed',
      enableSorting: false,
      cell: ({ row }) => <AuditDiff before={row.original.before_data} after={row.original.after_data} />,
      meta: { label: 'Changes', value: r => JSON.stringify(r.after_data ?? r.before_data ?? {}) },
    },
    {
      id: 'actor',
      accessorFn: r => r.actor_name ?? r.actor_email ?? 'System',
      header: 'By',
      meta: { label: 'By' },
    },
  ]
  return (
    <DataTable
      data={rows}
      columns={columns}
      searchPlaceholder="Search record, change…"
      filters={[{ column: 'action', title: 'Action' }, { column: 'entity', title: 'Record type' }]}
      exportName="audit-log"
      dense
      empty={<EmptyState icon={History} title="No activity yet" />}
    />
  )
}
