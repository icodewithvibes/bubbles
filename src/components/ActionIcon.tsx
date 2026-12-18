import type { ReactNode } from 'react'
import { useStore } from '@/store'
import sprite from '@/styles/holiday-icons.svg?no-inline'
import { Ic } from './ui'

type Action = 'smile' | 'plus' | 'sticker' | 'camera' | 'video' | 'games' | 'mic' | 'up' |
  'heart' | 'compose' | 'search' | 'settings' | 'users' | 'history' | 'info' | 'moon' | 'gif'

export function ActionIcon({ name, children }: { name: Action; children?: ReactNode }) {
  const christmas = useStore((s) => s.appTheme === 'christmas')
  if (!christmas) return children ?? <Ic name={name} />
  return (
    <svg className={name === 'heart' ? 'xm-icon hb-ico' : 'xm-icon'} viewBox="0 0 32 32"
      aria-hidden fill="none" strokeWidth="2.15" strokeLinecap="round" strokeLinejoin="round">
      <use href={sprite + '#' + name} />
    </svg>
  )
}
