import { supabaseAdmin } from '@/lib/supabase'
import { getBirthDate, getTabByKey, formatDateToISO } from '@/lib/tabs'
import { Entry } from '@/lib/types'
import DiaryTabContent from '@/components/ui/DiaryTabContent'

/** Server component shared by the four date-range diary tabs. */
export default async function DiaryTabPage({ tabKey }: { tabKey: string }) {
  const tab = getTabByKey(tabKey)
  if (!tab?.getDateRange) throw new Error(`Unknown diary tab: ${tabKey}`)

  let entries: Entry[] = []
  let minDate = ''
  let maxDate = ''

  try {
    const { from, to } = tab.getDateRange(getBirthDate())
    minDate = formatDateToISO(from)
    maxDate = formatDateToISO(to)

    const { data } = await supabaseAdmin
      .from('entries')
      .select('*')
      .gte('date', minDate)
      .lte('date', maxDate)
      .order('date', { ascending: true })

    entries = (data as Entry[]) ?? []
  } catch {
    // Env vars not set — empty state
  }

  return (
    <DiaryTabContent
      initialEntries={entries}
      minDate={minDate}
      maxDate={maxDate}
      tabKey={tabKey}
      heading={tab.label}
      subtitle={tab.subtitle ?? ''}
    />
  )
}
