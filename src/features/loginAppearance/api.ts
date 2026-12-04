import { ownerClient } from '../owner/api'
import type { LoginAppearance } from './model'

type SavedAppearance = LoginAppearance & { revision: string }

const url = import.meta.env.VITE_SUPABASE_URL?.trim()
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY?.trim()
const table = 'employee_login_appearance'
const bucketName = 'employee-login-banners'
const columns = 'revision,heading,theme,decoration,show_date,banner_size,banner_fit,banner_path'

export function loginBannerUrl(path: string | null) {
  if (!url || !path || !/^banner\/[0-9a-f-]{36}\.jpg$/.test(path)) return undefined
  return new URL('/storage/v1/object/public/' + bucketName + '/' + path, url).href
}

export async function loadLoginAppearance(signal: AbortSignal): Promise<SavedAppearance> {
  if (!url || !key) throw new Error('Konfigurasi pengaturan login belum tersedia.')
  const endpoint = new URL('/rest/v1/' + table, url)
  endpoint.search = new URLSearchParams({ id: 'eq.1', select: columns }).toString()
  const response = await fetch(endpoint, { headers: { apikey: key }, signal, cache: 'no-store' })
  if (!response.ok) throw new Error('Tampilan login belum bisa dimuat. Coba lagi.')
  const [appearance] = await response.json() as SavedAppearance[]
  if (!appearance) throw new Error('Tampilan login belum tersedia.')
  return appearance
}

export async function saveLoginAppearance(previous: SavedAppearance, settings: LoginAppearance, image: Blob | null) {
  if (!ownerClient) throw new Error('Konfigurasi Owner belum tersedia.')
  const bucket = ownerClient.storage.from(bucketName)
  const revision = crypto.randomUUID()
  let bannerPath = settings.banner_path
  if (image) {
    bannerPath = 'banner/' + revision + '.jpg'
    const { error } = await bucket.upload(bannerPath, image, { contentType: 'image/jpeg', cacheControl: '60' })
    if (error) throw new Error('Gambar belum berhasil diunggah. Coba lagi.')
  }
  const updated = { ...settings, heading: settings.heading.trim(), revision, banner_path: bannerPath }
  const result = await ownerClient.from(table).update(updated).eq('id', 1).eq('revision', previous.revision)
    .select(columns).returns<SavedAppearance[]>().maybeSingle()

  let saved = result.data
  if (result.error && !result.error.code) {
    // A timeout can happen after commit. Confirm the revision before reporting success.
    const current = await loadLoginAppearance(AbortSignal.timeout(8_000)).catch(() => null)
    if (current?.revision === revision) saved = current
  }
  if (!saved) {
    if (image && bannerPath && (!result.error || result.error.code)) {
      void bucket.remove([bannerPath]).catch(() => null)
    }
    if (!result.error) throw new Error('Tampilan berubah di perangkat lain. Muat ulang pengaturan, lalu coba lagi.')
    throw new Error('Penyimpanan tampilan belum terkonfirmasi. Coba lagi.')
  }
  if (previous.banner_path && previous.banner_path !== saved.banner_path) {
    void bucket.remove([previous.banner_path]).catch(() => null)
  }
  return saved
}
