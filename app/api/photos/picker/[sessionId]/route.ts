import { NextRequest, NextResponse } from 'next/server'
import { requireAuth, getSession } from '@/lib/auth'
import { pollPickerSession, deletePickerSession, isPickerConfigured, getAccessToken } from '@/lib/google-picker'
import { supabaseAdmin, STORAGE_BUCKET } from '@/lib/supabase'
import { randomUUID } from 'crypto'
import sharp from 'sharp'

type Params = { params: Promise<{ sessionId: string }> }

const IMPORT_CONCURRENCY = 4

/** Poll: has the user finished choosing? Cheap — returns only the count so the UI can show skeletons. */
export async function GET(_request: NextRequest, props: Params) {
  const { sessionId } = await props.params
  const authCheck = await requireAuth()
  if (authCheck) return authCheck

  if (!isPickerConfigured()) {
    return NextResponse.json({ error: 'Google Photos Picker not configured' }, { status: 501 })
  }

  const session = await getSession()
  try {
    const status = await pollPickerSession(sessionId, session.userId)
    if (!status.ready) return NextResponse.json({ ready: false })
    return NextResponse.json({ ready: true, count: status.mediaItems?.length ?? 0 })
  } catch (err) {
    console.error('Picker poll error:', err)
    return NextResponse.json({ error: 'Failed to poll picker session' }, { status: 503 })
  }
}

/** Import: download the chosen photos, compress, re-upload to Supabase Storage, return URLs in pick order. */
export async function POST(_request: NextRequest, props: Params) {
  const { sessionId } = await props.params
  const authCheck = await requireAuth()
  if (authCheck) return authCheck

  if (!isPickerConfigured()) {
    return NextResponse.json({ error: 'Google Photos Picker not configured' }, { status: 501 })
  }

  const session = await getSession()
  try {
    const status = await pollPickerSession(sessionId, session.userId)
    if (!status.ready) return NextResponse.json({ error: 'Selection not finished' }, { status: 409 })

    const token = await getAccessToken(session.userId)
    const items = status.mediaItems ?? []
    const results: (string | null)[] = new Array(items.length).fill(null)

    let next = 0
    const worker = async () => {
      while (next < items.length) {
        const i = next++
        results[i] = await importItem(items[i], token)
      }
    }
    await Promise.all(Array.from({ length: Math.min(IMPORT_CONCURRENCY, items.length) }, worker))

    await deletePickerSession(sessionId, session.userId)
    return NextResponse.json({ urls: results.filter((u): u is string => u !== null) })
  } catch (err) {
    console.error('Picker import error:', err)
    return NextResponse.json({ error: 'Failed to import picker session' }, { status: 503 })
  }
}

async function importItem(
  item: { mediaFile: { baseUrl: string; mimeType: string; filename: string } },
  token: string
): Promise<string | null> {
  try {
    const photoRes = await fetch(`${item.mediaFile.baseUrl}=d`, {
      headers: { Authorization: `Bearer ${token}` },
    })
    if (!photoRes.ok) {
      console.error(`Failed to download picker photo: ${photoRes.status} ${await photoRes.text()}`)
      return null
    }

    const rawBuffer = Buffer.from(await photoRes.arrayBuffer())
    const isImage = item.mediaFile.mimeType?.startsWith('image/')
    const body = isImage
      ? await sharp(rawBuffer)
          .rotate() // respect EXIF orientation before metadata is stripped
          .resize({ width: 2000, withoutEnlargement: true })
          .jpeg({ quality: 80 })
          .toBuffer()
      : rawBuffer
    const contentType = isImage ? 'image/jpeg' : item.mediaFile.mimeType
    const ext = isImage ? 'jpg' : (item.mediaFile.filename.split('.').pop() ?? 'bin')
    const filename = `picker/${randomUUID()}.${ext}`

    const { data, error } = await supabaseAdmin.storage
      .from(STORAGE_BUCKET)
      .upload(filename, body, { contentType, upsert: false })
    if (error) {
      console.error('Failed to upload picker photo:', error)
      return null
    }

    return supabaseAdmin.storage.from(STORAGE_BUCKET).getPublicUrl(data.path).data.publicUrl
  } catch (err) {
    console.warn('Failed to process picker item:', err)
    return null
  }
}
