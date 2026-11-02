import { google, gmail_v1 } from 'googleapis'
import { EmailMessage } from './types'
import { getRefreshToken } from './token-store'

type Part = gmail_v1.Schema$MessagePart
type Gmail = gmail_v1.Gmail

// Raster formats only — SVG served from our own origin could execute script.
export const ALLOWED_IMAGE_TYPES = new Set([
  'image/jpeg', 'image/jpg', 'image/png', 'image/gif', 'image/webp', 'image/heic', 'image/heif',
])

// Gmail allows ~250 quota units/s per user; messages.get costs 5.
const FETCH_CONCURRENCY = 10

export async function getGmailClient(): Promise<Gmail> {
  const refreshToken =
    (await getRefreshToken('gmail', 'primary')) ?? process.env.GMAIL_REFRESH_TOKEN
  const auth = new google.auth.OAuth2(
    process.env.GOOGLE_CLIENT_ID,
    process.env.GOOGLE_CLIENT_SECRET
  )
  auth.setCredentials({ refresh_token: refreshToken })
  return google.gmail({ version: 'v1', auth })
}

function walkParts(part: Part | undefined, visit: (p: Part) => void) {
  if (!part) return
  visit(part)
  for (const child of part.parts ?? []) walkParts(child, visit)
}

const isAttachment = (p: Part) => Boolean(p.filename) || Boolean(p.body?.attachmentId)

// Bodies can be nested arbitrarily (multipart/mixed → multipart/alternative → text/html),
// so search the whole tree; prefer HTML, fall back to plain text.
function extractBody(payload: Part | undefined): { body: string; isHtml: boolean } {
  let html: Part | undefined
  let plain: Part | undefined
  walkParts(payload, (p) => {
    if (isAttachment(p) || !p.body?.data) return
    if (!html && p.mimeType === 'text/html') html = p
    if (!plain && p.mimeType === 'text/plain') plain = p
  })
  const chosen = html ?? plain
  if (!chosen?.body?.data) return { body: '', isHtml: false }
  return {
    body: Buffer.from(chosen.body.data, 'base64url').toString('utf-8'),
    isHtml: chosen === html,
  }
}

function imagePartIds(payload: Part | undefined): string[] {
  const ids: string[] = []
  walkParts(payload, (p) => {
    if (p.partId && p.mimeType && ALLOWED_IMAGE_TYPES.has(p.mimeType) && (p.body?.data || p.body?.attachmentId)) {
      ids.push(p.partId)
    }
  })
  return ids
}

export function getHeader(headers: gmail_v1.Schema$MessagePartHeader[] | undefined, name: string): string {
  return headers?.find((h) => h.name?.toLowerCase() === name.toLowerCase())?.value ?? ''
}

/** True if the message was sent to the diary address (guards the attachment route). */
export function isDiaryMessage(msg: gmail_v1.Schema$Message, toAddress: string): boolean {
  const headers = msg.payload?.headers
  const recipients = ['to', 'cc', 'delivered-to'].map((h) => getHeader(headers, h)).join(',')
  return recipients.toLowerCase().includes(toAddress.toLowerCase())
}

/** Returns the decoded bytes + mime type of an image part, or null if not an allowed image. */
export async function fetchImagePart(
  gmail: Gmail,
  msg: gmail_v1.Schema$Message,
  partId: string
): Promise<{ data: Buffer; mimeType: string } | null> {
  let part: Part | undefined
  walkParts(msg.payload, (p) => { if (p.partId === partId) part = p })
  if (!part?.mimeType || !ALLOWED_IMAGE_TYPES.has(part.mimeType)) return null

  let b64 = part.body?.data
  if (!b64 && part.body?.attachmentId && msg.id) {
    const res = await gmail.users.messages.attachments.get({
      userId: 'me',
      messageId: msg.id,
      id: part.body.attachmentId,
    })
    b64 = res.data.data ?? undefined
  }
  if (!b64) return null
  return { data: Buffer.from(b64, 'base64url'), mimeType: part.mimeType }
}

async function mapWithConcurrency<T, R>(items: T[], limit: number, fn: (item: T) => Promise<R>): Promise<R[]> {
  const results: R[] = new Array(items.length)
  let next = 0
  const workers = Array.from({ length: Math.min(limit, items.length) }, async () => {
    while (next < items.length) {
      const i = next++
      results[i] = await fn(items[i])
    }
  })
  await Promise.all(workers)
  return results
}

export async function fetchEmails(): Promise<EmailMessage[]> {
  if (!process.env.GOOGLE_CLIENT_ID) {
    return []
  }

  const toAddress = process.env.GMAIL_TO_ADDRESS
  if (!toAddress) return []

  try {
    const gmail = await getGmailClient()

    const listRes = await gmail.users.messages.list({
      userId: 'me',
      q: `to:${toAddress}`,
      maxResults: 50,
    })

    const ids = (listRes.data.messages ?? []).map((m) => m.id).filter((id): id is string => Boolean(id))
    if (ids.length === 0) return []

    const emails = await mapWithConcurrency(ids, FETCH_CONCURRENCY, async (id): Promise<EmailMessage | null> => {
      try {
        const { data: msg } = await gmail.users.messages.get({ userId: 'me', id, format: 'full' })
        const headers = msg.payload?.headers

        // Skip automated Google emails
        const from = getHeader(headers, 'from')
        if (from.includes('@google.com') || from.includes('@accounts.google.com')) return null

        const { body, isHtml } = extractBody(msg.payload)
        // Images are served lazily by /api/emails/[id]/parts/[partId] — keeps the page payload small.
        const attachmentUrls = imagePartIds(msg.payload).map(
          (partId) => `/api/emails/${encodeURIComponent(id)}/parts/${encodeURIComponent(partId)}`
        )

        return {
          id,
          from,
          subject: getHeader(headers, 'subject') || '(ingen emne)',
          date: getHeader(headers, 'date'),
          snippet: msg.snippet ?? '',
          body,
          isHtml,
          attachmentUrls: attachmentUrls.length > 0 ? attachmentUrls : undefined,
        }
      } catch (err) {
        console.warn(`Failed to fetch message ${id}:`, err)
        return null
      }
    })

    return emails.filter((e): e is EmailMessage => e !== null)
  } catch (err: unknown) {
    const error = err as { message?: string; code?: number }
    if (error?.message?.includes('invalid_grant') || error?.code === 401) {
      console.warn('Gmail refresh token expired or invalid — returning empty inbox')
      return []
    }
    throw err
  }
}
