import { useState } from 'react'
import type { Ref } from 'react'
import { TeaHero } from '../../components/ui/TeaHero'
import { displayDate, todayWib } from '../attendance/dates'
import { loginBannerUrl } from './api'
import { defaultLoginAppearance } from './model'
import type { LoginAppearance } from './model'
import './loginAppearance.css'

export function LoginHero({ appearance, previewUrl, headingRef }: {
  appearance: LoginAppearance
  previewUrl?: string
  headingRef?: Ref<HTMLHeadingElement>
}) {
  const [failedUrl, setFailedUrl] = useState<string>()
  const url = previewUrl ?? loginBannerUrl(appearance.banner_path)
  const showBanner = !!url && url !== failedUrl
  const heading = appearance.heading.trim() || defaultLoginAppearance.heading
  const media = showBanner && <img
    src={url}
    className={`login-banner login-banner-${appearance.banner_size} login-banner-${appearance.banner_fit}`}
    alt=""
    onError={() => setFailedUrl(url)}
  />

  return <TeaHero
    className={`login-hero login-theme-${appearance.theme} login-decor-${appearance.decoration}${showBanner ? ' login-hero-photo' : ''}`}
    artwork={!showBanner && appearance.decoration === 'tea'}
    media={media}
  >
    <p className="tea-eyebrow"><span aria-hidden="true" />Teh Idaman · Tim Kedai</p>
    {headingRef ? <h1 ref={headingRef} tabIndex={-1}>{heading}</h1> : <h3>{heading}</h3>}
    {appearance.show_date && <p className="tea-date">{displayDate(todayWib())} · WIB</p>}
  </TeaHero>
}
