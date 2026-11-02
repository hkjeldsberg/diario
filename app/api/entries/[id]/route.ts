import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/supabase'
import { Entry } from '@/lib/types'
import { trashUnreferencedMedia } from '@/lib/storage'

export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const authCheck = await requireAuth()
  if (authCheck) return authCheck

  const { id } = params

  let body: { media_urls?: string[]; text?: string; date?: string }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 })
  }

  const updates: Partial<Entry> = {}
  if (body.media_urls !== undefined) updates.media_urls = body.media_urls
  if (body.text !== undefined) updates.text = body.text
  if (body.date !== undefined) updates.date = body.date

  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 })
  }

  // Remember current media so files dropped by this edit can be trashed afterwards.
  let previousMedia: string[] = []
  if (updates.media_urls !== undefined) {
    const { data: current } = await supabaseAdmin.from('entries').select('media_urls').eq('id', id).single()
    previousMedia = (current?.media_urls as string[] | null) ?? []
  }

  const { data, error } = await supabaseAdmin
    .from('entries')
    .update(updates)
    .eq('id', id)
    .select()
    .single()

  if (error) {
    console.error('Failed to update entry:', error)
    return NextResponse.json({ error: 'Failed to update entry' }, { status: 500 })
  }

  if (updates.media_urls !== undefined) {
    const kept = new Set(updates.media_urls)
    await trashUnreferencedMedia(previousMedia.filter((u) => !kept.has(u)))
  }

  return NextResponse.json(data as Entry)
}

export async function DELETE(_request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const authCheck = await requireAuth()
  if (authCheck) return authCheck

  const { id } = params

  const { data: current } = await supabaseAdmin.from('entries').select('media_urls').eq('id', id).single()

  const { error } = await supabaseAdmin
    .from('entries')
    .delete()
    .eq('id', id)

  if (error) {
    console.error('Failed to delete entry:', error)
    return NextResponse.json({ error: 'Failed to delete entry' }, { status: 500 })
  }

  await trashUnreferencedMedia((current?.media_urls as string[] | null) ?? [])

  return new NextResponse(null, { status: 204 })
}
