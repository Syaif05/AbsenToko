import '../features/stock/stock.css'
import { AttendanceRequests } from '../features/attendance/AttendanceRequests'
import { EmployeeSchedule } from '../features/attendance/EmployeeSchedule'
import { lazy, Suspense, useCallback, useEffect, useRef, useState } from 'react'
import type { FormEvent } from 'react'
import { Link } from 'react-router'
import { AttendanceStatus } from '../components/AttendanceStatus'
import { EmployeeSelector } from '../components/EmployeeSelector'
import { Header, Loading, Notice, errorMessage } from '../components/ui/shared'
import { TeaHero } from '../components/ui/TeaHero'
import { useOnline } from '../features/attendance/browser'
import { displayDate, displayTime, todayWib } from '../features/attendance/dates'
import { actionLabels } from '../features/attendance/types'
import type { Action, AttendanceStatus as Status, Employee, Store } from '../features/attendance/types'
import { attendanceEmployees, attendanceStores, selectEmployee, demoMode, endAccount, forgetAccount, readSavedAccount, refreshStatus,
  saveAccount, savedAccountKey, SessionEnded } from '../features/attendance/api'
import type { Account } from '../features/attendance/api'
import { IssueLauncher } from '../features/issues/IssueLauncher'
import { LoginHero } from '../features/loginAppearance/LoginHero'
import { loadLoginAppearance } from '../features/loginAppearance/api'
import { defaultLoginAppearance } from '../features/loginAppearance/model'

const EvidenceForm = lazy(() => import('../features/attendance/EvidenceForm').then(module => ({ default: module.EvidenceForm })))

const EmployeeStock = lazy(() => import('../features/stock/EmployeeStock'))

type Confirmation = { action: Action; at: string; employee: Employee }

export default function AttendancePage() {
  const [stockOpen, setStockOpen] = useState(false)
  const [stores, setStores] = useState<Store[]>()
  const [storeId, setStoreId] = useState('')
  const [staff, setStaff] = useState<Employee[]>()
  const [staffError, setStaffError] = useState('')
  const [directoryError, setDirectoryError] = useState('')
  const [directoryRetry, setDirectoryRetry] = useState(0)
  const [employeeId, setEmployeeId] = useState('')
  const [verifying, setVerifying] = useState(false)
  const [error, setError] = useState('')
  const [account, setAccount] = useState(readSavedAccount)
  const [loginAppearance, setLoginAppearance] = useState(defaultLoginAppearance)
  const [status, setStatus] = useState<Status | null>(null)
  const [remember, setRemember] = useState(false)
  const [accountNotice, setAccountNotice] = useState('')
  const [accountError, setAccountError] = useState('')
  const [busy, setBusy] = useState(false)
  const [statusReload, setStatusReload] = useState(0)
  const session = account && status ? { ...account, status } : null
  const [action, setAction] = useState<Action | null>(null)
  const [confirmation, setConfirmation] = useState<Confirmation | null>(null)
  const online = useOnline()
  const pageHeading = useRef<HTMLHeadingElement>(null)
  const formHeading = useRef<HTMLHeadingElement>(null)
  const stage = action ? 'capture' : confirmation ? 'confirmation' : account ? 'status' : 'selection'
  const focusCaptureHeading = useCallback((element: HTMLHeadingElement | null) => { element?.focus() }, [])
  const previousStage = useRef(stage)

  useEffect(() => {
    if (account || !online) return
    const controller = new AbortController()
    void loadLoginAppearance(AbortSignal.any([controller.signal, AbortSignal.timeout(8_000)])).then(appearance => {
      if (!controller.signal.aborted) setLoginAppearance(appearance)
    }).catch(() => {})
    return () => controller.abort()
  }, [account, online])

  useEffect(() => {
    if (account || !online) return
    let current = true
    void attendanceStores().then(data => {
      if (current) setStores(data)
    }, error => {
      if (current) setDirectoryError(errorMessage(error, 'Daftar toko belum bisa dimuat.'))
    })
    return () => { current = false }
  }, [account, online, directoryRetry])

  useEffect(() => {
    if (account || !storeId || !online) return
    let current = true
    void attendanceEmployees(storeId).then(data => {
      if (current) { setStaff(data); setStaffError('') }
    }, error => {
      if (current) setStaffError(errorMessage(error, 'Daftar karyawan belum bisa dimuat.'))
    })
    return () => { current = false }
  }, [account, storeId, online, directoryRetry])

  useEffect(() => {
    if (stage === previousStage.current) return
    previousStage.current = stage
    const heading = stage === 'selection' ? pageHeading : formHeading
    heading.current?.focus()
  }, [stage])

  async function verify(event: FormEvent<HTMLFormElement>) {
    event.preventDefault()
    if (!online || verifying || !storeId || !employeeId || !staff?.some(person => person.id === employeeId)) return
    setVerifying(true)
    setError('')
    try {
      const { status, ...next } = await selectEmployee(storeId, employeeId)
      setAccountNotice(!demoMode && remember && !saveAccount(next)
        ? 'Browser tidak dapat menyimpan sesi. Anda tetap masuk selama halaman ini terbuka.' : '')
      setAccountError('')
      setStatus(status)
      setAccount(next)
    } catch (error) {
      setError(errorMessage(error, 'Sesi absensi belum bisa dibuka. Coba lagi.'))
    } finally {
      setVerifying(false)
    }
  }

  const clearAccount = useCallback((previous: Account, message = '') => {
    forgetAccount(previous)
    setAccount(null)
    setStatus(null)
    setAction(null)
    setConfirmation(null)
    setStockOpen(false)
    setBusy(false)
    setError(message)
  }, [])

  const scheduleSessionEnded = useCallback((message: string) => {
    if (account) clearAccount(account, message)
  }, [account, clearAccount])

  function confirm(at: string) {
    if (!account || !action) return
    setConfirmation({ action, at, employee: account.employee })
    setAction(null)
    setStatus(null)
  }

  async function logout() {
    if (!account || busy) return
    setBusy(true)
    setAccountError('')
    try {
      await endAccount(account)
      clearAccount(account)
    } catch (error) {
      if (error instanceof SessionEnded) clearAccount(account)
      else setAccountError(errorMessage(error, 'Belum bisa keluar. Coba lagi.'))
    } finally {
      setBusy(false)
    }
  }

  async function startAttendance() {
    if (!account || busy || !online) return
    setBusy(true)
    setAccountError('')
    try {
      const latest = await refreshStatus(account)
      setStatus(latest)
      if (latest.kind === 'NOT_CHECKED_IN') setAction('IN')
      if (latest.kind === 'CHECKED_IN') setAction('OUT')
    } catch (error) {
      if (error instanceof SessionEnded) clearAccount(account, error.message)
      else setAccountError(errorMessage(error, 'Status absensi belum bisa dimuat.'))
    } finally {
      setBusy(false)
    }
  }

  useEffect(() => {
    if (!account || action || confirmation || busy || !online) return
    let current = true
    let refreshing = false
    async function refresh() {
      if (!account || refreshing || document.visibilityState === 'hidden') return
      refreshing = true
      setAccountError('')
      try {
        const latest = await refreshStatus(account)
        if (current) setStatus(latest)
      } catch (error) {
        if (!current) return
        if (error instanceof SessionEnded) clearAccount(account, error.message)
        else setAccountError(errorMessage(error, 'Status absensi belum bisa dimuat.'))
      } finally {
        refreshing = false
      }
    }
    void refresh()
    document.addEventListener('visibilitychange', refresh)
    return () => {
      current = false
      document.removeEventListener('visibilitychange', refresh)
    }
  }, [account, action, confirmation, busy, online, statusReload, clearAccount])

  useEffect(() => {
    if (!account?.expiresAt || action || confirmation || busy) return
    const timer = window.setTimeout(() => clearAccount(account, 'Sesi habis. Pilih toko dan nama kembali.'),
      Math.max(0, account.expiresAt - Date.now()))
    return () => window.clearTimeout(timer)
  }, [account, action, confirmation, busy, clearAccount])

  useEffect(() => {
    if (!account?.token) return
    function syncLogout(event: StorageEvent) {
      if (!account || event.key !== savedAccountKey || event.newValue !== null) return
      try {
        if (JSON.parse(event.oldValue ?? 'null')?.token === account.token) clearAccount(account)
      } catch { /* Ignore unrelated or malformed storage values. */ }
    }
    window.addEventListener('storage', syncLogout)
    return () => window.removeEventListener('storage', syncLogout)
  }, [account, clearAccount])

  const expiry = account?.expiresAt ? new Date(account.expiresAt) : null
  const nextAction = session?.status.kind === 'NOT_CHECKED_IN' ? 'IN'
    : session?.status.kind === 'CHECKED_IN' ? 'OUT' : null

  return (
    <>
      <Header>
        <div className="issue-header-actions">
          {account?.token && <IssueLauncher key={account.employee.id} source={{ role: 'employee', token: account.token, page: '/' }} />}
          <Link className="button header-link" to="/owner/login">Masuk Owner</Link>
        </div>
      </Header>
      <main className={'tea-shell' + (stage === 'capture' ? ' tea-shell-capture' : account ? ' tea-shell-account' :
        ' tea-shell-login login-theme-' + loginAppearance.theme)}>
        {account ? <TeaHero>
          <p className="tea-eyebrow"><span aria-hidden="true" />Teh Idaman · Tim Kedai</p>
          <h1 ref={pageHeading} tabIndex={-1}>Selamat bekerja!</h1>
          <p className="tea-date">{displayDate(todayWib())} · WIB</p>
        </TeaHero> : <LoginHero appearance={loginAppearance} headingRef={pageHeading} />}
        <div className="tea-workspace">
          {!online && <Notice tone="warning">Koneksi internet diperlukan untuk mengirim absensi.</Notice>}
          {action && session ? (
            <Suspense fallback={<section className="panel"><Loading label="Menyiapkan bukti absensi…" /></section>}>
              <EvidenceForm session={session} action={action} headingRef={focusCaptureHeading}
                onBack={() => { setStatus(null); setAction(null) }} onSuccess={confirm} />
            </Suspense>
          ) : confirmation ? (
            <section className="panel stack success-panel">
              <div className="success-mark" aria-hidden="true">✓</div>
              <h2 ref={formHeading} tabIndex={-1}>{demoMode ? 'Absensi demo berhasil' : 'Absensi berhasil'}</h2>
              <p>{confirmation.employee.name} · {actionLabels[confirmation.action]}</p>
              <p className="confirmation-time">{displayTime(confirmation.at)} <small>WIB</small></p>
              <button className="button button-primary w-full" type="button" onClick={() => setConfirmation(null)}>Kembali ke Menu Absen</button>
            </section>
          ) : account ? (
            <div className="employee-home stack">
            <section className="panel stack account-panel">
              <div className="account-heading">
                <span className="avatar" aria-hidden="true">{Array.from(account.employee.name)[0]?.toLocaleUpperCase('id')}</span>
                <div><p className="panel-kicker">Menu absensi</p><h2 ref={formHeading} tabIndex={-1}>{account.employee.name}</h2></div>
                <button className="button button-quiet stock-refresh" type="button" title="Perbarui Status" aria-label="Perbarui Status"
                  disabled={!online || busy} onClick={() => setStatusReload(value => value + 1)}>↻</button>
              </div>
              <p className="muted">{expiry ? 'Sesi berlaku sampai ' + (todayWib(expiry) === todayWib() ? '' : displayDate(todayWib(expiry)) + ', ') + displayTime(expiry.toISOString()) + ' WIB' : ''}</p>
              {accountNotice && <Notice>{accountNotice}</Notice>}
              {accountError && <Notice tone="error">{accountError}</Notice>}
              <div className="employee-section-heading"><h3>Absensi hari ini</h3><span className="employee-date">WIB</span></div>
              {status ? <AttendanceStatus status={status} /> : online && !accountError && <Loading label="Memuat status absensi…" />}
              {nextAction && (
                <button className="button button-primary w-full" type="button" disabled={!online || busy} onClick={startAttendance}>
                  {busy ? 'Memeriksa status…' : actionLabels[nextAction]}
                </button>
              )}
              <button className="button button-secondary w-full" type="button" disabled={!online || busy}
                onClick={() => setStockOpen(true)}>Stock Opname (SO)</button>
              <button className="button button-quiet w-full" type="button" disabled={!online || busy} onClick={logout}>Keluar Akun</button>
            </section>
            {stockOpen && <Suspense fallback={<Loading label="Membuka Stock Opname…" />}>
              <EmployeeStock account={account} onClose={() => setStockOpen(false)} onSessionEnded={scheduleSessionEnded} />
            </Suspense>}
            <AttendanceRequests account={account} onSessionEnded={scheduleSessionEnded} />
            <EmployeeSchedule account={account} online={online} onSessionEnded={scheduleSessionEnded} />
            </div>
          ) : (
            <section className="panel stack employee-entry" aria-labelledby="employee-login-title">
              <div className="panel-intro">
                <p className="panel-kicker">Portal karyawan</p>
                <h2 id="employee-login-title">Masuk Karyawan</h2>
                <p className="muted">Pilih tempat kerja dan nama Anda. Setelah masuk, absensi dan jadwal tersedia di satu tempat.</p>
              </div>
              {error && <Notice tone="error">{error}</Notice>}
              {directoryError ? <>
                <Notice tone="error">{directoryError}</Notice>
                <button type="button" className="button button-secondary" disabled={!online} onClick={() => {
                  setDirectoryError('')
                  setDirectoryRetry(value => value + 1)
                }}>Coba Lagi</button>
              </> : !stores ? <Loading label="Memuat toko…" /> : stores.length === 0
                ? <Notice>Belum ada toko yang tersedia. Hubungi Owner.</Notice>
                : <form className="stack" onSubmit={verify}>
                  <label className="field"><span>01 · Pilih toko</span>
                    <select required value={storeId} disabled={verifying || !online} onChange={event => {
                      setStoreId(event.target.value)
                      setEmployeeId('')
                      setStaff(undefined)
                      setStaffError('')
                      setError('')
                    }}>
                      <option value="">Pilih toko Anda</option>
                      {stores.map(store => <option key={store.id} value={store.id}>{store.name}</option>)}
                    </select>
                  </label>
                  {storeId && (staffError ? <>
                    <Notice tone="error">{staffError}</Notice>
                    <button type="button" className="button button-secondary" disabled={!online} onClick={() => {
                      setStaffError('')
                      setDirectoryRetry(value => value + 1)
                    }}>Coba Muat Karyawan Lagi</button>
                  </> : staff ? staff.length
                    ? <EmployeeSelector employees={staff} value={employeeId} onChange={setEmployeeId} disabled={verifying || !online} />
                    : <Notice>Belum ada karyawan aktif di toko ini.</Notice>
                    : <Loading label="Memuat karyawan…" />)}
                  {!storeId && <label className="field"><span>02 · Pilih nama</span><select disabled><option>Pilih toko terlebih dahulu</option></select></label>}
                  {!demoMode && <label className="remember-account">
                    <input type="checkbox" checked={remember} onChange={event => setRemember(event.target.checked)} disabled={verifying} />
                    <span>Ingat saya di perangkat ini</span>
                  </label>}
                  <button className="button button-primary w-full" disabled={!online || verifying || !!staffError || !staff?.some(person => person.id === employeeId)}>
                    {verifying ? 'Membuka absensi…' : 'Masuk ke Menu Absen'}
                  </button>
                </form>}
              <p className="muted employee-footnote">Gunakan nama Anda sendiri. Foto dan lokasi diminta saat melakukan absensi.</p>
            </section>
          )}
          {demoMode && <footer className="demo-footer">
            <span className="demo-indicator" aria-hidden="true" />
            Mode demo · Data sementara
          </footer>}
        </div>
      </main>
    </>
  )
}
