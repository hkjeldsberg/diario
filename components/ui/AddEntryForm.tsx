'use client'

import { useState, useRef } from 'react'
import { Entry } from '@/lib/types'
import { compressImage } from '@/lib/compressImage'
import { usePhotosPicker } from '@/lib/usePhotosPicker'
import SortableImageGrid from './SortableImageGrid'
import Spinner from './Spinner'

interface AddEntryFormProps {
  tabKey: string
  minDate: string  // ISO date string e.g. "2024-03-15"
  maxDate: string
  onSuccess: (newEntry: Entry) => void
}

export default function AddEntryForm({ tabKey, minDate, maxDate, onSuccess }: AddEntryFormProps) {
  const [open, setOpen] = useState(false)
  const [date, setDate] = useState(minDate)
  const [text, setText] = useState('')
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(null)
  const [mediaUrls, setMediaUrls] = useState<string[]>([])
  const [submitting, setSubmitting] = useState(false)
  const [error, setError] = useState('')
  const picker = usePhotosPicker((urls) => setMediaUrls((prev) => [...prev, ...urls]), setError)
  const importingCount = picker.state.phase === 'importing' ? picker.state.count : 0
  const fileRef = useRef<HTMLInputElement>(null)

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    if (files.length === 0) return

    setUploadProgress({ current: 0, total: files.length })
    setError('')

    const urls: string[] = []
    for (let idx = 0; idx < files.length; idx++) {
      setUploadProgress({ current: idx + 1, total: files.length })
      const file = await compressImage(files[idx])
      const form = new FormData()
      form.append('file', file)

      const res = await fetch('/api/media/upload', { method: 'POST', body: form })
      if (!res.ok) {
        const data = await res.json()
        setError(data.error ?? 'Opplasting feilet')
        setUploadProgress(null)
        return
      }
      const data = await res.json()
      urls.push(data.url)
    }

    setMediaUrls((prev) => [...prev, ...urls])
    setUploadProgress(null)
    // Reset file input
    if (fileRef.current) fileRef.current.value = ''
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (!text.trim() && mediaUrls.length === 0) {
      setError('Legg til tekst eller bilder')
      return
    }

    setSubmitting(true)
    setError('')

    const res = await fetch('/api/entries', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date, text, media_urls: mediaUrls }),
    })

    if (!res.ok) {
      const data = await res.json()
      setError(data.error ?? 'Noe gikk galt')
      setSubmitting(false)
      return
    }

    const newEntry: Entry = await res.json()
    onSuccess(newEntry)
    // Reset form
    setOpen(false)
    setText('')
    setMediaUrls([])
    setDate(minDate)
    setSubmitting(false)
  }

  return (
    <div className="mt-8">
      {!open ? (
        <button
          onClick={() => setOpen(true)}
          className="flex items-center gap-2 px-5 py-2.5 bg-terracotta text-cream rounded-full font-body text-sm hover:bg-terracotta/90 transition-colors shadow-sm"
        >
          <span className="text-lg leading-none">+</span>
          Legg til minne
        </button>
      ) : (
        <div className="bg-white rounded-2xl shadow-sm border border-dusty-rose/30 p-6 max-w-2xl">
          <h3 className="font-display text-xl text-stone-800 mb-4">Nytt minne</h3>

          <form onSubmit={handleSubmit} className="space-y-4">
            {/* Date picker */}
            <div>
              <label className="block font-body text-sm text-stone-600 mb-1">Dato</label>
              <input
                type="date"
                value={date}
                min={minDate}
                max={maxDate}
                onChange={(e) => setDate(e.target.value)}
                className="w-full border border-cream-dark rounded-lg px-3 py-2 font-body text-stone-800 bg-cream/50 focus:outline-none focus:ring-2 focus:ring-dusty-rose/50"
                required
              />
            </div>

            {/* Text area */}
            <div>
              <label className="block font-body text-sm text-stone-600 mb-1">Tekst</label>
              <textarea
                value={text}
                onChange={(e) => setText(e.target.value)}
                rows={10}
                placeholder="Skriv om dette øyeblikket..."
                className="w-full border border-cream-dark rounded-lg px-3 py-2 font-body text-stone-800 bg-cream/50 focus:outline-none focus:ring-2 focus:ring-dusty-rose/50 resize-y min-h-[240px]"
              />
            </div>

            {/* File upload */}
            <div>
              <label className="block font-body text-sm text-stone-600 mb-1">Bilder / video</label>
              <input
                ref={fileRef}
                type="file"
                accept="image/*,video/*"
                multiple
                onChange={handleFileChange}
                className="block w-full font-body text-sm text-stone-500 file:mr-3 file:py-1.5 file:px-4 file:rounded-full file:border-0 file:bg-sage/20 file:text-sage file:font-body file:text-sm hover:file:bg-sage/30"
              />
              {uploadProgress && (
                <div className="mt-2">
                  <p className="text-xs font-body text-stone-500 mb-1">
                    Behandler {uploadProgress.current} av {uploadProgress.total}...
                  </p>
                  <div className="h-1.5 bg-cream-dark rounded-full overflow-hidden">
                    <div
                      className="h-full bg-terracotta transition-all duration-300 ease-out rounded-full"
                      style={{ width: `${(uploadProgress.current / uploadProgress.total) * 100}%` }}
                    />
                  </div>
                </div>
              )}
              {(mediaUrls.length > 0 || importingCount > 0) && (
                <SortableImageGrid
                  className="mt-2 flex flex-wrap gap-2"
                  items={mediaUrls}
                  enabled={importingCount === 0}
                  onReorder={setMediaUrls}
                  renderItem={(url, i, { dragging }) => (
                    <div className={`relative w-16 h-16 rounded-lg overflow-hidden border transition-transform ${dragging ? 'border-terracotta scale-110 shadow-lg' : 'border-cream-dark'}`}>
                      <img src={url} alt="" draggable={false} className="w-full h-full object-cover pointer-events-none" />
                      <button
                        type="button"
                        onClick={() => setMediaUrls((prev) => prev.filter((_, j) => j !== i))}
                        className="absolute top-0.5 right-0.5 bg-white/80 rounded-full w-4 h-4 text-xs leading-none text-stone-600 hover:text-red-500 flex items-center justify-center"
                        aria-label="Fjern bilde"
                      >✕</button>
                    </div>
                  )}
                  trailing={Array.from({ length: importingCount }, (_, i) => (
                    <div key={`skeleton-${i}`} className="w-16 h-16 rounded-lg bg-cream-dark animate-pulse flex items-center justify-center text-stone-400" aria-hidden="true">
                      <Spinner className="w-4 h-4" />
                    </div>
                  ))}
                />
              )}
              {mediaUrls.length > 1 && (
                <p className="font-body text-[11px] text-stone-400 mt-1">Dra for å endre rekkefølge · hold inne på mobil</p>
              )}
            </div>

            {/* Google Photos Picker */}
            <div>
              {picker.state.phase === 'waiting' ? (
                <p className="text-sm font-body text-stone-500 flex items-center gap-2">
                  <Spinner className="w-4 h-4 text-sage" />
                  Velg bilder i Google Photos-fanen…
                  <button type="button" onClick={picker.cancel} className="text-terracotta underline">
                    Avbryt
                  </button>
                </p>
              ) : picker.state.phase === 'importing' ? (
                <p className="text-sm font-body text-stone-500 flex items-center gap-2">
                  <Spinner className="w-4 h-4 text-sage" />
                  Henter {picker.state.count} {picker.state.count === 1 ? 'bilde' : 'bilder'} fra Google Photos…
                </p>
              ) : (
                <button
                  type="button"
                  onClick={picker.start}
                  disabled={uploadProgress !== null || submitting}
                  className="text-sm font-body text-sage hover:text-sage/70 underline underline-offset-2 transition-colors disabled:opacity-50"
                >
                  Importer fra Google Photos
                </button>
              )}
            </div>

            {/* Error */}
            {error && (
              <p className="text-sm font-body text-terracotta" role="alert">{error}</p>
            )}

            {/* Buttons */}
            <div className="flex gap-3 pt-2">
              <button
                type="submit"
                disabled={submitting || uploadProgress !== null || importingCount > 0}
                className="px-5 py-2 bg-terracotta text-cream rounded-full font-body text-sm hover:bg-terracotta/90 transition-colors disabled:opacity-60"
              >
                {submitting ? 'Lagrer...' : 'Lagre'}
              </button>
              <button
                type="button"
                onClick={() => { setOpen(false); setError(''); }}
                className="px-5 py-2 text-stone-500 font-body text-sm hover:text-stone-700 transition-colors"
              >
                Avbryt
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  )
}
