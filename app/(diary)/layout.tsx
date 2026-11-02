import { redirect } from 'next/navigation'
import { getSession } from '@/lib/auth'
import TabNav from '@/components/ui/TabNav'
import BotanicalBackground from '@/components/layout/BotanicalBackground'

export default async function DiaryLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await getSession()

  if (!session.isLoggedIn) {
    redirect('/login')
  }

  return (
    <div className="min-h-screen bg-cream relative">
      <BotanicalBackground />
      <div className="relative z-10">
        <TabNav />
        <main className="max-w-6xl mx-auto px-4 sm:px-6 py-6 sm:py-8">
          {children}
        </main>
      </div>
    </div>
  )
}
