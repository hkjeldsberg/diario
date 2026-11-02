import { NextRequest, NextResponse } from 'next/server'
import { unsealData } from 'iron-session'
import { saveRefreshToken } from '@/lib/token-store'
import { sessionOptions } from '@/lib/session'
import { OAUTH_NONCE_COOKIE, OAUTH_STATE_TTL, OAuthState, isOAuthUserId } from '@/lib/oauth-state'

const CLIENT_CONFIG: Record<string, { id: string; secret: string }> = {
  gmail: {
    id: process.env.GOOGLE_CLIENT_ID!,
    secret: process.env.GOOGLE_CLIENT_SECRET!,
  },
  photos: {
    id: process.env.GOOGLE_CLIENT_ID_PHOTOS!,
    secret: process.env.GOOGLE_CLIENT_SECRET_PHOTOS!,
  },
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url)
  const code = searchParams.get('code')
  const state = searchParams.get('state')
  const error = searchParams.get('error')

  const appUrl = process.env.NEXT_PUBLIC_APP_URL

  if (error) return NextResponse.redirect(`${appUrl}/innstillinger?error=${error}`)
  if (!code || !state) return NextResponse.redirect(`${appUrl}/innstillinger?error=missing_params`)

  // Verify sealed state (unforgeable + expiring) and that it was issued to this browser.
  let decoded: Partial<OAuthState>
  try {
    decoded = await unsealData<OAuthState>(state, {
      password: sessionOptions.password as string,
      ttl: OAUTH_STATE_TTL,
    })
  } catch {
    decoded = {}
  }
  const nonceCookie = request.cookies.get(OAUTH_NONCE_COOKIE)?.value
  if (
    !decoded.nonce ||
    !nonceCookie ||
    decoded.nonce !== nonceCookie ||
    typeof decoded.service !== 'string' ||
    !isOAuthUserId(decoded.userId)
  ) {
    return NextResponse.redirect(`${appUrl}/innstillinger?error=invalid_state`)
  }
  const { service, userId } = decoded

  const config = CLIENT_CONFIG[service]
  if (!config) return NextResponse.redirect(`${appUrl}/innstillinger?error=invalid_service`)

  const redirectUri = `${appUrl}/api/auth/google/callback`

  const tokenRes = await fetch('https://oauth2.googleapis.com/token', {
    method: 'POST',
    headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({
      code,
      client_id: config.id,
      client_secret: config.secret,
      redirect_uri: redirectUri,
      grant_type: 'authorization_code',
    }),
  })

  const tokenData = await tokenRes.json()

  if (!tokenData.refresh_token) {
    return NextResponse.redirect(`${appUrl}/innstillinger?error=no_refresh_token`)
  }

  await saveRefreshToken(service, userId, tokenData.refresh_token)

  const response = NextResponse.redirect(`${appUrl}/innstillinger?connected=${service}_${userId}`)
  response.cookies.delete({ name: OAUTH_NONCE_COOKIE, path: '/api/auth/google' })
  return response
}
