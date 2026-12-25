import { useEffect } from 'react'

import { ChatView } from '@/components/Chat'
import { maybeShowPatchNotes } from '@/components/WhatsNew'
import { maybeBlowUpChristmas, maybeForceChristmas } from '@/components/Forced'
import { FriendsView } from '@/components/Friends'
import { Rail, Sidebar } from '@/components/Shell'
import { ScreenEffects } from '@/components/Effects'
import { OfflineBanner, useQuickSwitcher } from '@/components/Extras'
import { BeatsHost } from '@/components/Beats'
import { useBeatsWatcher } from '@/lib/beats'
import { useStore } from '@/store'

function Main() {
  const route = useStore((s) => s.route)
  return <main className="main" data-agent="main">{route.view === 'chat' ? <ChatView key={route.id} id={route.id} /> : <FriendsView />}</main>
}

export default function AppShell() {
  const route = useStore((s) => s.route)
  useQuickSwitcher()
  useBeatsWatcher()
  useEffect(() => {
    const t = setTimeout(() => maybeBlowUpChristmas() || maybeForceChristmas() || maybeShowPatchNotes(), 600)
    // Phones keep the app loaded overnight, so coming back to it counts as opening it.
    const back = () => void (document.hidden || maybeBlowUpChristmas())
    document.addEventListener('visibilitychange', back)
    window.addEventListener('focus', back)
    return () => {
      clearTimeout(t)
      document.removeEventListener('visibilitychange', back)
      window.removeEventListener('focus', back)
    }
  }, [])
  return (
    <div id="app" className={route.view !== 'home' ? 'show-main' : ''}>
      <Rail />
      <Sidebar />
      <Main />
      <OfflineBanner />
      <BeatsHost />
      <ScreenEffects />
    </div>
  )
}
