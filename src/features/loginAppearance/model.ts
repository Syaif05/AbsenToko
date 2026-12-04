export const loginThemes = {
  forest: 'Hijau Teh',
  ocean: 'Biru Laut',
  amber: 'Amber Hangat',
  plum: 'Ungu Plum',
}

export const loginDecorations = {
  tea: 'Ilustrasi teh',
  dots: 'Pola titik',
  plain: 'Tanpa dekorasi',
}

export type LoginAppearance = {
  heading: string
  theme: keyof typeof loginThemes
  decoration: keyof typeof loginDecorations
  show_date: boolean
  banner_size: 'small' | 'medium' | 'large'
  banner_fit: 'contain' | 'cover'
  banner_path: string | null
}

export const defaultLoginAppearance: LoginAppearance = {
  heading: 'Mulai hari dengan semangat.',
  theme: 'forest',
  decoration: 'tea',
  show_date: true,
  banner_size: 'medium',
  banner_fit: 'contain',
  banner_path: null,
}
