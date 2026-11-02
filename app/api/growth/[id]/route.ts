import { NextRequest, NextResponse } from 'next/server'
import { requireAuth } from '@/lib/auth'
import { supabaseAdmin } from '@/lib/supabase'

type Params = { params: Promise<{ id: string }> }

function parseMeasurement(v: unknown): number | null | undefined {
  if (v === undefined) return undefined
  if (v === null || v === '') return null
  const n = typeof v === 'number' ? v : Number(v)
  return Number.isFinite(n) && n > 0 ? n : NaN
}

export async function PATCH(request: NextRequest, props: Params) {
  const { id } = await props.params
  const authCheck = await requireAuth()
  if (authCheck) return authCheck

  let body: { recorded_at?: string; weight_kg?: unknown; height_cm?: unknown }
  try {
    body = await request.json()
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 })
  }

  const updates: Record<string, unknown> = {}
  if (body.recorded_at !== undefined) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(body.recorded_at)) {
      return NextResponse.json({ error: 'recorded_at must be YYYY-MM-DD' }, { status: 400 })
    }
    updates.recorded_at = body.recorded_at
  }
  for (const key of ['weight_kg', 'height_cm'] as const) {
    const v = parseMeasurement(body[key])
    if (Number.isNaN(v)) return NextResponse.json({ error: `${key} must be a positive number` }, { status: 400 })
    if (v !== undefined) updates[key] = v
  }
  if (Object.keys(updates).length === 0) {
    return NextResponse.json({ error: 'No valid fields to update' }, { status: 400 })
  }

  const { data, error } = await supabaseAdmin
    .from('growth_records')
    .update(updates)
    .eq('id', id)
    .select()
    .single()

  if (error) {
    // 23514 = check constraint (e.g. both measurements cleared)
    const status = error.code === '23514' ? 400 : error.code === 'PGRST116' ? 404 : 500
    console.error('Failed to update growth record:', error)
    return NextResponse.json({ error: 'Failed to update growth record' }, { status })
  }

  return NextResponse.json(data)
}

export async function DELETE(_request: NextRequest, props: Params) {
  const { id } = await props.params
  const authCheck = await requireAuth()
  if (authCheck) return authCheck

  const { error } = await supabaseAdmin.from('growth_records').delete().eq('id', id)
  if (error) {
    console.error('Failed to delete growth record:', error)
    return NextResponse.json({ error: 'Failed to delete growth record' }, { status: 500 })
  }
  return new NextResponse(null, { status: 204 })
}
