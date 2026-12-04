'use client'

import { useRef, useState, useTransition } from 'react'
import Link from 'next/link'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { CircleAlert, CircleCheck, Copy, FileSpreadsheet, Loader2, RefreshCw, SkipForward, TriangleAlert, UploadCloud, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { previewImport, runImport, type PreviewResult } from '@/lib/actions/import'
import type { DuplicateMode, ImportSummary } from '@/lib/import'

const MODES: { value: DuplicateMode; label: string; help: string; icon: typeof Copy }[] = [
  { value: 'skip', label: 'Skip them', help: 'Keep what is in the app. Only new rows are imported.', icon: SkipForward },
  { value: 'update', label: 'Update them', help: 'Overwrite the app with the values in this file. Empty cells keep the value in the app.', icon: RefreshCw },
  { value: 'both', label: 'Save both', help: 'Keep the existing records and save these rows again as new records with new IDs. This creates duplicates.', icon: Copy },
]

export function ImportWizard() {
  const router = useRouter()
  const input = useRef<HTMLInputElement>(null)
  const [file, setFile] = useState<File | null>(null)
  const [drag, setDrag] = useState(false)
  const [preview, setPreview] = useState<Extract<PreviewResult, { ok: true }> | null>(null)
  const [error, setError] = useState<string | null>(null)
  const [summary, setSummary] = useState<ImportSummary | null>(null)
  const [mode, setMode] = useState<DuplicateMode | null>(null)
  const [pending, start] = useTransition()
  const [importing, startImport] = useTransition()

  const choose = (f: File | undefined) => {
    if (!f) return
    setFile(f)
    setPreview(null)
    setSummary(null)
    setError(null)
    setMode(null)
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
    fd.set('mode', mode ?? 'skip')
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
  const dupes = preview?.duplicates.filter(d => d.existing > 0) ?? []
  const dupTotal = preview?.duplicates.reduce((a, d) => a + d.existing, 0) ?? 0
  const rowTotal = preview?.duplicates.reduce((a, d) => a + d.total, 0) ?? 0
  const mustChoose = dupTotal > 0 && !mode
  const reset = () => {
    setFile(null)
    setPreview(null)
    setMode(null)
    if (input.current) input.current.value = ''
  }

  if (summary) {
    const total = Object.values(summary).reduce((a, s) => a + s.created, 0)
    const updated = Object.values(summary).reduce((a, s) => a + s.updated, 0)
    return (
      <div className="rounded-xl border bg-card p-6 shadow-xs">
        <div className="flex items-start gap-3">
          <span className="grid size-10 place-items-center rounded-xl bg-positive-soft text-positive">
            <CircleCheck className="size-5" />
          </span>
          <div className="flex-1">
            <h2 className="text-base font-semibold">Import complete — {total} records created{updated > 0 && `, ${updated} updated`}</h2>
            <p className="text-sm text-muted-foreground">Open the dashboard to see the new figures, or review data checks for anything incomplete.</p>
            <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {Object.entries(summary).map(([k, s]) => (
                <div key={k} className="rounded-lg border px-3 py-2">
                  <div className="text-xs text-muted-foreground">{k}</div>
                  <div className="num text-sm font-semibold">
                    {s.created} new
                    {s.updated > 0 && <span className="font-normal text-muted-foreground"> · {s.updated} updated</span>}
                    {s.skipped > 0 && <span className="font-normal text-muted-foreground"> · {s.skipped} skipped</span>}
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
              <Button variant="ghost" onClick={() => { setSummary(null); reset() }}>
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
            <button type="button" aria-label="Remove file" onClick={() => { reset(); setError(null) }} className="text-muted-foreground hover:text-foreground">
              <X className="size-3.5" />
            </button>
          </div>
        ) : (
          <div>
            <p className="text-sm font-medium">Drop your Excel tracker file here</p>
            <p className="text-xs text-muted-foreground">.xlsx only, in the tracker layout described above. Nothing is saved until you confirm.</p>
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
                <summary className="cursor-pointer text-xs font-medium text-muted-foreground hover:text-foreground">Preview cars</summary>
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

          {dupes.length > 0 && (
            <div role="alert" className="rounded-xl border border-warning/40 bg-warning-soft/40 p-5 shadow-xs">
              <div className="flex items-start gap-2">
                <TriangleAlert className="mt-0.5 size-4 shrink-0 text-warning" />
                <div className="min-w-0 flex-1">
                  <h3 className="text-sm font-semibold">
                    {dupTotal * 2 >= rowTotal ? 'Most of this data is already in the app' : 'Some of this data is already in the app'}
                  </h3>
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    {dupTotal} of {rowTotal} rows match records that already exist (same ID, or same car, date, amount and currency). Choose what to do with them.
                  </p>
                  <div className="mt-3 flex flex-wrap gap-2">
                    {dupes.map(d => (
                      <span key={d.entity} className="rounded-md border bg-card px-2 py-1 text-xs">
                        {d.entity}: <span className="num font-semibold">{d.existing}</span> of <span className="num">{d.total}</span>
                      </span>
                    ))}
                  </div>
                  <div role="radiogroup" aria-label="What to do with records that already exist" className="mt-4 grid gap-2 sm:grid-cols-3">
                    {MODES.map(m => (
                      <button
                        key={m.value}
                        type="button"
                        role="radio"
                        aria-checked={mode === m.value}
                        onClick={() => setMode(m.value)}
                        disabled={importing}
                        className={cn(
                          'flex flex-col items-start gap-1 rounded-lg border bg-card p-3 text-left transition-colors hover:border-brand/60',
                          mode === m.value && 'border-brand ring-2 ring-brand/30',
                        )}
                      >
                        <span className="flex items-center gap-1.5 text-sm font-medium">
                          <m.icon className="size-3.5" /> {m.label}
                        </span>
                        <span className="text-xs text-muted-foreground">{m.help}</span>
                      </button>
                    ))}
                  </div>
                  <p className="mt-3 text-xs text-muted-foreground">Not sure? Click Stop below — nothing has been saved yet.</p>
                </div>
              </div>
            </div>
          )}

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
            {mustChoose && <span className="mr-auto text-xs text-muted-foreground">Choose what to do with existing records first.</span>}
            <Button variant="ghost" onClick={reset} disabled={importing}>
              {dupTotal > 0 ? 'Stop' : 'Cancel'}
            </Button>
            <Button onClick={confirm} disabled={importing || mustChoose}>
              {importing && <Loader2 className="animate-spin" />}{' '}
              {mode === 'skip'
                ? `Import ${rowTotal - dupTotal} new records`
                : mode === 'update'
                  ? `Import ${rowTotal - dupTotal} new, update ${dupTotal}`
                  : `Import ${rowTotal} records`}
            </Button>
          </div>
        </div>
      )}
    </div>
  )
}
