import { supabaseAdmin, STORAGE_BUCKET } from './supabase'

const TRASH_PREFIX = 'trash/'

/** Bucket-relative path for one of our public URLs, or null if the URL isn't in our bucket. */
export function storagePathFromUrl(url: string): string | null {
  const base = process.env.SUPABASE_URL
  if (!base) return null
  const prefix = `${base.replace(/\/$/, '')}/storage/v1/object/public/${STORAGE_BUCKET}/`
  if (!url.startsWith(prefix)) return null
  const path = decodeURIComponent(url.slice(prefix.length).split('?')[0])
  return path && !path.startsWith(TRASH_PREFIX) && !path.includes('..') ? path : null
}

/**
 * Move media that no entry references any more into `trash/` (recoverable, not deleted).
 * Never throws — cleanup failures must not fail the user's edit.
 */
export async function trashUnreferencedMedia(urls: string[]): Promise<void> {
  for (const url of new Set(urls)) {
    const path = storagePathFromUrl(url)
    if (!path) continue
    try {
      const { count, error } = await supabaseAdmin
        .from('entries')
        .select('id', { count: 'exact', head: true })
        .contains('media_urls', [url])
      if (error || (count ?? 0) > 0) continue // still in use somewhere (or unsure) → keep

      const { error: moveError } = await supabaseAdmin.storage
        .from(STORAGE_BUCKET)
        .move(path, `${TRASH_PREFIX}${path}`)
      if (moveError) console.warn(`Failed to trash ${path}:`, moveError.message)
    } catch (err) {
      console.warn(`Failed to trash ${path}:`, err)
    }
  }
}
