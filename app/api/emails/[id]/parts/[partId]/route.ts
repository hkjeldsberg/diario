import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { fetchImagePart, getGmailClient, isDiaryMessage } from '@/lib/gmail'

// Gmail message parts are immutable, so the browser can cache them for good.
const CACHE_HEADER = 'private, max-age=31536000, immutable'

export async function GET(
  _request: NextRequest,
  props: { params: Promise<{ id: string; partId: string }> }
) {
  const params = await props.params;
  const authCheck = await requireAuth()
  if (authCheck) return authCheck

  const toAddress = process.env.GMAIL_TO_ADDRESS
  if (!process.env.GOOGLE_CLIENT_ID || !toAddress) {
    return NextResponse.json({ error: 'Gmail not configured' }, { status: 501 })
  }

  try {
    const gmail = await getGmailClient()
    const { data: msg } = await gmail.users.messages.get({ userId: 'me', id: params.id, format: 'full' })

    // Only expose attachments from mail sent to the diary address, not the whole inbox.
    if (!isDiaryMessage(msg, toAddress)) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    const image = await fetchImagePart(gmail, msg, params.partId)
    if (!image) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }

    return new NextResponse(new Uint8Array(image.data), {
      headers: {
        'Content-Type': image.mimeType,
        'Cache-Control': CACHE_HEADER,
        'X-Content-Type-Options': 'nosniff',
        'Content-Security-Policy': "default-src 'none'",
      },
    })
  } catch (err) {
    const code = (err as { code?: number })?.code
    if (code === 404 || code === 400) {
      return NextResponse.json({ error: 'Not found' }, { status: 404 })
    }
    console.error('Gmail attachment error:', err)
    return NextResponse.json({ error: 'Failed to fetch attachment' }, { status: 502 })
  }
}
