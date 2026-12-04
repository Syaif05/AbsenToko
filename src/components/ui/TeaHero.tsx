import type { ReactNode } from 'react'
import icedTea from '../../assets/iced-tea.svg?no-inline'

export function TeaHero({ children, variant = 'entry', className = '', artwork = true, media }: {
  children: ReactNode
  variant?: 'entry' | 'owner' | 'dashboard'
  className?: string
  artwork?: boolean
  media?: ReactNode
}) {
  return (
    <div className={'tea-hero tea-hero-' + variant + ' ' + className}>
      <div className="tea-hero-copy">{children}</div>
      {media}
      {artwork && <img className="tea-hero-art" src={icedTea} width={380} height={320} alt="" />}
    </div>
  )
}
