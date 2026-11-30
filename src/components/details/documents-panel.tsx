'use client'
/* eslint-disable @next/next/no-img-element */

import { useCallback, useEffect, useRef, useState } from 'react'
import { useRouter } from 'next/navigation'
import { toast } from 'sonner'
import { ChevronLeft, ChevronRight, Download, FileText, Loader2, Star, Trash2, UploadCloud, X } from 'lucide-react'
import { cn } from '@/lib/utils'
import { Button } from '@/components/ui/button'
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select'
import { Dialog, DialogContent, DialogTitle } from '@/components/ui/dialog'
import { useConfirm } from '@/components/common'
import { deleteDocument, setPrimaryPhoto } from '@/lib/actions/documents'
import { DOCUMENT_CATEGORIES, MAX_UPLOAD_BYTES } from '@/lib/constants'
import { formatDate } from '@/lib/format'

type Doc = {
  id: string
  file_name: string
  mime_type: string
  size_bytes: number
  category: string
  is_primary: boolean
  created_at: string
}

const sizeLabel = (b: number) => (b > 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`)
const catLabel = (c: string) => DOCUMENT_CATEGORIES.find(x => x.value === c)?.label ?? c

export function DocumentsPanel({ entityType, entityId, docs }: { entityType: string; entityId: string; docs: Doc[] }) {
  const router = useRouter()
  const inputRef = useRef<HTMLInputElement>(null)
  const [drag, setDrag] = useState(false)
  const [uploading, setUploading] = useState(false)
  const [category, setCategory] = useState('auto')
  const [lightbox, setLightbox] = useState<number | null>(null)
  const { confirm, dialog } = useConfirm()
  const images = docs.filter(d => d.mime_type.startsWith('image/'))
  const files = docs.filter(d => !d.mime_type.startsWith('image/'))

  const upload = useCallback(
    async (list: FileList | File[]) => {
      const arr = Array.from(list)
      if (!arr.length) return
      const tooBig = arr.filter(f => f.size > MAX_UPLOAD_BYTES)
      if (tooBig.length) toast.error(`${tooBig.length} file(s) are larger than 15 MB and were skipped`)
      const ok = arr.filter(f => f.size <= MAX_UPLOAD_BYTES)
      if (!ok.length) return
      const fd = new FormData()
      fd.set('entity_type', entityType)
      fd.set('entity_id', entityId)
      if (category !== 'auto') fd.set('category', category)
      ok.forEach(f => fd.append('files', f))
      setUploading(true)
      try {
        const res = await fetch('/api/documents', { method: 'POST', body: fd })
        const json = await res.json()
        if (!res.ok) throw new Error(json.error ?? 'Upload failed')
        const results = json.results as { name: string; ok: boolean; error?: string }[]
        const good = results.filter(r => r.ok).length
        const bad = results.filter(r => !r.ok)
        if (good) toast.success(`${good} file${good === 1 ? '' : 's'} uploaded`)
        bad.forEach(b => toast.error(`${b.name}: ${b.error}`))
        router.refresh()
      } catch (err) {
        toast.error((err as Error).message)
      } finally {
        setUploading(false)
        if (inputRef.current) inputRef.current.value = ''
      }
    },
    [category, entityId, entityType, router],
  )

  useEffect(() => {
    if (lightbox === null) return
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'ArrowRight') setLightbox(i => (i === null ? i : (i + 1) % images.length))
      if (e.key === 'ArrowLeft') setLightbox(i => (i === null ? i : (i - 1 + images.length) % images.length))
    }
    window.addEventListener('keydown', onKey)
    return () => window.removeEventListener('keydown', onKey)
  }, [lightbox, images.length])

  const remove = (d: Doc) =>
    confirm({
      title: `Remove ${d.file_name}?`,
      description: 'The file is deleted for good. This is noted in Change history.',
      destructive: true,
      confirmLabel: 'Remove file',
      onConfirm: () => deleteDocument(d.id),
    })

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
          void upload(e.dataTransfer.files)
        }}
        className={cn(
          'flex flex-col items-center gap-3 rounded-xl border-2 border-dashed px-6 py-8 text-center transition-colors',
          drag ? 'border-brand bg-brand-soft/50' : 'border-border',
        )}
      >
        {uploading ? <Loader2 className="size-6 animate-spin text-muted-foreground" /> : <UploadCloud className="size-6 text-muted-foreground" />}
        <div>
          <p className="text-sm font-medium">Drop photos or documents here</p>
          <p className="text-xs text-muted-foreground">JPG, PNG, WEBP, HEIC, PDF, Word, Excel · up to 15 MB each · stored privately</p>
        </div>
        <div className="flex flex-wrap items-center justify-center gap-2">
          <Select value={category} onValueChange={setCategory}>
            <SelectTrigger size="sm" className="w-40" aria-label="Document type">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="auto">Detect type</SelectItem>
              {DOCUMENT_CATEGORIES.map(c => (
                <SelectItem key={c.value} value={c.value}>
                  {c.label}
                </SelectItem>
              ))}
            </SelectContent>
          </Select>
          <Button size="sm" variant="outline" disabled={uploading} onClick={() => inputRef.current?.click()}>
            Choose files
          </Button>
          <input
            ref={inputRef}
            type="file"
            multiple
            hidden
            accept="image/*,application/pdf,.doc,.docx,.xls,.xlsx,.txt"
            onChange={e => e.target.files && void upload(e.target.files)}
          />
        </div>
      </div>

      {images.length > 0 && (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {images.map((d, i) => (
            <figure key={d.id} className="group relative overflow-hidden rounded-xl border bg-muted">
              <button type="button" className="block w-full" onClick={() => setLightbox(i)} aria-label={`View ${d.file_name}`}>
                <img src={`/api/documents/${d.id}`} alt={d.file_name} loading="lazy" className="aspect-[4/3] w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]" />
              </button>
              {d.is_primary && (
                <span className="absolute top-2 left-2 rounded-full bg-black/60 px-2 py-0.5 text-[10px] font-medium text-white backdrop-blur">Main photo</span>
              )}
              <div className="absolute top-2 right-2 flex gap-1 opacity-0 transition-opacity group-hover:opacity-100 focus-within:opacity-100">
                {!d.is_primary && (
                  <Button
                    size="icon-xs"
                    variant="secondary"
                    aria-label="Set as main photo"
                    onClick={async () => {
                      const r = await setPrimaryPhoto(d.id)
                      if (r.ok) {
                        toast.success('Main photo set')
                        router.refresh()
                      } else toast.error(r.error)
                    }}
                  >
                    <Star />
                  </Button>
                )}
                <Button size="icon-xs" variant="secondary" aria-label="Remove" onClick={() => remove(d)}>
                  <Trash2 />
                </Button>
              </div>
            </figure>
          ))}
        </div>
      )}

      {files.length > 0 && (
        <ul className="divide-y rounded-xl border">
          {files.map(d => (
            <li key={d.id} className="flex items-center gap-3 px-3 py-2.5">
              <span className="grid size-9 shrink-0 place-items-center rounded-lg bg-muted text-muted-foreground">
                <FileText className="size-4" />
              </span>
              <div className="min-w-0 flex-1">
                <a href={`/api/documents/${d.id}`} target="_blank" rel="noreferrer" className="block truncate text-sm font-medium hover:underline">
                  {d.file_name}
                </a>
                <div className="text-xs text-muted-foreground">
                  {catLabel(d.category)} · {sizeLabel(d.size_bytes)} · {formatDate(d.created_at)}
                </div>
              </div>
              <Button size="icon-sm" variant="ghost" asChild aria-label="Download">
                <a href={`/api/documents/${d.id}?download`}>
                  <Download />
                </a>
              </Button>
              <Button size="icon-sm" variant="ghost" aria-label="Remove" onClick={() => remove(d)}>
                <Trash2 />
              </Button>
            </li>
          ))}
        </ul>
      )}

      {!docs.length && <p className="text-center text-xs text-muted-foreground">No files yet. Add auction sheets, bill of lading, invoices, receipts and photos here.</p>}

      <Dialog open={lightbox !== null} onOpenChange={o => !o && setLightbox(null)}>
        <DialogContent showCloseButton={false} className="max-w-[min(96vw,1100px)] border-0 bg-black p-0 sm:max-w-[min(96vw,1100px)]">
          <DialogTitle className="sr-only">Photo viewer</DialogTitle>
          {lightbox !== null && images[lightbox] && (
            <div className="relative">
              <img src={`/api/documents/${images[lightbox].id}`} alt={images[lightbox].file_name} className="max-h-[85vh] w-full rounded-lg object-contain" />
              <Button size="icon" variant="secondary" className="absolute top-3 right-3" onClick={() => setLightbox(null)} aria-label="Close">
                <X />
              </Button>
              {images.length > 1 && (
                <>
                  <Button size="icon" variant="secondary" className="absolute top-1/2 left-3 -translate-y-1/2" onClick={() => setLightbox((lightbox - 1 + images.length) % images.length)} aria-label="Previous">
                    <ChevronLeft />
                  </Button>
                  <Button size="icon" variant="secondary" className="absolute top-1/2 right-3 -translate-y-1/2" onClick={() => setLightbox((lightbox + 1) % images.length)} aria-label="Next">
                    <ChevronRight />
                  </Button>
                </>
              )}
              <p className="num absolute bottom-3 left-1/2 -translate-x-1/2 rounded-full bg-black/60 px-3 py-1 text-xs text-white">
                {lightbox + 1} / {images.length}
              </p>
            </div>
          )}
        </DialogContent>
      </Dialog>
      {dialog}
    </div>
  )
}
