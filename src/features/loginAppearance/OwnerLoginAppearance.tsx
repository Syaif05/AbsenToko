import { useEffect, useRef, useState } from 'react'
import { Loading, Notice, errorMessage } from '../../components/ui/shared'
import { loadLoginAppearance, saveLoginAppearance } from './api'
import { LoginHero } from './LoginHero'
import { defaultLoginAppearance, loginDecorations, loginThemes } from './model'
import type { LoginAppearance } from './model'
import { prepareLoginImage } from './prepareImage'

type SavedAppearance = Awaited<ReturnType<typeof loadLoginAppearance>>

export function OwnerLoginAppearance() {
  const [draft, setDraft] = useState<LoginAppearance>(defaultLoginAppearance)
  const [saved, setSaved] = useState<SavedAppearance>()
  const [photo, setPhoto] = useState<{ blob: Blob; url: string }>()
  const [retry, setRetry] = useState(0)
  const [busy, setBusy] = useState<'image' | 'saving'>()
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const lifetime = useRef<AbortController>(null)

  useEffect(() => {
    const controller = new AbortController()
    lifetime.current = controller
    void loadLoginAppearance(AbortSignal.any([controller.signal, AbortSignal.timeout(12_000)])).then(value => {
      if (controller.signal.aborted) return
      setSaved(value)
      setDraft(value)
    }).catch(cause => {
      if (!controller.signal.aborted) setError(errorMessage(cause, 'Tampilan login belum bisa dimuat.'))
    })
    return () => controller.abort()
  }, [retry])

  const previewUrl = photo?.url
  useEffect(() => () => {
    if (previewUrl) URL.revokeObjectURL(previewUrl)
  }, [previewUrl])

  function edit(changes: Partial<LoginAppearance>) {
    setDraft(current => ({ ...current, ...changes }))
    setMessage('')
  }

  async function pickPhoto(file: File) {
    const current = lifetime.current?.signal
    setBusy('image')
    setError('')
    setMessage('')
    try {
      const blob = await prepareLoginImage(file)
      if (!current?.aborted) setPhoto({ blob, url: URL.createObjectURL(blob) })
    } catch (cause) {
      setError(errorMessage(cause, 'Gambar belum bisa disiapkan.'))
    } finally {
      setBusy(undefined)
    }
  }

  async function save() {
    if (!saved || busy || !draft.heading.trim()) return
    setBusy('saving')
    setError('')
    setMessage('')
    try {
      const value = await saveLoginAppearance(saved, draft, photo?.blob ?? null)
      setSaved(value)
      setDraft(value)
      setPhoto(undefined)
      setMessage('Tampilan login karyawan sudah diperbarui.')
    } catch (cause) {
      setError(errorMessage(cause, 'Tampilan login gagal disimpan.'))
    } finally {
      setBusy(undefined)
    }
  }

  const hasPhoto = Boolean(photo || draft.banner_path)
  const changed = !!saved && (Boolean(photo) || (Object.keys(defaultLoginAppearance) as (keyof LoginAppearance)[])
    .some(field => draft[field] !== saved[field]))

  return <section className="panel stack login-settings" aria-labelledby="employee-appearance-heading">
    <div>
      <h2 id="employee-appearance-heading">Tampilan login karyawan</h2>
      <p className="muted">Atur halaman yang terlihat sebelum karyawan masuk.</p>
    </div>
    {error && <Notice tone="error">{error}</Notice>}
    {!saved ? error
      ? <button className="button button-secondary" type="button" onClick={() => {
        setError('')
        setRetry(value => value + 1)
      }}>Muat ulang</button>
      : <Loading label="Memuat tampilan login…" />
    : <form className="stack" onSubmit={event => { event.preventDefault(); void save() }}>
      <div className="login-settings-layout">
        <fieldset className="stack" disabled={!!busy}>
          <label className="field">Judul sambutan
            <input required maxLength={80} value={draft.heading} onChange={event => edit({ heading: event.target.value })} />
          </label>
          <div className="login-settings-pair">
            <label className="field">Tema warna
              <select value={draft.theme} onChange={event => edit({ theme: event.target.value as LoginAppearance['theme'] })}>
                {Object.entries(loginThemes).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label className="field">Dekorasi
              <select value={draft.decoration} onChange={event => edit({ decoration: event.target.value as LoginAppearance['decoration'] })}>
                {Object.entries(loginDecorations).map(([value, label]) =>
                  <option key={value} value={value}>{value === 'tea' && hasPhoto ? 'Ilustrasi teh sebagai cadangan' : label}</option>)}
              </select>
            </label>
          </div>
          <label className="remember-account">
            <input type="checkbox" checked={draft.show_date} onChange={event => edit({ show_date: event.target.checked })} />
            Tampilkan tanggal WIB
          </label>
          <div className="stack login-image-controls">
            <label className="field">Gambar banner
              <input type="file" accept="image/jpeg,image/png,image/webp" aria-describedby="employee-banner-help" onChange={event => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (file) void pickPhoto(file)
              }} />
            </label>
            <p className="muted" id="employee-banner-help">JPG, PNG, atau WebP hingga 12 MB. Pilih gambar yang boleh dilihat publik.</p>
            {hasPhoto && <>
              <div className="login-settings-pair">
                <label className="field">Ukuran gambar
                  <select value={draft.banner_size} onChange={event => edit({ banner_size: event.target.value as LoginAppearance['banner_size'] })}>
                    <option value="small">Kecil</option>
                    <option value="medium">Sedang</option>
                    <option value="large">Besar</option>
                  </select>
                </label>
                <label className="field">Cara menampilkan
                  <select value={draft.banner_fit} onChange={event => edit({ banner_fit: event.target.value as LoginAppearance['banner_fit'] })}>
                    <option value="contain">Tampilkan utuh</option>
                    <option value="cover">Penuhi bidang</option>
                  </select>
                </label>
              </div>
              <button type="button" className="button button-quiet login-image-remove" onClick={() => {
                setPhoto(undefined)
                edit({ banner_path: null })
              }}>Hapus gambar</button>
            </>}
          </div>
        </fieldset>
        <div className="stack login-settings-preview">
          <p className="panel-kicker">Pratinjau login</p>
          <LoginHero appearance={draft} previewUrl={previewUrl} />
        </div>
      </div>
      {busy === 'image' && <p role="status" className="muted">Menyiapkan gambar…</p>}
      {message && <Notice tone="success">{message}</Notice>}
      <div className="login-settings-actions">
        <button className="button button-primary" disabled={!!busy || !changed || !draft.heading.trim()}>
          {busy === 'saving' ? 'Menyimpan…' : 'Simpan tampilan'}
        </button>
        <button type="button" className="button button-secondary" disabled={!!busy} onClick={() => {
          setPhoto(undefined)
          setDraft(defaultLoginAppearance)
          setError('')
          setMessage('')
        }}>Kembalikan ke bawaan</button>
      </div>
    </form>}
  </section>
}
