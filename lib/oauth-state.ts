export const OAUTH_NONCE_COOKIE = 'diario-oauth-nonce'
export const OAUTH_STATE_TTL = 60 * 10 // 10 minutes

export const OAUTH_USER_IDS = ['primary', 'partner'] as const
export type OAuthUserId = (typeof OAUTH_USER_IDS)[number]

export interface OAuthState {
  service: string
  userId: OAuthUserId
  nonce: string
}

export function isOAuthUserId(value: unknown): value is OAuthUserId {
  return typeof value === 'string' && (OAUTH_USER_IDS as readonly string[]).includes(value)
}
