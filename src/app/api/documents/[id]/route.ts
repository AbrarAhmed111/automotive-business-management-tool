import { NextResponse } from 'next/server'
import { getUser } from '@/lib/auth/session'
import { one } from '@/lib/db'
import { getFile } from '@/lib/storage'

const INLINE = /^(image\/(jpeg|png|webp)|application\/pdf)$/

export async function GET(req: Request, ctx: { params: Promise<{ id: string }> }) {
  const user = await getUser()
  if (!user) return new NextResponse('Not signed in', { status: 401 })
  const { id } = await ctx.params
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new NextResponse('Not found', { status: 404 })
  const doc = await one<{ storage_path: string; file_name: string; mime_type: string }>(
    `select storage_path, file_name, mime_type from documents where id = $1`,
    [id],
  )
  if (!doc) return new NextResponse('Not found', { status: 404 })
  const download = new URL(req.url).searchParams.has('download')
  try {
    const file = await getFile(doc.storage_path)
    if ('url' in file) return NextResponse.redirect(file.url)
    const disposition = !download && INLINE.test(doc.mime_type) ? 'inline' : 'attachment'
    return new NextResponse(new Uint8Array(file.data), {
      headers: {
        'Content-Type': doc.mime_type,
        'Content-Length': String(file.data.length),
        'Content-Disposition': `${disposition}; filename="${encodeURIComponent(doc.file_name)}"`,
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'; img-src 'self'; style-src 'unsafe-inline'; sandbox",
      },
    })
  } catch {
    return new NextResponse('File not available', { status: 404 })
  }
}
