import { supabaseAdmin } from '@/lib/supabase'
import { EmailMessage, Letter } from '@/lib/types'
import PostboksContent from '@/components/ui/PostboksContent'

async function getEmails(): Promise<{ emails: EmailMessage[]; error?: string }> {
  try {
    const { fetchEmails } = await import('@/lib/gmail')
    const emails = await fetchEmails()
    return { emails }
  } catch (err) {
    const msg = err instanceof Error ? err.message : String(err)
    console.error('[Postboks] fetchEmails threw:', msg)
    return { emails: [], error: msg }
  }
}

export default async function PostboksPage() {
  let letters: Letter[] = []
  const { emails, error } = await getEmails()

  try {
    const { data } = await supabaseAdmin
      .from('letters')
      .select('*')
      .order('written_at', { ascending: false })
    letters = (data ?? []) as Letter[]
  } catch {
    // env vars not set — empty state
  }

  return (
    <PostboksContent
      emails={emails}
      initialLetters={letters}
      emailError={error}
    />
  )
}
