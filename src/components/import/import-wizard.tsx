'use client'

import { useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { CircleAlert, CircleCheck, FileSpreadsheet, Loader2, TriangleAlert, UploadCloud, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { previewImport, runImport, type PreviewResult } from '@/lib/actions/import'
import type { ImportSummary } from '@/lib/import'

export function ImportWizard() {
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [drag, setDrag] = useState(false)
  const [preview, setPreview] = useState<Extract<PreviewResult, { ok: true }> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [summary, setSummary] = useState<ImportSummary | null>(null)
  const [pending, start] = useTransition()
  const [importing, startImport] = useTransition()

  const choose = (f: File | undefined) => {
    if (!f) return
    setFile(f)
    setPreview(null)
    setSummary(null)
    setError(null)
    const fd = new FormData()
    fd.set('file', f)
    start(async () => {
      const r = await previewImport(fd)
      if (!r.ok) setError(r.error)
      else setPreview(r)
    })
  }

  const confirm = () => {
    if (!file) return
    const fd = new FormData()
    fd.set('file', file)
    startImport(async () => {
      const r = await runImport(fd)
      if (!r.ok) {
        setError(r.error)
        toast.error(r.error)
        return
      }
      setSummary(r.summary)
      toast.success('Import complete')
      router.refresh()
    })
  }

  const errors = preview?.issues.filter(i => i.level === 'error') ?? []
  const warnings = preview?.issues.filter(i => i.level === 'warning') ?? []

  if (summary) {
    const total = Object.values(summary).reduce((a, s) => a + s.created, 0)
    return (
      <div className="rounded-xl border bg-card p-6 shadow-xs">
        <div className="flex items-start gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-positive-soft text-positive">
            <CircleCheck className="size-5" />
          </span>
          <div className="flex-1">
            <h2 className="text-base font-semibold">Import complete — {total} records created</h2>
            <p className="text-sm text-muted-foreground">Records that already existed were skipped, so running the import again is safe.</p>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Object.entries(summary).map(([k, s]) => (
                <div key={k} className="rounded-lg border px-3 py-2">
                  <div className="text-xs text-muted-foreground">{k}</div>
                  <div className="num text-sm font-semibold">
                    {s.created} new {s.skipped > 0 && <span className="font-normal text-muted-foreground">· {s.skipped} skipped</span>}
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-5 flex flex-wrap gap-2">
              <Button asChild>
                <Link href="/">Open dashboard</Link>
              </Button>
              <Button asChild variant="outline">
                <Link href="/needs-attention">Review data checks</Link>
              </Button>
              <Button variant="ghost" onClick={() => { setSummary(null); setFile(null); setPreview(null) }}>
                Import another file
              </Button>
            </div>
          </div>
        </div>
      </div>
    )
  }

  return (
    <div className="space-y-5">
      <div
        onDragOver={e => {
          e.preventDefault()
          setDrag(true)
        }}
        onDragLeave={() => setDrag(false)}
        onDrop={e => {
          e.preventDefault()
          setDrag(false)
          choose(e.dataTransfer.files[0])
        }}
        className={cn(
          'flex flex-col items-center gap-3 rounded-2xl border-2 border-dashed bg-card px-6 py-12 text-center transition-colors',
          drag ? 'border-brand bg-brand-soft/40' : 'border-border',
        )}
      >
        {pending ? <Loader2 className="size-7 animate-spin text-muted-foreground" /> : <UploadCloud className="size-7 text-muted-foreground" />}
        {file ? (
          <div className="flex items-center gap-2 rounded-lg bg-muted px-3 py-1.5 text-sm">
            <FileSpreadsheet className="size-4 text-positive" /> {file.name}
            <button type="button" aria-label="Remove file" onClick={() => { setFile(null); setPreview(null); setError(null) }} className="text-muted-foreground hover:text-foreground">
              <X className="size-3.5" />
            </button>
          </div>
        ) : (
          <div>
            <p className="text-sm font-medium">Drop the tracker workbook here</p>
            <p className="text-xs text-muted-foreground">Automotive_Business_Management_Tracker (.xlsx). Nothing is saved until you confirm.</p>
          </div>
        )}
        <Button variant="outline" size="sm" onClick={() => input.current?.click()} disabled={pending || importing}>
          Choose file
        </Button>
        <input ref={input} type="file" hidden accept=".xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" onChange={e => choose(e.target.files?.[0])} />
      </div>

      {error && (
        <div role="alert" className="flex items-start gap-2 rounded-xl border border-negative/30 bg-negative-soft px-4 py-3 text-sm text-negative">
          <CircleAlert className="mt-0.5 size-4 shrink-0" /> {error}
        </div>
      )}

      {preview && (
        <div className="space-y-4">
          <div className="rounded-xl border bg-card p-5 shadow-xs">
            <h3 className="mb-3 text-sm font-semibold">What will be imported</h3>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Object.entries(preview.counts).map(([k, n]) => (
                <div key={k} className="rounded-lg border px-3 py-2">
                  <div className="text-xs text-muted-foreground">{k}</div>
                  <div className="num text-lg font-semibold">{n}</div>
                </div>
              ))}
            </div>
            {preview.sample.vehicles.length > 0 && (
              <details className="mt-4 text-sm">
                <summary className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground">Preview vehicles</summary>
                <ul className="mt-2 grid gap-1 sm:grid-cols-2">
                  {preview.sample.vehicles.map(v => (
                    <li key={v.code} className="flex gap-2 rounded-md bg-muted/50 px-2 py-1 text-xs">
                      <span className="num font-medium">{v.code}</span> {v.name}
                      <span className="ml-auto text-muted-foreground">
                        {v.status}
                        {v.container ? ` · ${v.container}` : ''}
                      </span>
                    </li>
                  ))}
                </ul>
              </details>
            )}
          </div>

          {(errors.length > 0 || warnings.length > 0) && (
            <div className="rounded-xl border bg-card p-5 shadow-xs">
              <h3 className="mb-1 text-sm font-semibold">Things to know</h3>
              <p className="mb-3 text-xs text-muted-foreground">
                Incomplete rows are still imported where possible and listed under Needs attention afterwards, so you can finish them in the app.
              </p>
              <ul className="scrollbar-thin max-h-72 space-y-1 overflow-y-auto text-sm">
                {[...errors, ...warnings].map((i, n) => (
                  <li key={n} className="flex items-start gap-2">
                    {i.level === 'error' ? <CircleAlert className="mt-0.5 size-3.5 shrink-0 text-negative" /> : <TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-warning" />}
                    <span>
                      <span className="text-muted-foreground">
                        {i.sheet}
                        {i.row ? ` row ${i.row}` : ''}:
                      </span>{' '}
                      {i.message}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}

          <div className="flex items-center justify-end gap-2">
            <Button variant="ghost" onClick={() => { setFile(null); setPreview(null) }} disabled={importing}>
              Cancel
            </Button>
            <Button onClick={confirm} disabled={importing}>
              {importing && <Loader2 className="animate-spin" />} Import {Object.entries(preview.counts).filter(([k]) => k !== 'Expense categories').reduce((a, [, b]) => a + b, 0)} records
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
