import { NextRequest, NextResponse } from 'next/server'
import { cookies } from 'next/headers'
import { getIronSession, sealData } from 'iron-session'
import { randomBytes } from 'crypto'
import { SessionData, sessionOptions } from '@/lib/session'
import { OAUTH_NONCE_COOKIE, OAUTH_STATE_TTL, OAuthState, isOAuthUserId } from '@/lib/oauth-state'

const SCOPES: Record<string, string> = {
  gmail: 'https://www.googleapis.com/auth/gmail.readonly',
  photos: 'https://www.googleapis.com/auth/photospicker.mediaitems.readonly',
}

function getClientId(service: string): string {
  return service === 'gmail'
    ? process.env.GOOGLE_CLIENT_ID!
    : process.env.GOOGLE_CLIENT_ID_PHOTOS!
}

export async function GET(request: NextRequest) {
  const cookieStore = await cookies()
  const session = await getIronSession<SessionData>(cookieStore, sessionOptions)
  if (!session.isLoggedIn) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const { searchParams } = new URL(request.url)
  const service = searchParams.get('service')
  const userId = searchParams.get('userId') ?? session.userId ?? 'primary'

  if (!service || !SCOPES[service]) {
    return NextResponse.json({ error: 'Invalid service' }, { status: 400 })
  }
  if (!isOAuthUserId(userId)) {
    return NextResponse.json({ error: 'Invalid userId' }, { status: 400 })
  }

  // Sealed state can't be forged; the nonce cookie binds it to this browser.
  const nonce = randomBytes(16).toString('hex')
  const state = await sealData({ service, userId, nonce } satisfies OAuthState, {
    password: sessionOptions.password as string,
    ttl: OAUTH_STATE_TTL,
  })

  const appUrl = process.env.NEXT_PUBLIC_APP_URL
  const redirectUri = `${appUrl}/api/auth/google/callback`

  const authUrl = new URL('https://accounts.google.com/o/oauth2/v2/auth')
  authUrl.searchParams.set('client_id', getClientId(service))
  authUrl.searchParams.set('redirect_uri', redirectUri)
  authUrl.searchParams.set('response_type', 'code')
  authUrl.searchParams.set('scope', SCOPES[service])
  authUrl.searchParams.set('access_type', 'offline')
  authUrl.searchParams.set('prompt', 'consent')
  authUrl.searchParams.set('state', state)

  const response = NextResponse.redirect(authUrl.toString())
  // `lax` (not `strict` like the session) so it survives Google's top-level redirect back.
  response.cookies.set(OAUTH_NONCE_COOKIE, nonce, {
    httpOnly: true,
    secure: process.env.NODE_ENV === 'production',
    sameSite: 'lax',
    maxAge: OAUTH_STATE_TTL,
    path: '/api/auth/google',
  })
  return response
}
