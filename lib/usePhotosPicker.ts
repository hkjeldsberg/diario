'use client'

import { useCallback, useEffect, useRef, useState } from 'react'

export type PickerState =
  | { phase: 'idle' }
  | { phase: 'waiting' } // picker tab open, user is choosing photos
  | { phase: 'importing'; count: number } // photos chosen, server downloading them

const POLL_INTERVAL = 3000
const TIMEOUT = 5 * 60 * 1000

/**
 * Google Photos Picker flow: open picker → poll until photos are chosen →
 * import them (server downloads + re-uploads) → hand URLs to `onImported`.
 * Exposes the phase so the UI can show "waiting" vs. per-photo loading skeletons.
 */
export function usePhotosPicker(onImported: (urls: string[]) => void, onError: (msg: string) => void) {
  const [state, setState] = useState<PickerState>({ phase: 'idle' })
  const run = useRef(0) // bumping this cancels any in-flight poll/import loop
  const callbacks = useRef({ onImported, onError })
  callbacks.current = { onImported, onError }

  useEffect(() => () => { run.current++ }, [])

  const cancel = useCallback(() => {
    run.current++
    setState({ phase: 'idle' })
  }, [])

  const start = useCallback(async () => {
    const myRun = ++run.current
    const alive = () => run.current === myRun

    const res = await fetch('/api/photos/picker/create', { method: 'POST' })
    if (!res.ok) {
      if (res.status !== 501) callbacks.current.onError('Google Photos er ikke tilgjengelig')
      return
    }
    const { sessionId, pickerUri } = await res.json()
    if (!alive()) return
    setState({ phase: 'waiting' })
    window.open(pickerUri, '_blank', 'noopener')

    const startedAt = Date.now()
    while (alive()) {
      await new Promise((r) => setTimeout(r, POLL_INTERVAL))
      if (!alive()) return
      if (Date.now() - startedAt > TIMEOUT) {
        setState({ phase: 'idle' })
        callbacks.current.onError('Tidsavbrudd for Google Photos-valg')
        return
      }
      const pollRes = await fetch(`/api/photos/picker/${sessionId}`)
      if (!alive()) return
      if (!pollRes.ok) {
        setState({ phase: 'idle' })
        callbacks.current.onError('Kunne ikke hente fra Google Photos')
        return
      }
      const data: { ready: boolean; count?: number } = await pollRes.json()
      if (!data.ready) continue

      if (!data.count) {
        setState({ phase: 'idle' })
        return
      }
      setState({ phase: 'importing', count: data.count })
      const importRes = await fetch(`/api/photos/picker/${sessionId}`, { method: 'POST' })
      if (!alive()) return
      setState({ phase: 'idle' })
      if (!importRes.ok) {
        callbacks.current.onError('Kunne ikke importere bilder fra Google Photos')
        return
      }
      const { urls }: { urls: string[] } = await importRes.json()
      if (urls.length < data.count) {
        callbacks.current.onError(`${data.count - urls.length} av ${data.count} bilder kunne ikke importeres`)
      }
      if (urls.length) callbacks.current.onImported(urls)
      return
    }
  }, [])

  return { state, start, cancel }
}
