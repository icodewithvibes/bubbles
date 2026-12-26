import { lazy, Suspense, useEffect } from 'react'

import { AuthScreen, BootScreen, OnboardScreen } from '@/components/Auth'
import { ModalHost, PopoverHost, Toasts } from '@/components/ui'
import { useStore } from '@/store'
import { ThemeBackground } from '@/themes'

const loadShell = () => import('./AppShell')
const AppShell = lazy(() => loadShell().catch(() => ({ default: () => <BootScreen failed /> })))

export default function App() {
  const screen = useStore((s) => s.screen)
  const uid = useStore((s) => s.uid)
  // Overlap the signed-in bundle download with the profile lookup.
  useEffect(() => {
    if (uid) void loadShell().catch(() => {}) // The lazy component handles download failures.
  }, [uid])
  return (
    <>
      {screen === 'boot' && <BootScreen />}
      {screen === 'auth' && <AuthScreen />}
      {screen === 'onboard' && <OnboardScreen />}
      {screen === 'app' && <ThemeBackground />}
      {screen === 'app' && (
        <Suspense fallback={<BootScreen />}>
          <AppShell />
        </Suspense>
      )}
      <div id="callRoot" />
      <PopoverHost />
      <ModalHost />
      <Toasts />
    </>
  )
}
