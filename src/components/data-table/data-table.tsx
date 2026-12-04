'use client'
/* eslint-disable @typescript-eslint/no-explicit-any */

import { useMemo, useState, useDeferredValue } from 'react'
import { useRouter, useSearchParams } from 'next/navigation'
import {
  flexRender,
  getCoreRowModel,
  getFacetedRowModel,
  getFacetedUniqueValues,
  getFilteredRowModel,
  getPaginationRowModel,
  getSortedRowModel,
  useReactTable,
  type ColumnDef,
  type ColumnFiltersState,
  type SortingState,
  type VisibilityState,
  type Row,
  type FilterFn,
} from '@tanstack/react-table'
import {
  ArrowDown,
  ArrowUp,
  ChevronsUpDown,
  Columns3,
  Download,
  ListFilter,
  Search,
  X,
  ChevronLeft,
  ChevronRight,
  Check,
} from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover'
import {
  DropdownMenu,
  DropdownMenuCheckboxItem,
  DropdownMenuContent,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Blank } from '@/components/common'

export type ColumnMeta = {
  label?: string
  align?: 'right' | 'center'
  /** Value used for CSV export and global search. */
  value?: (row: any) => string | number | null | undefined
  /** Footer total for the filtered rows. */
  total?: (rows: any[]) => React.ReactNode
  className?: string
  headerClassName?: string
  hideOnMobile?: boolean
}

export type FacetFilter = { column: string; title: string; options?: { value: string; label: string }[] }

declare module '@tanstack/react-table' {
  // eslint-disable-next-line @typescript-eslint/no-unused-vars
  interface ColumnMeta<TData, TValue> {
    label?: string
    align?: 'right' | 'center'
    value?: (row: any) => string | number | null | undefined
    total?: (rows: any[]) => React.ReactNode
    className?: string
    headerClassName?: string
  }
}

const inFilter: FilterFn<any> = (row, columnId, value: string[]) => {
  if (!value?.length) return true
  const v = row.getValue(columnId)
  return value.includes(v === null || v === undefined || v === '' ? '__empty' : String(v))
}

function toCsv(rows: any[], columns: ColumnDef<any, any>[]) {
  const cols = columns.filter(c => (c.meta as ColumnMeta)?.value || (c as any).accessorKey)
  const esc = (v: unknown) => {
    const s = v === null || v === undefined ? '' : String(v)
    return /[",\n\r]/.test(s) ? `"${s.replace(/"/g, '""')}"` : s
  }
  const header = cols.map(c => esc((c.meta as ColumnMeta)?.label ?? (c as any).header ?? (c as any).accessorKey))
  const lines = rows.map(r =>
    cols
      .map(c => {
        const m = c.meta as ColumnMeta
        return esc(m?.value ? m.value(r) : r[(c as any).accessorKey])
      })
      .join(','),
  )
  return '﻿' + [header.join(','), ...lines].join('\r\n')
}

export function downloadCsv(name: string, rows: any[], columns: ColumnDef<any, any>[]) {
  const blob = new Blob([toCsv(rows, columns)], { type: 'text/csv;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `${name}-${new Date().toISOString().slice(0, 10)}.csv`
  a.click()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

function FacetButton({
  column,
  title,
  options,
}: {
  column: any
  title: string
  options?: { value: string; label: string }[]
}) {
  const facets: Map<any, number> = column.getFacetedUniqueValues()
  const selected = new Set<string>((column.getFilterValue() as string[]) ?? [])
  const list =
    options ??
    Array.from(facets.keys())
      .map(k => (k === null || k === undefined || k === '' ? '__empty' : String(k)))
      .filter((v, i, a) => a.indexOf(v) === i)
      .sort()
      .map(v => ({ value: v, label: v === '__empty' ? '(blank)' : v }))
  const countOf = (v: string) => {
    let n = 0
    facets.forEach((c, k) => {
      const key = k === null || k === undefined || k === '' ? '__empty' : String(k)
      if (key === v) n += c
    })
    return n
  }
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button variant="outline" size="sm" className={cn('border-dashed', selected.size && 'border-solid bg-muted')}>
          <ListFilter /> {title}
          {selected.size > 0 && (
            <span className="num rounded bg-primary px-1 text-[10px] font-semibold text-primary-foreground">{selected.size}</span>
          )}
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="w-60 p-1">
        <div className="scrollbar-thin max-h-72 overflow-y-auto">
          {list.length === 0 && <p className="p-2 text-xs text-muted-foreground">No values</p>}
          {list.map(o => {
            const on = selected.has(o.value)
            return (
              <button
                key={o.value}
                type="button"
                onClick={() => {
                  const next = new Set(selected)
                  if (on) next.delete(o.value)
                  else next.add(o.value)
                  column.setFilterValue(next.size ? Array.from(next) : undefined)
                }}
                className="flex w-full items-center gap-2 rounded-md px-2 py-1.5 text-left text-sm hover:bg-muted"
              >
                <span
                  className={cn(
                    'grid size-4 shrink-0 place-items-center rounded border',
                    on ? 'border-primary bg-primary text-primary-foreground' : 'border-input',
                  )}
                >
                  {on && <Check className="size-3" />}
                </span>
                <span className="truncate">{o.label}</span>
                <span className="num ml-auto text-xs text-muted-foreground">{countOf(o.value)}</span>
              </button>
            )
          })}
        </div>
        {selected.size > 0 && (
          <button
            type="button"
            className="mt-1 w-full rounded-md border-t px-2 py-1.5 text-center text-xs text-muted-foreground hover:bg-muted"
            onClick={() => column.setFilterValue(undefined)}
          >
            Clear filter
          </button>
        )}
      </PopoverContent>
    </Popover>
  )
}

export function DataTable<T extends Record<string, any>>({
  data,
  columns,
  searchPlaceholder = 'Search…',
  filters = [],
  exportName,
  onRowClick,
  rowHref,
  initialSort = [],
  pageSize = 50,
  toolbar,
  empty,
  initialHidden = {},
  dense,
}: {
  data: T[]
  columns: ColumnDef<T, any>[]
  searchPlaceholder?: string
  filters?: FacetFilter[]
  exportName?: string
  onRowClick?: (row: T) => void
  rowHref?: (row: T) => string
  initialSort?: SortingState
  pageSize?: number
  toolbar?: React.ReactNode
  empty?: React.ReactNode
  initialHidden?: VisibilityState
  dense?: boolean
}) {
  const router = useRouter()
  const params = useSearchParams()
  const [globalFilter, setGlobalFilter] = useState(params.get('q') ?? '')
  const deferredFilter = useDeferredValue(globalFilter)
  const [sorting, setSorting] = useState<SortingState>(initialSort)
  const [columnFilters, setColumnFilters] = useState<ColumnFiltersState>([])
  const [visibility, setVisibility] = useState<VisibilityState>(initialHidden)
  const [pagination, setPagination] = useState({ pageIndex: 0, pageSize })

  const cols = useMemo(
    () =>
      columns.map(c => ({
        filterFn: inFilter,
        ...c,
      })),
    [columns],
  )

  const table = useReactTable({
    data,
    columns: cols,
    defaultColumn: {
      cell: ({ getValue }) => {
        const v = getValue()
        return v === null || v === undefined || v === '' ? <Blank /> : String(v)
      },
    },
    state: { globalFilter: deferredFilter, sorting, columnFilters, columnVisibility: visibility, pagination },
    onGlobalFilterChange: setGlobalFilter,
    onSortingChange: setSorting,
    onColumnFiltersChange: f => {
      setColumnFilters(f)
      setPagination(p => ({ ...p, pageIndex: 0 }))
    },
    onColumnVisibilityChange: setVisibility,
    onPaginationChange: setPagination,
    getCoreRowModel: getCoreRowModel(),
    getFilteredRowModel: getFilteredRowModel(),
    getSortedRowModel: getSortedRowModel(),
    getPaginationRowModel: getPaginationRowModel(),
    getFacetedRowModel: getFacetedRowModel(),
    getFacetedUniqueValues: getFacetedUniqueValues(),
    globalFilterFn: (row: Row<T>, _id, value: string) => {
      const term = String(value ?? '').trim().toLowerCase()
      if (!term) return true
      const hay = columns
        .map(c => {
          const m = c.meta as ColumnMeta | undefined
          if (m?.value) return m.value(row.original)
          const k = (c as any).accessorKey
          return k ? row.original[k] : ''
        })
        .join(' ')
        .toLowerCase()
      return term.split(/\s+/).every(t => hay.includes(t))
    },
    autoResetPageIndex: false,
  })

  const filteredRows = table.getFilteredRowModel().rows
  const filteredData = useMemo(() => filteredRows.map(r => r.original), [filteredRows])
  const hasTotals = columns.some(c => (c.meta as ColumnMeta)?.total)
  const isFiltered = !!globalFilter || columnFilters.length > 0
  const pageRows = table.getRowModel().rows
  const pageCount = table.getPageCount()

  const clickable = !!(rowHref || onRowClick)
  const activate = (row: T, e: React.MouseEvent | React.KeyboardEvent) => {
    if (e.target !== e.currentTarget && (e.target as HTMLElement).closest('button, a, input, [role=menuitem], [data-no-row-click]')) return
    if (rowHref) {
      if (e.metaKey || e.ctrlKey) window.open(rowHref(row), '_blank')
      else router.push(rowHref(row))
    } else onRowClick?.(row)
  }

  return (
    <div className="space-y-3">
      <div className="no-print flex flex-wrap items-center gap-2">
        <div className="relative w-full sm:w-72">
          <Search className="pointer-events-none absolute top-1/2 left-2.5 size-4 -translate-y-1/2 text-muted-foreground" />
          <input
            value={globalFilter}
            onChange={e => {
              setGlobalFilter(e.target.value)
              setPagination(p => ({ ...p, pageIndex: 0 }))
            }}
            placeholder={searchPlaceholder}
            aria-label="Search table"
            className="h-8 w-full rounded-lg border border-input bg-transparent pr-8 pl-8 text-sm outline-none transition-colors placeholder:text-muted-foreground focus-visible:border-ring focus-visible:ring-3 focus-visible:ring-ring/50 dark:bg-input/30"
          />
          {globalFilter && (
            <button
              type="button"
              onClick={() => {
                setGlobalFilter('')
                setPagination(p => ({ ...p, pageIndex: 0 }))
              }}
              className="absolute top-1/2 right-2 -translate-y-1/2 rounded p-0.5 text-muted-foreground hover:text-foreground"
              aria-label="Clear search"
            >
              <X className="size-3.5" />
            </button>
          )}
        </div>
        {filters.map(f => {
          const column = table.getColumn(f.column)
          return column ? <FacetButton key={f.column} column={column} title={f.title} options={f.options} /> : null
        })}
        {isFiltered && (
          <Button
            variant="ghost"
            size="sm"
            onClick={() => {
              setGlobalFilter('')
              setColumnFilters([])
            }}
          >
            Reset <X />
          </Button>
        )}
        <div className="ml-auto flex items-center gap-2">
          {toolbar}
          <DropdownMenu>
            <DropdownMenuTrigger asChild>
              <Button variant="outline" size="sm" aria-label="Choose columns">
                <Columns3 /> <span className="hidden md:inline">Columns</span>
              </Button>
            </DropdownMenuTrigger>
            <DropdownMenuContent align="end" className="max-h-80 w-52 overflow-y-auto">
              <DropdownMenuLabel className="text-xs text-muted-foreground">Show columns</DropdownMenuLabel>
              <DropdownMenuSeparator />
              {table
                .getAllLeafColumns()
                .filter(c => c.getCanHide())
                .map(c => (
                  <DropdownMenuCheckboxItem
                    key={c.id}
                    checked={c.getIsVisible()}
                    onCheckedChange={v => c.toggleVisibility(!!v)}
                    onSelect={e => e.preventDefault()}
                  >
                    {c.columnDef.meta?.label ?? (typeof c.columnDef.header === 'string' ? c.columnDef.header : c.id)}
                  </DropdownMenuCheckboxItem>
                ))}
            </DropdownMenuContent>
          </DropdownMenu>
          {exportName && (
            <Button variant="outline" size="sm" onClick={() => downloadCsv(exportName, filteredData, columns)}>
              <Download /> <span className="hidden md:inline">CSV</span>
            </Button>
          )}
        </div>
      </div>

      <div className="overflow-hidden rounded-xl border bg-card shadow-xs">
        <div className="scrollbar-thin overflow-auto lg:max-h-[calc(100dvh-11rem)]">
          <table className="w-full caption-bottom text-sm">
            <thead className="sticky top-0 z-10 bg-card shadow-[inset_0_-1px_0_var(--border)] [&_th]:bg-muted/50">
              {table.getHeaderGroups().map(hg => (
                <tr key={hg.id}>
                  {hg.headers.map(h => {
                    const meta = h.column.columnDef.meta
                    const sorted = h.column.getIsSorted()
                    const canSort = h.column.getCanSort()
                    return (
                      <th
                        key={h.id}
                        scope="col"
                        aria-sort={sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined}
                        className={cn(
                          'h-9 px-3 text-left align-middle text-xs font-medium whitespace-nowrap text-muted-foreground',
                          meta?.align === 'right' && 'text-right',
                          meta?.headerClassName,
                        )}
                      >
                        {h.isPlaceholder ? null : canSort ? (
                          <button
                            type="button"
                            onClick={h.column.getToggleSortingHandler()}
                            className={cn(
                              '-mx-1 inline-flex items-center gap-1 rounded px-1 py-0.5 hover:bg-muted hover:text-foreground',
                              meta?.align === 'right' && 'flex-row-reverse',
                              sorted && 'text-foreground',
                            )}
                          >
                            {flexRender(h.column.columnDef.header, h.getContext())}
                            {sorted === 'asc' ? (
                              <ArrowUp className="size-3" />
                            ) : sorted === 'desc' ? (
                              <ArrowDown className="size-3" />
                            ) : (
                              <ChevronsUpDown className="size-3 opacity-40" />
                            )}
                          </button>
                        ) : (
                          flexRender(h.column.columnDef.header, h.getContext())
                        )}
                      </th>
                    )
                  })}
                </tr>
              ))}
            </thead>
            <tbody>
              {pageRows.length === 0 ? (
                <tr>
                  <td colSpan={columns.length} className="p-0">
                    {isFiltered ? (
                      <div className="flex flex-col items-center gap-2 px-6 py-14 text-center">
                        <Search className="size-6 text-muted-foreground/60" />
                        <p className="text-sm font-medium">Nothing found</p>
                        <p className="text-xs text-muted-foreground">Try a different search or clear the filters.</p>
                      </div>
                    ) : (
                      empty
                    )}
                  </td>
                </tr>
              ) : (
                pageRows.map(row => (
                  <tr
                    key={row.id}
                    onClick={e => activate(row.original, e)}
                    onKeyDown={
                      clickable
                        ? e => {
                            if (e.key === 'Enter' && e.target === e.currentTarget) activate(row.original, e)
                          }
                        : undefined
                    }
                    tabIndex={clickable ? 0 : undefined}
                    className={cn(
                      'group border-b transition-colors last:border-0 hover:bg-muted/40',
                      clickable && 'cursor-pointer outline-none focus-visible:bg-muted/50 focus-visible:shadow-[inset_2px_0_0_var(--ring)]',
                    )}
                  >
                    {row.getVisibleCells().map(cell => {
                      const meta = cell.column.columnDef.meta
                      return (
                        <td
                          key={cell.id}
                          className={cn(
                            'px-3 align-middle whitespace-nowrap',
                            dense ? 'py-1.5' : 'py-2.5',
                            meta?.align === 'right' && 'num text-right',
                            meta?.className,
                          )}
                        >
                          {flexRender(cell.column.columnDef.cell, cell.getContext())}
                        </td>
                      )
                    })}
                  </tr>
                ))
              )}
            </tbody>
            {hasTotals && filteredData.length > 0 && (
              <tfoot className="sticky bottom-0 z-10 bg-card font-medium shadow-[inset_0_1px_0_var(--border)] [&_td]:bg-muted/40">
                <tr>
                  {table.getVisibleLeafColumns().map((c, i) => {
                    const meta = c.columnDef.meta
                    return (
                      <td
                        key={c.id}
                        className={cn('px-3 py-2.5 whitespace-nowrap', meta?.align === 'right' && 'num text-right')}
                      >
                        {meta?.total
                          ? meta.total(filteredData)
                          : i === 0
                            ? <span className="text-xs text-muted-foreground">Total · {filteredData.length}</span>
                            : null}
                      </td>
                    )
                  })}
                </tr>
              </tfoot>
            )}
          </table>
        </div>
      </div>

      {data.length > 0 && (
        <div className="no-print flex flex-wrap items-center justify-between gap-2 text-xs text-muted-foreground">
          <span className="num">
            {filteredData.length === data.length
              ? `${data.length} record${data.length === 1 ? '' : 's'}`
              : `${filteredData.length} of ${data.length} records`}
          </span>
          {pageCount > 1 && (
            <div className="flex items-center gap-2">
              <Select value={String(pagination.pageSize)} onValueChange={v => setPagination({ pageIndex: 0, pageSize: Number(v) })}>
                <SelectTrigger size="sm" className="w-[104px]">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {[25, 50, 100, 250].map(n => (
                    <SelectItem key={n} value={String(n)}>
                      {n} / page
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <span className="num">
                Page {pagination.pageIndex + 1} of {pageCount}
              </span>
              <Button variant="outline" size="icon-sm" onClick={() => table.previousPage()} disabled={!table.getCanPreviousPage()} aria-label="Previous page">
                <ChevronLeft />
              </Button>
              <Button variant="outline" size="icon-sm" onClick={() => table.nextPage()} disabled={!table.getCanNextPage()} aria-label="Next page">
                <ChevronRight />
              </Button>
            </div>
          )}
        </div>
      )}
    </div>
  )
}
