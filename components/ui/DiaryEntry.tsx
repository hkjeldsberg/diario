'use client'

import { useState, useRef, useEffect } from 'react'
import Image from 'next/image'
import { motion } from 'motion/react'
import { Entry } from '@/lib/types'
import { compressImage } from '@/lib/compressImage'
import { usePhotosPicker } from '@/lib/usePhotosPicker'
import SortableImageGrid from './SortableImageGrid'
import Spinner from './Spinner'

interface DiaryEntryProps {
  entry: Entry
  onUpdate?: (updated: Entry) => void
  onDelete?: (id: string) => void
  index?: number
}

export default function DiaryEntry({ entry, onUpdate, onDelete, index = 0 }: DiaryEntryProps) {
  const [uploadProgress, setUploadProgress] = useState<{ current: number; total: number } | null>(null)
  const [error, setError] = useState('')
  const fileRef = useRef<HTMLInputElement>(null)

  // Edit-mode state
  const [editing, setEditing] = useState(false)
  const [editText, setEditText] = useState(entry.text ?? '')
  const [saving, setSaving] = useState(false)

  // Date edit state
  const [editingDate, setEditingDate] = useState(false)
  const [editDateValue, setEditDateValue] = useState(entry.date)
  const [savingDate, setSavingDate] = useState(false)

  // Delete state
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [deleting, setDeleting] = useState(false)

  // Hovered image (zooms the cropped tile). Tracked by URL, not index, so it survives reordering.
  const [hoveredUrl, setHoveredUrl] = useState<string | null>(null)

  const textareaRef = useRef<HTMLTextAreaElement>(null)

  // Size the editor to fit the existing text when it opens (user can still drag to resize).
  useEffect(() => {
    const el = textareaRef.current
    if (!editing || !el) return
    el.style.height = 'auto'
    el.style.height = `${Math.max(240, el.scrollHeight + 4)}px`
  }, [editing])

  // Always read the latest media list in async callbacks (picker import can finish after other edits).
  const mediaRef = useRef(entry.media_urls ?? [])
  mediaRef.current = entry.media_urls ?? []

  const picker = usePhotosPicker(
    (urls) => saveMediaUrls([...mediaRef.current, ...urls], 'Kunne ikke lagre bilder'),
    setError
  )

  const formattedDate = new Date(entry.date).toLocaleDateString('nb-NO', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
  })

  async function handleFileChange(e: React.ChangeEvent<HTMLInputElement>) {
    const files = Array.from(e.target.files ?? [])
    if (files.length === 0) return

    setUploadProgress({ current: 0, total: files.length })
    setError('')

    const newUrls: string[] = []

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
      newUrls.push(data.url)
    }

    // Append new URLs to existing ones and PATCH the entry
    const updatedUrls = [...(entry.media_urls ?? []), ...newUrls]

    const patchRes = await fetch(`/api/entries/${entry.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ media_urls: updatedUrls }),
    })

    if (!patchRes.ok) {
      setError('Kunne ikke lagre bilder')
      setUploadProgress(null)
      return
    }

    const updated: Entry = await patchRes.json()
    onUpdate?.(updated)

    setUploadProgress(null)
    if (fileRef.current) fileRef.current.value = ''
  }

  function handleDateClick() {
    setEditDateValue(entry.date)
    setEditingDate(true)
  }

  async function handleDateSave() {
    setSavingDate(true)
    const patchRes = await fetch(`/api/entries/${entry.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ date: editDateValue }),
    })
    if (!patchRes.ok) {
      setError('Kunne ikke lagre dato')
      setSavingDate(false)
      return
    }
    const updated: Entry = await patchRes.json()
    onUpdate?.(updated)
    setSavingDate(false)
    setEditingDate(false)
  }

  function handleDateCancel() {
    setEditingDate(false)
  }

  function handleEditClick() {
    setEditText(entry.text ?? '')
    setEditing(true)
    setError('')
  }

  function handleCancelEdit() {
    setEditing(false)
    setError('')
  }

  async function handleSaveEdit() {
    setSaving(true)
    setError('')

    const patchRes = await fetch(`/api/entries/${entry.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ text: editText }),
    })

    if (!patchRes.ok) {
      setError('Kunne ikke lagre tekst')
      setSaving(false)
      return
    }

    const updated: Entry = await patchRes.json()
    onUpdate?.(updated)
    setSaving(false)
    setEditing(false)
  }

  async function handleDelete() {
    setDeleting(true)
    const res = await fetch(`/api/entries/${entry.id}`, { method: 'DELETE' })
    if (!res.ok) {
      setError('Kunne ikke slette innlegget')
      setDeleting(false)
      setConfirmDelete(false)
      return
    }
    onDelete?.(entry.id)
  }

  async function saveMediaUrls(urls: string[], errorMsg: string) {
    const previous = entry
    onUpdate?.({ ...entry, media_urls: urls }) // optimistic
    const patchRes = await fetch(`/api/entries/${entry.id}`, {
      method: 'PATCH',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ media_urls: urls }),
    })
    if (patchRes.ok) {
      onUpdate?.(await patchRes.json())
    } else {
      onUpdate?.(previous)
      setError(errorMsg)
    }
  }

  function handleRemoveImage(index: number) {
    return saveMediaUrls((entry.media_urls ?? []).filter((_, i) => i !== index), 'Kunne ikke slette bildet')
  }

  function handleReorder(urls: string[]) {
    setHoveredUrl(null)
    return saveMediaUrls(urls, 'Kunne ikke lagre rekkefølgen')
  }

  const importingCount = picker.state.phase === 'importing' ? picker.state.count : 0
  const hasImages = (entry.media_urls?.length ?? 0) > 0 || importingCount > 0
  const isOdd = index % 2 === 1

  // Text content block (display or edit mode)
  const textBlock = (
    <div className="order-1">
      {editing ? (
        <>
          <textarea
            ref={textareaRef}
            value={editText}
            onChange={(e) => setEditText(e.target.value)}
            className="font-body text-stone-700 leading-relaxed w-full border border-dusty-rose/40 rounded-lg p-3 resize-y min-h-[240px] focus:outline-none focus:ring-1 focus:ring-terracotta/40"
          />
          <div className="flex items-center gap-2 mt-2">
            {saving && (
              <span className="font-body text-xs text-stone-400">Lagrer...</span>
            )}
            <button
              type="button"
              onClick={handleSaveEdit}
              disabled={saving}
              className="text-xs font-body bg-terracotta text-white px-3 py-1 rounded-lg hover:bg-terracotta/80 disabled:opacity-50"
            >
              Lagre
            </button>
            <button
              type="button"
              onClick={handleCancelEdit}
              disabled={saving}
              className="text-xs font-body text-stone-500 hover:text-stone-700 px-2 py-1 disabled:opacity-50"
            >
              Avbryt
            </button>
          </div>
        </>
      ) : (
        entry.text && (
          <p className="font-pappa text-2xl text-stone-700 leading-relaxed whitespace-pre-wrap mb-3">
            {entry.text}
          </p>
        )
      )}
    </div>
  )

  // Side images block — draggable polaroid grid. On desktop it floats beside the text so
  // longer text wraps underneath it; on mobile it stacks below the text.
  const imagesBlock = hasImages ? (
    <div className={`order-2 md:w-2/5 overflow-visible md:mb-4 ${isOdd ? 'md:float-left md:mr-6' : 'md:float-right md:ml-6'}`}>
      <SortableImageGrid
        items={entry.media_urls ?? []}
        enabled={importingCount === 0}
        onReorder={handleReorder}
        renderItem={(url, i, { dragging, anyDragging }) => {
          const rot = ((i % 5) - 2) * 2.5
          const zoomed = !anyDragging && hoveredUrl === url
          return (
            <motion.div
              layout
              className={`relative group/img bg-white p-2 pb-7 select-none ${dragging ? 'shadow-xl ring-2 ring-terracotta/50' : 'shadow-md'}`}
              initial={{ rotate: 0, opacity: 0, y: -8 }}
              animate={{ rotate: zoomed || dragging ? 0 : rot, opacity: 1, y: 0, scale: dragging ? 1.06 : zoomed ? 2 : 1 }}
              transition={{ type: 'spring', stiffness: 150, damping: 20, opacity: { duration: 0.3 } }}
              style={{ willChange: 'transform', transformOrigin: 'center center', zIndex: zoomed || dragging ? 50 : 1 }}
              onHoverStart={() => { if (!anyDragging) setHoveredUrl(url) }}
              onHoverEnd={() => setHoveredUrl((h) => (h === url ? null : h))}
            >
              <div className="relative w-full aspect-square overflow-hidden bg-white">
                <Image
                  src={url}
                  alt={`Bilde ${i + 1} fra ${formattedDate}`}
                  fill
                  draggable={false}
                  className="object-cover pointer-events-none"
                  sizes="(min-width: 768px) 25vw, 50vw"
                />
              </div>
              {!anyDragging && (
                <button
                  type="button"
                  onClick={(e) => { e.stopPropagation(); handleRemoveImage(i) }}
                  className="absolute top-1 right-1 opacity-0 group-hover/img:opacity-100 transition-opacity bg-white/90 rounded-full w-5 h-5 flex items-center justify-center text-xs text-stone-400 hover:text-red-500 shadow-sm z-10"
                  aria-label="Fjern bilde"
                >✕</button>
              )}
            </motion.div>
          )
        }}
        trailing={Array.from({ length: importingCount }, (_, i) => (
          <div key={`skeleton-${i}`} className="bg-white p-2 pb-7 shadow-md" aria-hidden="true">
            <div className="w-full aspect-square bg-cream-dark animate-pulse flex items-center justify-center text-stone-400">
              <Spinner className="w-5 h-5" />
            </div>
          </div>
        ))}
      />
      {(entry.media_urls?.length ?? 0) > 1 && importingCount === 0 && (
        <p className="font-body text-[11px] text-stone-400 mt-2 text-center md:opacity-0 md:group-hover:opacity-100 transition-opacity">
          Dra for å endre rekkefølge · hold inne på mobil
        </p>
      )}
    </div>
  ) : null

  return (
    <article className="mb-8 group">
      {/* Date + action buttons — always full width */}
      <div className="flex items-baseline justify-between mb-2">
        {editingDate ? (
          <div className="flex items-center gap-2">
            <input
              type="date"
              value={editDateValue}
              onChange={(e) => setEditDateValue(e.target.value)}
              className="font-handwritten text-terracotta text-lg bg-transparent border-b border-terracotta/40 outline-none"
              disabled={savingDate}
              autoFocus
            />
            <button
              type="button"
              onClick={handleDateSave}
              disabled={savingDate}
              className="text-xs font-body bg-terracotta text-white px-2 py-0.5 rounded disabled:opacity-50"
            >
              {savingDate ? '...' : 'OK'}
            </button>
            <button
              type="button"
              onClick={handleDateCancel}
              disabled={savingDate}
              className="text-xs font-body text-stone-400 hover:text-stone-600"
            >
              ✕
            </button>
          </div>
        ) : (
          <time
            dateTime={entry.date}
            className={`font-handwritten text-terracotta text-lg cursor-pointer hover:underline decoration-dotted`}
            onClick={handleDateClick}
          >
            {formattedDate}
          </time>
        )}

        <div className="flex items-center gap-2">
          {uploadProgress !== null && (
            <span className="font-body text-xs text-stone-400">
              {uploadProgress.current}/{uploadProgress.total}
            </span>
          )}
          {!editing && (
            <button
              type="button"
              onClick={handleEditClick}
              className="opacity-0 group-hover:opacity-100 transition-opacity text-xs font-body text-sage hover:text-sage/70"
              title="Rediger tekst"
            >
              Rediger
            </button>
          )}
          <button
            type="button"
            onClick={() => fileRef.current?.click()}
            disabled={uploadProgress !== null}
            className="opacity-0 group-hover:opacity-100 transition-opacity text-xs font-body text-sage hover:text-sage/70 flex items-center gap-1 disabled:opacity-40"
            title="Legg til bilde"
          >
            <span className="text-base leading-none">+</span> Bilde
          </button>
          {picker.state.phase === 'waiting' ? (
            <span className="text-xs font-body text-stone-500 flex items-center gap-1.5 bg-sage/10 rounded-full px-2.5 py-1">
              <Spinner className="w-3 h-3 text-sage" /> Velg bilder i Google Photos-fanen…
              <button type="button" onClick={picker.cancel} className="text-terracotta hover:underline ml-1">Avbryt</button>
            </span>
          ) : picker.state.phase === 'importing' ? (
            <span className="text-xs font-body text-stone-500 flex items-center gap-1.5 bg-sage/10 rounded-full px-2.5 py-1">
              <Spinner className="w-3 h-3 text-sage" /> Henter {picker.state.count} {picker.state.count === 1 ? 'bilde' : 'bilder'}…
            </span>
          ) : (
            <button
              type="button"
              onClick={picker.start}
              disabled={uploadProgress !== null}
              className="opacity-0 group-hover:opacity-100 transition-opacity text-xs font-body text-sage hover:text-sage/70 disabled:opacity-40"
              title="Importer fra Google Photos"
            >
              Google Photos
            </button>
          )}
          <input
            ref={fileRef}
            type="file"
            accept="image/*,video/*"
            multiple
            onChange={handleFileChange}
            className="hidden"
          />
          {confirmDelete ? (
            <span className="flex items-center gap-1">
              <button
                type="button"
                onClick={handleDelete}
                disabled={deleting}
                className="text-xs font-body text-red-500 hover:text-red-700 disabled:opacity-50"
              >
                {deleting ? '...' : 'Bekreft'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                disabled={deleting}
                className="text-xs font-body text-stone-400 hover:text-stone-600"
              >
                Avbryt
              </button>
            </span>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              className="opacity-0 group-hover:opacity-100 transition-opacity text-xs font-body text-stone-400 hover:text-red-500"
              title="Slett innlegg"
            >
              Slett
            </button>
          )}
        </div>
      </div>

      {/* Body: text first on mobile, two-column on desktop when images exist */}
      {hasImages ? (
        // Mobile: flex column (text, then images). Desktop: block with floated images
        // so text flows beside and then below the grid. Images come first in the DOM for the float.
        <div className="flex flex-col gap-4 md:block md:flow-root">
          {imagesBlock}
          {textBlock}
        </div>
      ) : (
        textBlock
      )}

      {/* Upload progress */}
      {uploadProgress !== null && (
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

      {/* Error */}
      {error && (
        <p className="text-xs font-body text-terracotta mb-2 mt-2" role="alert">{error}</p>
      )}

      {/* Divider */}
      <div className="mt-6 border-t border-dusty-rose/20" />
    </article>
  )
}
