import { useCallback, useEffect, useState } from 'react'
import {
  BrowserRouter,
  Link,
  NavLink,
  Navigate,
  Route,
  Routes,
  useNavigate,
  useParams,
  useLocation,
  useSearchParams,
} from 'react-router-dom'
import {
  ArrowRight,
  ArrowUpRight,
  Bell,
  BookOpen,
  BriefcaseBusiness,
  CalendarDays,
  Check,
  CheckCircle2,
  CircleAlert,
  ChevronRight,
  Clock3,
  ClipboardList,
  HeartPulse,
  House,
  LayoutDashboard,
  LogOut,
  MapPin,
  Menu,
  Plus,
  QrCode,
  ReceiptText,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  UserRound,
  WalletCards,
  X,
} from 'lucide-react'
import { AuthProvider } from './context/AuthContext.jsx'
import { useAuth } from './context/useAuth.js'
import { api } from './services/api.js'
import './App.css'

const categories = [
  { name: 'Home Services', icon: House, description: 'Care for every corner of home' },
  { name: 'Health', icon: HeartPulse, description: 'Appointments and wellbeing' },
  { name: 'Tutoring', icon: BookOpen, description: 'Learning support that fits' },
  { name: 'Bills', icon: ReceiptText, description: 'Everyday bill assistance' },
]
const money = (amount = 0) => `Rs ${Number(amount).toLocaleString('en-PK')}`
const displayDate = (date) => new Date(date).toLocaleString('en-PK', { dateStyle: 'medium', timeStyle: 'short' })
const roleHome = (role) => ({ Admin: '/admin', Provider: '/provider', Customer: '/dashboard' }[role] || '/')

function CategoryIcon({ category, size = 22 }) {
  const Icon = categories.find((item) => item.name === category)?.icon || Sparkles
  return <Icon size={size} strokeWidth={1.8} aria-hidden="true" />
}

function ErrorMessage({ children }) {
  return children ? <div className="notice error" role="alert">{children}</div> : null
}

function ProtectedRoute({ roles, children }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <div className="page-loading"><span className="spinner" /> Loading your Sahulat account…</div>
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />
  if (roles && !roles.includes(user.role)) return <Navigate to={roleHome(user.role)} replace />
  return children
}

function Header() {
  const { user, signOut, socket } = useAuth()
  const unread = useUnreadNotificationCount(user, socket)
  return (
    <header className="site-header">
      <div className="header-inner">
        <Link className="brand" to="/" aria-label="Sahulat home">
          <span className="brand-mark"><i /><i /></span>
          <span>Sahulat<small>EVERYDAY, EASIER</small></span>
        </Link>
        <nav className="main-nav" aria-label="Main navigation">
          <NavLink to="/services">Services</NavLink>
          <NavLink to="/track">Track booking</NavLink>
          {user?.role === 'Customer' && <NavLink to="/wallet">Wallet</NavLink>}
          {user && <NavLink to={roleHome(user.role)}>Dashboard</NavLink>}
        </nav>
        <div className="header-actions">
          {user ? (
            <>
              <Link className="notification-link" to="/notifications" aria-label={`${unread} unread notifications`}>
                <Bell size={19} strokeWidth={1.8} />{unread > 0 && <b>{unread > 9 ? '9+' : unread}</b>}
              </Link>
              <Link className="user-chip" to="/profile"><span className="avatar">{user.name?.slice(0, 1).toUpperCase()}</span><span>{user.name?.split(' ')[0]}</span></Link>
              <button className="button button-outline button-small" onClick={signOut}>Sign out</button>
            </>
          ) : (
            <>
              <Link className="signin-link" to="/login">Sign in</Link>
              <Link className="button button-primary button-small" to="/register">Get started <ArrowRight size={15} /></Link>
            </>
          )}
        </div>
      </div>
    </header>
  )
}

function useUnreadNotificationCount(user, socket) {
  const [unread, setUnread] = useState(0)
  useEffect(() => {
    if (!user) {
      return undefined
    }
    let active = true
    api.get('/notifications')
      .then(({ data }) => { if (active) setUnread(data.unreadCount) })
      .catch((error) => console.error('Could not load notification count:', error.message))
    const refresh = () => api.get('/notifications')
      .then(({ data }) => { if (active) setUnread(data.unreadCount) })
      .catch((error) => console.error('Could not refresh notification count:', error.message))
    const updateUnreadCount = (payload) => {
      if (Number.isInteger(payload?.unreadCount) && payload.unreadCount >= 0) {
        setUnread(payload.unreadCount)
      }
    }
    socket?.on('notification:new', refresh)
    socket?.on('notification:unread-count', updateUnreadCount)
    window.addEventListener('sahulat:notifications-updated', refresh)
    return () => {
      active = false
      socket?.off('notification:new', refresh)
      socket?.off('notification:unread-count', updateUnreadCount)
      window.removeEventListener('sahulat:notifications-updated', refresh)
    }
  }, [user, socket])
  return unread
}

const navigationByRole = {
  Customer: [
    { label: 'Overview', to: '/dashboard', icon: LayoutDashboard },
    { label: 'Find a service', to: '/services', icon: House },
    { label: 'Track a booking', to: '/track', icon: ClipboardList },
    { label: 'Sahulat Wallet', to: '/wallet', icon: WalletCards },
  ],
  Provider: [
    { label: 'Overview', to: '/provider', icon: LayoutDashboard },
    { label: 'Browse services', to: '/services', icon: House },
    { label: 'Track a booking', to: '/track', icon: ClipboardList },
  ],
  Admin: [
    { label: 'Overview', to: '/admin', icon: LayoutDashboard },
    { label: 'Marketplace', to: '/services', icon: House },
    { label: 'Booking tracker', to: '/track', icon: ClipboardList },
  ],
}

function WorkspaceShell({ children }) {
  const { user, signOut, socket } = useAuth()
  const location = useLocation()
  const [menuOpen, setMenuOpen] = useState(false)
  const unread = useUnreadNotificationCount(user, socket)
  const navigation = navigationByRole[user.role] || navigationByRole.Customer
  const pageTitle = location.pathname.startsWith('/bookings/')
    ? 'Booking details'
    : location.pathname.startsWith('/book/')
      ? 'New booking'
      : location.pathname.startsWith('/receipt/')
        ? 'Payment receipt'
        : ({
          '/dashboard': 'Customer overview',
          '/provider': 'Provider workspace',
          '/admin': 'Admin overview',
          '/wallet': 'Sahulat Wallet',
          '/notifications': 'Notifications',
          '/profile': 'Your profile',
        }[location.pathname] || 'Your workspace')

  function closeMenu() {
    setMenuOpen(false)
  }

  return (
    <div className={`workspace-shell workspace-${user.role.toLowerCase()}`}>
      <button className={`workspace-scrim ${menuOpen ? 'is-visible' : ''}`} onClick={closeMenu} aria-label="Close navigation" tabIndex={menuOpen ? 0 : -1} />
      <aside className={`workspace-sidebar ${menuOpen ? 'is-open' : ''}`}>
        <Link className="brand workspace-brand" to={roleHome(user.role)} onClick={closeMenu} aria-label="Sahulat workspace home">
          <span className="brand-mark"><i /><i /></span>
          <span>Sahulat<small>EVERYDAY, EASIER</small></span>
        </Link>
        <div className="sidebar-account">
          <span className="avatar sidebar-avatar">{user.name?.slice(0, 1).toUpperCase()}</span>
          <span><strong>{user.name?.split(' ')[0]}</strong><small>{user.role}</small></span>
          <CheckCircle2 className="account-check" size={16} aria-hidden="true" />
        </div>
        <span className="sidebar-label">WORKSPACE</span>
        <nav className="workspace-nav" aria-label={`${user.role} navigation`}>
          {navigation.map(({ label, to, icon: Icon }) => (
            <NavLink key={to} to={to} end onClick={closeMenu} className={({ isActive }) => `workspace-nav-link${isActive ? ' active' : ''}`}>
              <Icon size={19} strokeWidth={1.8} aria-hidden="true" />
              <span>{label}</span>
              {to === roleHome(user.role) && <span className="nav-indicator" />}
            </NavLink>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="sidebar-help"><ShieldCheck size={18} /><span><strong>Here for you</strong><small>Support for your Sahulat journey</small></span></div>
          <button className="sidebar-signout" onClick={signOut}><LogOut size={17} /> Sign out</button>
        </div>
      </aside>
      <div className="workspace-main">
        <header className="workspace-topbar">
          <button className="workspace-menu-toggle" onClick={() => setMenuOpen(!menuOpen)} aria-label={menuOpen ? 'Close navigation' : 'Open navigation'} aria-expanded={menuOpen}>
            {menuOpen ? <X size={21} /> : <Menu size={21} />}
          </button>
          <div className="topbar-title"><span className="eyebrow">SAHULAT WORKSPACE</span><strong>{pageTitle}</strong></div>
          <div className="topbar-actions">
            <Link className="notification-link topbar-notifications" to="/notifications" aria-label={`${unread} unread notifications`}>
              <Bell size={19} strokeWidth={1.8} />{unread > 0 && <b>{unread > 9 ? '9+' : unread}</b>}
            </Link>
            <Link className="topbar-profile" to="/profile"><span className="avatar">{user.name?.slice(0, 1).toUpperCase()}</span><span>{user.name?.split(' ')[0]}<small>{user.role}</small></span><ChevronRight size={15} /></Link>
          </div>
        </header>
        <main className="workspace-content">{children}</main>
        <footer className="workspace-footer"><span>© Sahulat · Your everyday, easier</span><span>Pakistan · Urdu & English</span></footer>
      </div>
    </div>
  )
}

function Footer() {
  return (
    <footer className="site-footer">
      <Link className="brand footer-brand" to="/"><span className="brand-mark"><i /><i /></span><span>Sahulat<small>EVERYDAY, EASIER</small></span></Link>
      <p>Trusted everyday services, made simple.</p>
      <span>Pakistan · Urdu & English</span>
    </footer>
  )
}

function AppRoutes() {
  return <Routes>
    <Route path="/" element={<HomePage />} />
    <Route path="/services" element={<ServicesPage />} />
    <Route path="/services/:serviceId" element={<ServiceDetailPage />} />
    <Route path="/track" element={<TrackPage />} />
    <Route path="/track/:trackingNumber" element={<TrackPage />} />
    <Route path="/login" element={<AuthPage />} />
    <Route path="/register" element={<AuthPage register />} />
    <Route path="/dashboard" element={<ProtectedRoute roles={['Customer']}><CustomerDashboard /></ProtectedRoute>} />
    <Route path="/book/:serviceId" element={<ProtectedRoute roles={['Customer']}><BookingPage /></ProtectedRoute>} />
    <Route path="/bookings/:bookingId" element={<ProtectedRoute roles={['Customer', 'Provider', 'Admin']}><BookingDetailPage /></ProtectedRoute>} />
    <Route path="/wallet" element={<ProtectedRoute roles={['Customer']}><WalletPage /></ProtectedRoute>} />
    <Route path="/receipt/:bookingId" element={<ProtectedRoute roles={['Customer', 'Admin']}><ReceiptPage /></ProtectedRoute>} />
    <Route path="/provider" element={<ProtectedRoute roles={['Provider']}><ProviderDashboard /></ProtectedRoute>} />
    <Route path="/admin" element={<ProtectedRoute roles={['Admin']}><AdminDashboard /></ProtectedRoute>} />
    <Route path="/notifications" element={<ProtectedRoute><NotificationsPage /></ProtectedRoute>} />
    <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
    <Route path="*" element={<NotFoundPage />} />
  </Routes>
}

function Layout() {
  const { user } = useAuth()
  const { pathname } = useLocation()
  const isWorkspacePath = pathname === '/dashboard'
    || pathname === '/provider'
    || pathname === '/admin'
    || pathname === '/wallet'
    || pathname === '/notifications'
    || pathname === '/profile'
    || pathname.startsWith('/bookings/')
    || pathname.startsWith('/book/')
    || pathname.startsWith('/receipt/')

  if (user && isWorkspacePath) {
    return <WorkspaceShell><AppRoutes /></WorkspaceShell>
  }
  return <><Header /><main className="main-content"><AppRoutes /></main><Footer /></>
}

function HomePage() {
  const [services, setServices] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  useEffect(() => {
    api.get('/services')
      .then(({ data }) => setServices(data.services.slice(0, 4)))
      .catch((requestError) => setError(requestError.response?.data?.message || 'Services could not be loaded. Please try again.'))
      .finally(() => setLoading(false))
  }, [])

  return (
    <>
      <section className="hero">
        <div className="hero-content">
          <span className="eyebrow"><span className="eyebrow-dot" /> SAHULAT · YOUR EVERYDAY, EASIER</span>
          <h1>Life’s little<br /><em>needs, sorted.</em></h1>
          <p>Book trusted home, health and learning services, pay securely and stay in the loop — all in one place.</p>
          <div className="hero-actions"><Link className="button button-primary" to="/services">Explore services <span>→</span></Link><Link className="button button-light" to="/track">Track a booking</Link></div>
          <div className="trust-line"><span><Check size={12} strokeWidth={2.5} /></span> Verified professionals <span className="trust-separator">·</span> Secure Sahulat Wallet <span className="trust-separator">·</span> Live updates</div>
        </div>
        <div className="hero-visual" aria-hidden="true">
          <div className="hero-orbit orbit-one" /><div className="hero-orbit orbit-two" />
          <div className="hero-card card-main"><div className="hero-card-top"><span className="hero-icon"><House size={24} /></span><span className="verified-tag"><ShieldCheck size={13} /> PROVIDER REVIEW</span></div><strong>Home, taken care of.</strong><p>Trusted help, right when you need it.</p><div className="hero-service-lines"><i /><i /><i /></div></div>
          <div className="hero-card card-small"><span className="live-dot" /> LIVE BOOKING TRACKER <strong>Updates from request to completion</strong></div>
          <Sparkles className="hero-decor decor-one" size={23} /><Sparkles className="hero-decor decor-two" size={30} />
        </div>
      </section>
      <section className="section container">
        <div className="section-title"><div><span className="eyebrow">HOW CAN WE HELP?</span><h2>Everyday services,<br className="mobile-only" /> one easy place.</h2></div><Link className="text-link" to="/services">Explore all services <span>→</span></Link></div>
        <div className="category-grid">{categories.map((category) => <Link className="category-card" key={category.name} to={`/services?category=${encodeURIComponent(category.name)}`}><span className="category-icon"><category.icon size={21} strokeWidth={1.8} /></span><strong>{category.name}</strong><small>{category.description}</small><ArrowUpRight className="category-arrow" size={17} /></Link>)}</div>
      </section>
      <section className="section featured-section">
        <div className="container">
          <div className="section-title"><div><span className="eyebrow">SERVICES AVAILABLE</span><h2>Good help, close by.</h2></div><Link className="text-link" to="/services">See everything <span>→</span></Link></div>
          <ErrorMessage>{error}</ErrorMessage>
          {!error && <ServiceCards services={services} loading={loading} />}
        </div>
      </section>
      <section className="promise-band"><div className="container promise-inner"><div><span className="promise-icon"><ShieldCheck size={19} /></span><strong>People you can trust</strong><small>Provider applications are reviewed before verification.</small></div><div><span className="promise-icon"><RefreshCw size={18} /></span><strong>Updates as they happen</strong><small>Follow your booking from request to completion.</small></div><div><span className="promise-icon"><WalletCards size={18} /></span><strong>Clear, secure payments</strong><small>Pay from your Sahulat Wallet with a receipt.</small></div></div></section>
    </>
  )
}

function ServiceCards({ services, loading }) {
  if (loading) return <div className="service-grid">{[1, 2, 3, 4].map((item) => <div className="service-skeleton" key={item}><span /><i /><i /></div>)}</div>
  if (!services.length) return <div className="empty-state"><span><House size={24} /></span><h3>No services yet</h3><p>Services will appear here once they are added to the marketplace.</p></div>
  return <div className="service-grid">{services.map((service) => <ServiceCard key={service._id} service={service} />)}</div>
}

function ServiceCard({ service }) {
  return <article className="service-card">
    <Link className={`service-art art-${service.category?.toLowerCase().replaceAll(' ', '-')}`} to={`/services/${service._id}`}><span><CategoryIcon category={service.category} size={30} /></span><small>{service.category}</small></Link>
    <div className="service-card-body"><div className="service-card-heading"><Link to={`/services/${service._id}`}><h3>{service.name}</h3></Link><strong>{money(service.price)}</strong></div>
      <p>{service.description}</p>
      <div className="service-card-footer"><span>{service.durationMinutes || 60} min · {service.area || 'All areas'}</span>{service.provider?.providerStatus === 'Verified' && <span className="verified-label">✓ Verified</span>}</div>
    </div>
  </article>
}

function ServicesPage() {
  const [searchParams, setSearchParams] = useSearchParams()
  const [services, setServices] = useState([])
  const [search, setSearch] = useState(searchParams.get('search') || '')
  const [category, setCategory] = useState(searchParams.get('category') || '')
  const [area, setArea] = useState(searchParams.get('area') || '')
  const [loading, setLoading] = useState(true)
  const [error, setError] = useState('')

  useEffect(() => {
    const timer = window.setTimeout(() => {
      setLoading(true)
      const params = new URLSearchParams()
      if (search.trim()) params.set('search', search.trim())
      if (category) params.set('category', category)
      if (area.trim()) params.set('area', area.trim())
      setSearchParams(params, { replace: true })
      api.get(`/services?${params}`)
        .then(({ data }) => { setServices(data.services); setError('') })
        .catch((requestError) => setError(requestError.response?.data?.message || 'Services could not be loaded.'))
        .finally(() => setLoading(false))
    }, 180)
    return () => window.clearTimeout(timer)
  }, [search, category, area, setSearchParams])

  return <section className="page-section container">
    <div className="page-heading"><span className="eyebrow">THE SAHULAT MARKETPLACE</span><h1>Find the right <em>help.</em></h1><p>Browse practical services for home, health, learning and everyday bills.</p></div>
    <div className="filter-bar">
      <label className="search-control"><Search size={19} aria-hidden="true" /><input aria-label="Search services" placeholder="Search services…" value={search} onChange={(event) => setSearch(event.target.value)} /></label>
      <select aria-label="Filter by category" value={category} onChange={(event) => setCategory(event.target.value)}><option value="">All categories</option>{categories.map((item) => <option key={item.name}>{item.name}</option>)}</select>
      <input className="area-control" aria-label="Filter by area" placeholder="Area (e.g. Lahore)" value={area} onChange={(event) => setArea(event.target.value)} />
    </div>
    <ErrorMessage>{error}</ErrorMessage>
    {loading ? <div className="page-loading"><span className="spinner" /> Finding available services…</div> : error ? null : services.length ? <ServiceCards services={services} /> : <div className="empty-state"><span><Search size={23} /></span><h3>No matching services</h3><p>Try a different search or clear the category and area filters.</p><button className="button button-outline" onClick={() => { setSearch(''); setCategory(''); setArea('') }}>Clear filters</button></div>}
  </section>
}

function ServiceDetailPage() {
  const { serviceId } = useParams()
  const [service, setService] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api.get(`/services/${serviceId}`).then(({ data }) => setService(data.service))
      .catch((requestError) => setError(requestError.response?.data?.message || 'This service could not be loaded.'))
  }, [serviceId])
  if (error) return <section className="page-section container"><ErrorMessage>{error}</ErrorMessage><Link className="text-link" to="/services">← Back to services</Link></section>
  if (!service) return <div className="page-loading"><span className="spinner" /> Loading service…</div>
  return <section className="page-section container service-detail">
    <Link className="text-link" to="/services">← All services</Link>
    <div className="detail-layout"><div className="detail-art"><span><CategoryIcon category={service.category} size={53} /></span><small>{service.category}</small></div><div className="detail-copy">
      <span className="eyebrow">{service.category.toUpperCase()}</span><h1>{service.name}</h1><p>{service.description}</p>
      {service.provider?.providerStatus === 'Verified' && <div className="provider-badge"><ShieldCheck size={17} /> Verified Sahulat provider <strong>{service.provider.name}</strong></div>}
      <div className="detail-facts"><span><small>Starting from</small><strong>{money(service.price)}</strong></span><span><small>Typical duration</small><strong>{service.durationMinutes} minutes</strong></span><span><small>Coverage</small><strong>{service.area || 'All areas'}</strong></span></div>
      <Link className="button button-primary" to={`/book/${service._id}`}>Book this service <ArrowRight size={17} /></Link>
    </div></div>
  </section>
}

function AuthPage({ register = false }) {
  const { user, signIn, signUp } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [role, setRole] = useState('Customer')
  const [values, setValues] = useState({ name: '', email: '', password: '', inviteCode: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [searchParams] = useSearchParams()
  const isRegister = register
  if (user) return <Navigate to={roleHome(user.role)} replace />

  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const account = isRegister
        ? await signUp({ ...values, role })
        : await signIn({ email: values.email, password: values.password })
      const from = location.state?.from || searchParams.get('next')
      navigate(from || roleHome(account.role), { replace: true })
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'We could not complete that request. Please try again.')
    } finally {
      setBusy(false)
    }
  }

  return <section className="auth-page">
    <div className="auth-art"><span className="auth-art-mark">س</span><p>Everyday services.<br /><strong>One less thing to worry about.</strong></p><small>SAHULAT · YOUR EVERYDAY, EASIER</small></div>
    <div className="auth-panel">
      <span className="eyebrow">{isRegister ? 'JOIN SAHULAT' : 'WELCOME BACK'}</span>
      <h1>{isRegister ? 'Create your account' : 'Good to have you back.'}</h1>
      <p>{isRegister ? 'Book services or apply to provide trusted help in your community.' : 'Sign in to pick up where you left off.'}</p>
      <form className="form-stack" onSubmit={submit}>
        {isRegister && <label>Full name<input required autoComplete="name" value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} /></label>}
        {isRegister && <label>Account type<select value={role} onChange={(event) => setRole(event.target.value)}><option>Customer</option><option>Provider</option><option>Admin</option></select></label>}
        <label>Email address<input required type="email" autoComplete="email" value={values.email} onChange={(event) => setValues({ ...values, email: event.target.value })} /></label>
        <label>Password<input required minLength="8" type="password" autoComplete={isRegister ? 'new-password' : 'current-password'} value={values.password} onChange={(event) => setValues({ ...values, password: event.target.value })} /></label>
        {isRegister && role === 'Admin' && <label>Admin invite code<input required type="password" value={values.inviteCode} onChange={(event) => setValues({ ...values, inviteCode: event.target.value })} /></label>}
        <ErrorMessage>{error}</ErrorMessage>
        <button className="button button-primary button-wide" disabled={busy}>{busy ? 'Please wait…' : isRegister ? 'Create account' : 'Sign in'} <span>→</span></button>
      </form>
      <p className="auth-switch">{isRegister ? 'Already have an account?' : 'New to Sahulat?'} <button onClick={() => { setError(''); navigate(isRegister ? '/login' : '/register') }}>{isRegister ? 'Sign in' : 'Create an account'}</button></p>
      {isRegister && role === 'Admin' && <p className="admin-invite-note">Admin accounts are private and require an invite code.</p>}
    </div>
  </section>
}

function BookingPage() {
  const { serviceId } = useParams()
  const { user } = useAuth()
  const navigate = useNavigate()
  const [service, setService] = useState(null)
  const [values, setValues] = useState({ area: user.area || '', address: '', scheduledAt: '', notes: '' })
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [minimumDate] = useState(() => new Date(Date.now() + 60000).toISOString().slice(0, 16))
  useEffect(() => {
    api.get(`/services/${serviceId}`).then(({ data }) => setService(data.service))
      .catch((requestError) => setError(requestError.response?.data?.message || 'Could not load this service.'))
  }, [serviceId])
  async function submit(event) {
    event.preventDefault()
    setBusy(true)
    setError('')
    try {
      const { data } = await api.post('/bookings', { ...values, serviceId, scheduledAt: new Date(values.scheduledAt).toISOString() })
      navigate(`/bookings/${data.booking._id}`)
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Booking could not be created.')
    } finally {
      setBusy(false)
    }
  }
  return <section className="page-section narrow-container">
    <Link className="text-link" to={service ? `/services/${service._id}` : '/services'}>← Back to service</Link>
    <div className="form-card"><span className="eyebrow">REQUEST A SERVICE</span><h1>Let’s get it <em>sorted.</em></h1><p>Share where and when you need help. The provider will confirm your request.</p>
      {service && <div className="booking-summary"><span className="category-icon"><CategoryIcon category={service.category} size={21} /></span><div><strong>{service.name}</strong><small>{service.category} · {service.durationMinutes} min</small></div><b>{money(service.price)}</b></div>}
      <form className="form-stack" onSubmit={submit}>
        <label>Area<input required maxLength="100" placeholder="e.g. Gulberg, Lahore" value={values.area} onChange={(event) => setValues({ ...values, area: event.target.value })} /></label>
        <label>Service address<textarea required maxLength="300" rows="3" placeholder="Street, building and any helpful directions" value={values.address} onChange={(event) => setValues({ ...values, address: event.target.value })} /></label>
        <label>Preferred date and time<input required type="datetime-local" min={minimumDate} value={values.scheduledAt} onChange={(event) => setValues({ ...values, scheduledAt: event.target.value })} /></label>
        <label>Notes <span className="optional-label">Optional</span><textarea maxLength="1000" rows="3" placeholder="Anything the provider should know?" value={values.notes} onChange={(event) => setValues({ ...values, notes: event.target.value })} /></label>
        <ErrorMessage>{error}</ErrorMessage><button className="button button-primary button-wide" disabled={busy || !service}>{busy ? 'Sending request…' : 'Confirm booking request'} <span>→</span></button>
      </form>
    </div>
  </section>
}

function CustomerDashboard() {
  const { user } = useAuth()
  const [bookings, setBookings] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [balance, setBalance] = useState(0)
  const load = useCallback(async () => {
    try {
      const [{ data: bookingData }, { data: walletData }] = await Promise.all([api.get('/bookings'), api.get('/wallet')])
      setBookings(bookingData.bookings)
      setBalance(walletData.balance)
      setError('')
    } catch (requestError) { setError(requestError.response?.data?.message || 'Dashboard data could not be loaded.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => {
    let active = true
    Promise.all([api.get('/bookings'), api.get('/wallet')])
      .then(([{ data: bookingData }, { data: walletData }]) => {
        if (!active) return
        setBookings(bookingData.bookings)
        setBalance(walletData.balance)
      })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Dashboard data could not be loaded.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  return <section className="page-section container">
    <div className="welcome-row"><div><span className="eyebrow">CUSTOMER DASHBOARD</span><h1>Assalam-o-alaikum, {user.name.split(' ')[0]}.</h1><p>Your services, bookings and wallet — all in one place.</p></div><Link className="button button-primary" to="/services">Book a service <span>→</span></Link></div>
    <ErrorMessage>{error}</ErrorMessage>
    {loading
      ? <div className="stat-grid two-stats" aria-label="Loading dashboard summary"><StatSkeleton /><StatSkeleton /></div>
      : <div className="stat-grid two-stats"><StatCard label="Sahulat Wallet" value={money(balance)} icon={<WalletCards size={21} />} link="/wallet" action="Manage wallet" /><StatCard label="Your bookings" value={bookings.length} icon={<ClipboardList size={21} />} link="/track" action="Track a booking" /></div>}
    <div className="content-heading"><div><span className="eyebrow">YOUR ACTIVITY</span><h2>Recent bookings</h2></div><Link className="text-link" to="/track">Track with number <ArrowRight size={15} /></Link></div>
    {loading
      ? <div className="booking-list booking-list-skeleton" aria-label="Loading bookings"><BookingRowSkeleton /><BookingRowSkeleton /></div>
      : !error && <BookingList bookings={bookings} onChanged={load} emptyTitle="No bookings yet" emptyMessage="When you book a service, its status and updates will show up here." />}
  </section>
}

function StatSkeleton() {
  return <div className="stat-skeleton" aria-hidden="true"><span /><i /><i /></div>
}

function BookingRowSkeleton() {
  return <div className="booking-row-skeleton" aria-hidden="true"><span /><div><i /><i /></div><b /></div>
}

function AdminDashboardSkeleton() {
  return <section className="page-section container">
    <div className="admin-skeleton-heading"><i /><i /></div>
    <div className="stat-grid admin-stats">{[1, 2, 3, 4].map((item) => <StatSkeleton key={item} />)}</div>
    <div className="admin-columns"><div className="admin-panel admin-skeleton-panel"><i /><i /><i /><i /></div><div className="admin-panel admin-skeleton-panel"><i /><i /><i /></div></div>
  </section>
}

function StatCard({ label, value, icon, link, action }) {
  return <article className="stat-card"><span className="stat-icon">{icon}</span><div><small>{label}</small><strong>{value}</strong><Link to={link}>{action} →</Link></div></article>
}

function StatusPill({ status }) {
  return <span className={`status-pill status-${status?.toLowerCase().replaceAll(' ', '-')}`}>{status}</span>
}

function BookingList({ bookings, onChanged, emptyTitle, emptyMessage }) {
  const { user, socket } = useAuth()
  useEffect(() => {
    if (!socket) return undefined
    const refresh = () => onChanged?.()
    socket.on('booking:updated', refresh)
    socket.on('booking:new', refresh)
    return () => { socket.off('booking:updated', refresh); socket.off('booking:new', refresh) }
  }, [socket, onChanged])
  if (!bookings.length) return <div className="empty-state"><span><ClipboardList size={23} strokeWidth={1.8} /></span><h3>{emptyTitle}</h3><p>{emptyMessage}</p></div>
  return <div className="booking-list">{bookings.map((booking) => {
    const service = booking.service || {}
    return <article className="booking-row" key={booking._id}>
      <div className="booking-service-icon"><CategoryIcon category={service.category} size={19} /></div>
      <div className="booking-main"><div className="booking-topline"><Link to={`/bookings/${booking._id}`}><strong>{service.name || 'Service booking'}</strong></Link><StatusPill status={booking.status} /></div><div className="booking-meta"><span><ClipboardList size={13} />{booking.trackingNumber}</span><span><MapPin size={13} />{booking.area}</span><span><CalendarDays size={13} />{displayDate(booking.scheduledAt)}</span></div>
        {user.role !== 'Customer' && booking.customer && <small className="row-secondary">Customer: {booking.customer.name}</small>}
      </div>
      <div className="booking-price"><strong>{money(booking.amount)}</strong><small>{booking.paid ? 'Paid' : 'Payment due'}</small></div>
      <div className="booking-actions"><Link className="button button-outline button-small" to={`/bookings/${booking._id}`}>Details</Link>{user.role === 'Customer' && !booking.paid && booking.status !== 'Cancelled' && <Link className="button button-primary button-small" to={`/wallet?booking=${booking._id}`}>Pay now</Link>}</div>
    </article>
  })}</div>
}

function BookingDetailPage() {
  const { bookingId } = useParams()
  const { user, socket } = useAuth()
  const [booking, setBooking] = useState(null)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const fetchBooking = useCallback(async () => {
    try {
      const { data } = await api.get(`/bookings/${bookingId}`)
      return data.booking
    } catch (requestError) {
      if (user.role === 'Provider' && requestError.response?.status === 403) {
        const { data } = await api.get('/bookings')
        const accessibleBooking = data.bookings.find((item) => item._id === bookingId)
        if (accessibleBooking) return accessibleBooking
      }
      throw requestError
    }
  }, [bookingId, user.role])
  const load = useCallback(async () => {
    try {
      setBooking(await fetchBooking())
      setError('')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Booking not found.')
    }
  }, [fetchBooking])
  useEffect(() => {
    let active = true
    fetchBooking()
      .then((item) => {
        if (active) {
          setBooking(item)
          setError('')
        }
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Booking not found.')
      })
    return () => { active = false }
  }, [fetchBooking])
  useEffect(() => {
    if (!socket || !booking) return undefined
    if (user.role === 'Provider' && !booking.provider) return undefined
    socket.emit('booking:join', booking._id)
    const refresh = (update) => { if (update.bookingId === booking._id) load() }
    socket.on('booking:updated', refresh)
    return () => socket.off('booking:updated', refresh)
  }, [socket, booking, load, user.role])
  async function updateStatus(status) {
    setBusy(true)
    setError('')
    try {
      await api.patch(`/bookings/${bookingId}/status`, { status, note })
      setNote('')
      await load()
    } catch (requestError) { setError(requestError.response?.data?.message || 'Booking status could not be updated.') }
    finally { setBusy(false) }
  }
  if (error && !booking) return <section className="page-section container"><ErrorMessage>{error}</ErrorMessage><Link className="text-link" to={roleHome(user.role)}>← Back to dashboard</Link></section>
  if (!booking) return <div className="page-loading"><span className="spinner" /> Loading booking…</div>
  const isCustomer = user.role === 'Customer'
  const canCancel = isCustomer && ['Requested', 'Accepted'].includes(booking.status)
  const nextProviderStatus = ({ Requested: 'Accepted', Accepted: 'On the way', 'On the way': 'In Progress', 'In Progress': 'Completed' })[booking.status]
  return <section className="page-section narrow-container">
    <Link className="text-link" to={roleHome(user.role)}>← Dashboard</Link>
    <div className="booking-detail-card">
      <div className="detail-booking-heading"><div><span className="eyebrow">BOOKING · {booking.trackingNumber}</span><h1>{booking.service?.name}</h1><p>{booking.area} · {displayDate(booking.scheduledAt)}</p></div><StatusPill status={booking.status} /></div>
      <div className="booking-detail-facts"><span><small>Service amount</small><strong>{money(booking.amount)}</strong></span><span><small>Payment</small><strong>{booking.paid ? 'Paid from wallet' : 'Not paid yet'}</strong></span><span><small>Provider</small><strong>{booking.provider?.name || 'Awaiting provider'}</strong></span></div>
      <div className="tracking-panel"><div className="content-heading"><div><span className="eyebrow">LIVE BOOKING TRACKER</span><h2>Status history</h2></div><Link className="text-link" to={`/track/${booking.trackingNumber}`}>Public tracking →</Link></div>
        <div className="timeline">{booking.statusHistory.map((entry, index) => <div className="timeline-item" key={`${entry.status}-${entry.createdAt}-${index}`}><span className={`timeline-dot ${index === booking.statusHistory.length - 1 ? 'current' : ''}`} /><div><strong>{entry.status}</strong><small>{displayDate(entry.createdAt)}{entry.changedBy?.name ? ` · ${entry.changedBy.name}` : ''}</small>{entry.note && <p>{entry.note}</p>}</div></div>)}</div>
      </div>
      {booking.address && <div className="address-block"><small>Service address</small><p>{booking.address}</p>{booking.notes && <p className="muted-copy">Note: {booking.notes}</p>}</div>}
      {error && <ErrorMessage>{error}</ErrorMessage>}
      <div className="booking-control">
        {user.role === 'Customer' && !booking.paid && booking.status !== 'Cancelled' && <Link className="button button-primary" to={`/wallet?booking=${booking._id}`}>Pay {money(booking.amount)} from wallet</Link>}
        {user.role === 'Customer' && booking.paid && <Link className="button button-outline" to={`/receipt/${booking._id}`}>View receipt</Link>}
        {user.role === 'Provider' && nextProviderStatus && (booking.status !== 'Requested' || !booking.provider || String(booking.provider._id) === user._id) && <button className="button button-primary" disabled={busy} onClick={() => updateStatus(nextProviderStatus)}>{busy ? 'Updating…' : `Mark ${nextProviderStatus}`} <span>→</span></button>}
        {canCancel && <button className="button button-outline danger-outline" disabled={busy} onClick={() => updateStatus('Cancelled')}>Cancel booking</button>}
      </div>
    </div>
  </section>
}

function TrackPage() {
  const { trackingNumber: routeNumber } = useParams()
  const [trackingNumber, setTrackingNumber] = useState(routeNumber || '')
  const [booking, setBooking] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    if (!routeNumber) return
    api.get(`/bookings/track/${encodeURIComponent(routeNumber)}`)
      .then(({ data }) => { setBooking(data.booking); setError('') })
      .catch((requestError) => setError(requestError.response?.data?.message || 'Could not find that booking.'))
  }, [routeNumber])
  async function submit(event) {
    event.preventDefault()
    setError('')
    try {
      const { data } = await api.get(`/bookings/track/${encodeURIComponent(trackingNumber.trim())}`)
      setBooking(data.booking)
    } catch (requestError) {
      setBooking(null)
      setError(requestError.response?.data?.message || 'Could not find that booking.')
    }
  }
  return <section className="page-section narrow-container">
    <div className="page-heading"><span className="eyebrow">BOOKING TRACKER</span><h1>Know where things <em>stand.</em></h1><p>Enter your Sahulat tracking number to see current progress.</p></div>
    <form className="track-form" onSubmit={submit}><label className="tracking-input"><ClipboardList size={18} /><input required aria-label="Tracking number" placeholder="SH-2026-0001" value={trackingNumber} onChange={(event) => setTrackingNumber(event.target.value.toUpperCase())} /></label><button className="button button-primary">Track booking <ArrowRight size={17} /></button></form>
    <ErrorMessage>{error}</ErrorMessage>
    {booking && <div className="public-track-card"><div className="detail-booking-heading"><div><span className="eyebrow">{booking.trackingNumber}</span><h2>{booking.service?.name}</h2><p>{booking.area}</p></div><StatusPill status={booking.status} /></div><div className="timeline">{booking.statusHistory.map((entry, index) => <div className="timeline-item" key={`${entry.status}-${entry.createdAt}-${index}`}><span className={`timeline-dot ${index === booking.statusHistory.length - 1 ? 'current' : ''}`} /><div><strong>{entry.status}</strong><small>{displayDate(entry.createdAt)}</small></div></div>)}</div><p className="privacy-note">Public tracking only shows basic status and area information.</p></div>}
  </section>
}

function WalletPage() {
  const [searchParams] = useSearchParams()
  const [wallet, setWallet] = useState({ balance: 0, payments: [] })
  const [bookings, setBookings] = useState([])
  const [loading, setLoading] = useState(true)
  const [amount, setAmount] = useState('1000')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const load = useCallback(async () => {
    try {
      const [{ data: walletData }, { data: bookingData }] = await Promise.all([api.get('/wallet'), api.get('/bookings')])
      setWallet(walletData)
      setBookings(bookingData.bookings.filter((booking) => !booking.paid && booking.status !== 'Cancelled'))
    } catch (requestError) { setError(requestError.response?.data?.message || 'Wallet could not be loaded.') }
    finally { setLoading(false) }
  }, [])
  useEffect(() => {
    let active = true
    Promise.all([api.get('/wallet'), api.get('/bookings')])
      .then(([{ data: walletData }, { data: bookingData }]) => {
        if (!active) return
        setWallet(walletData)
        setBookings(bookingData.bookings.filter((booking) => !booking.paid && booking.status !== 'Cancelled'))
      })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Wallet could not be loaded.') })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])
  async function topUp(event) {
    event.preventDefault()
    setBusy(true); setError(''); setMessage('')
    try {
      const { data } = await api.post('/wallet/top-up', { amount: Number(amount) }, { headers: { 'Idempotency-Key': crypto.randomUUID() } })
      setMessage(data.replayed ? 'This wallet top-up was already processed.' : 'Wallet topped up successfully.')
      await load()
    } catch (requestError) { setError(requestError.response?.data?.message || 'Wallet top-up failed.') }
    finally { setBusy(false) }
  }
  async function pay(bookingId) {
    setBusy(true); setError(''); setMessage('')
    try {
      await api.post(`/bookings/${bookingId}/pay`, {}, { headers: { 'Idempotency-Key': crypto.randomUUID() } })
      setMessage('Payment successful. Your receipt is ready.')
      await load()
    } catch (requestError) { setError(requestError.response?.data?.message || 'Payment failed.') }
    finally { setBusy(false) }
  }
  return <section className="page-section container">
    <div className="page-heading"><span className="eyebrow">SAHULAT WALLET</span><h1>Payments, made <em>simple.</em></h1><p>Top up your simulated wallet and pay for confirmed Sahulat services.</p></div>
    <ErrorMessage>{error}</ErrorMessage>{message && <div className="notice success">{message}</div>}
    <div className="wallet-layout">
      <div className="wallet-balance-card"><span className="wallet-symbol">₨</span><small>AVAILABLE BALANCE</small><strong>{money(wallet.balance)}</strong><p>Simulated Sahulat Wallet balance</p><form className="topup-form" onSubmit={topUp}><label htmlFor="top-up-amount">Top up (Rs 100–100,000)</label><div><input id="top-up-amount" type="number" min="100" max="100000" step="100" value={amount} onChange={(event) => setAmount(event.target.value)} /><button className="button button-light" disabled={busy}>{busy ? 'Working…' : 'Add funds'}</button></div></form></div>
      <div className="wallet-side">
        <div className="content-heading"><div><span className="eyebrow">PAYMENT DUE</span><h2>Unpaid bookings</h2></div></div>
        {loading ? <div className="empty-inline">Loading your wallet…</div> : error ? null : bookings.length ? <div className="due-list">{bookings.map((booking) => <div className="due-row" key={booking._id}><div><strong>{booking.service?.name}</strong><small>{booking.trackingNumber} · {booking.status}</small></div><strong>{money(booking.amount)}</strong><button className="button button-primary button-small" disabled={busy || wallet.balance < booking.amount} onClick={() => pay(booking._id)}>Pay</button></div>)}</div> : <div className="empty-inline">No unpaid bookings at the moment.</div>}
        <div className="content-heading history-heading"><div><span className="eyebrow">YOUR WALLET ACTIVITY</span><h2>Recent transactions</h2></div></div>
        {loading ? null : error ? null : wallet.payments.length ? <div className="transaction-list">{wallet.payments.map((payment) => <div className="transaction-row" key={payment._id}><span className="transaction-icon">{payment.kind === 'Booking' ? <ArrowUpRight size={17} /> : <Plus size={17} />}</span><div><strong>{payment.kind === 'Booking' ? 'Service payment' : 'Wallet top-up'}</strong><small>{displayDate(payment.createdAt)}</small></div><strong className={payment.kind === 'Booking' ? 'amount-debit' : 'amount-credit'}>{payment.kind === 'Booking' ? '−' : '+'}{money(payment.amount)}</strong></div>)}</div> : <div className="empty-inline">Your completed transactions will appear here.</div>}
      </div>
    </div>
    {searchParams.get('booking') && <p className="wallet-hint">Pay the booking from the list above to unlock its receipt.</p>}
  </section>
}

function ReceiptPage() {
  const { bookingId } = useParams()
  const [receipt, setReceipt] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => {
    api.get(`/bookings/${bookingId}/receipt`).then(({ data }) => setReceipt(data))
      .catch((requestError) => setError(requestError.response?.data?.message || 'Receipt could not be loaded.'))
  }, [bookingId])
  if (error) return <section className="page-section container"><ErrorMessage>{error}</ErrorMessage></section>
  if (!receipt) return <div className="page-loading"><span className="spinner" /> Preparing receipt…</div>
  return <section className="page-section narrow-container">
    <div className="receipt-card"><div className="receipt-brand"><span className="brand-mark"><i /><i /></span><strong>Sahulat</strong><small>PAYMENT RECEIPT</small></div>
      <div className="receipt-success"><span>✓</span><h1>Payment confirmed</h1><p>Your service payment was processed from your Sahulat Wallet.</p></div>
      <div className="receipt-lines"><div><span>Receipt reference</span><strong>{receipt.payment._id}</strong></div><div><span>Tracking number</span><strong>{receipt.booking.trackingNumber}</strong></div><div><span>Service</span><strong>{receipt.booking.service.name}</strong></div><div><span>Customer</span><strong>{receipt.booking.customer.name}</strong></div><div><span>Paid on</span><strong>{displayDate(receipt.payment.createdAt)}</strong></div><div className="receipt-total"><span>Amount paid</span><strong>{money(receipt.payment.amount)}</strong></div></div>
      <div className="receipt-track"><span className="qr-visual"><QrCode size={34} strokeWidth={1.6} /></span><div><strong>Follow your service</strong><p>Use your booking number to view its latest status.</p><Link className="text-link" to={`/track/${receipt.booking.trackingNumber}`}>Open tracking page →</Link></div></div>
      <button className="button button-outline button-wide print-button" onClick={() => window.print()}>Print receipt</button>
    </div>
  </section>
}

function ProviderDashboard() {
  const { user, socket, refreshUser } = useAuth()
  const [bookings, setBookings] = useState([])
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const [busyBookingId, setBusyBookingId] = useState('')
  const [notice, setNotice] = useState('')
  const [statusNotice, setStatusNotice] = useState('')
  const [loadingJobs, setLoadingJobs] = useState(user.providerStatus === 'Verified')
  const [form, setForm] = useState({ categories: [], experienceYears: '0', bio: '', phone: user.phone || '', area: user.area || '', documents: [] })
  const fetchBookings = useCallback(async () => {
    const { data } = await api.get('/bookings')
    return data.bookings
  }, [])
  const load = useCallback(async () => {
    try {
      setBookings(await fetchBookings())
      setError('')
      return true
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Provider jobs could not be loaded.')
      return false
    }
  }, [fetchBookings])
  useEffect(() => {
    if (user.providerStatus !== 'Verified') return undefined
    let active = true
    fetchBookings()
      .then((items) => {
        if (!active) return
        setBookings(items)
        setError('')
      })
      .catch((requestError) => {
        if (active) setError(requestError.response?.data?.message || 'Provider jobs could not be loaded.')
      })
      .finally(() => {
        if (active) setLoadingJobs(false)
      })
    return () => { active = false }
  }, [fetchBookings, user.providerStatus])
  useEffect(() => {
    if (!socket) return undefined
    const refresh = () => load()
    socket.on('booking:new', refresh); socket.on('booking:updated', refresh)
    return () => { socket.off('booking:new', refresh); socket.off('booking:updated', refresh) }
  }, [socket, load])

  async function submitApplication(event) {
    event.preventDefault()
    setBusy(true); setError(''); setNotice('')
    try {
      const payload = new FormData()
      payload.append('categories', JSON.stringify(form.categories))
      payload.append('experienceYears', form.experienceYears)
      payload.append('bio', form.bio)
      payload.append('phone', form.phone)
      payload.append('area', form.area)
      form.documents.forEach((file) => payload.append('documents', file))
      const { data } = await api.post('/providers/application', payload)
      setNotice(data.message)
      await refreshUser()
    } catch (requestError) { setError(requestError.response?.data?.message || 'Application could not be submitted.') }
    finally { setBusy(false) }
  }
  async function updateStatus(bookingId, status) {
    setBusy(true); setBusyBookingId(bookingId); setError(''); setStatusNotice('')
    try {
      await api.patch(`/bookings/${bookingId}/status`, { status })
      const refreshed = await load()
      if (status === 'Cancelled') {
        setStatusNotice(refreshed
          ? 'Request declined. Your new requests list is up to date.'
          : 'Request declined, but your job list could not be refreshed. Refresh the page to see the latest status.')
      }
    }
    catch (requestError) { setError(requestError.response?.data?.message || 'Job could not be updated.') }
    finally { setBusy(false); setBusyBookingId('') }
  }

  if (user.providerStatus !== 'Verified') {
    return <section className="page-section narrow-container">
      <div className="provider-intro"><span className="eyebrow">PROVIDER ONBOARDING</span><h1>Bring your skills to <em>Sahulat.</em></h1><p>Submit your details and supporting documents. Admins review every application before provider verification.</p></div>
      {user.providerStatus === 'Pending' && <div className="application-status pending"><Clock3 size={20} /><div><strong>Application under review</strong><p>We’ll notify you as soon as the team reviews your documents.</p></div></div>}
      {user.providerStatus === 'Rejected' && <div className="application-status rejected"><CircleAlert size={20} /><div><strong>More information needed</strong><p>{user.providerProfile?.rejectionReason || 'Please review your details and submit an updated application.'}</p></div></div>}
      <form className="form-card form-stack" onSubmit={submitApplication}>
        <label>Services you provide<span className="check-grid">{categories.map((category) => <span key={category.name}><input type="checkbox" checked={form.categories.includes(category.name)} onChange={(event) => setForm({ ...form, categories: event.target.checked ? [...form.categories, category.name] : form.categories.filter((name) => name !== category.name) })} />{category.name}</span>)}</span></label>
        <label>Years of experience<input type="number" min="0" max="60" required value={form.experienceYears} onChange={(event) => setForm({ ...form, experienceYears: event.target.value })} /></label>
        <label>About your experience<textarea rows="4" maxLength="1000" required value={form.bio} onChange={(event) => setForm({ ...form, bio: event.target.value })} placeholder="Tell customers and our review team about your experience." /></label>
        <div className="form-pair"><label>Phone<input value={form.phone} onChange={(event) => setForm({ ...form, phone: event.target.value })} /></label><label>Service area<input value={form.area} onChange={(event) => setForm({ ...form, area: event.target.value })} placeholder="City or area" /></label></div>
        <label>Supporting documents <small className="optional-label">PDF, JPG or PNG · up to 5 files · max 5 MB each</small><input type="file" accept=".pdf,.jpg,.jpeg,.png,application/pdf,image/jpeg,image/png" multiple required onChange={(event) => setForm({ ...form, documents: [...event.target.files] })} /></label>
        <ErrorMessage>{error}</ErrorMessage>{notice && <div className="notice success">{notice}</div>}
        <button className="button button-primary" disabled={busy || user.providerStatus === 'Pending'}>{busy ? 'Submitting…' : user.providerStatus === 'Rejected' ? 'Resubmit application' : 'Submit application'} <span>→</span></button>
      </form>
    </section>
  }

  const requested = bookings.filter((booking) => booking.status === 'Requested')
  const assigned = bookings.filter((booking) => booking.provider && String(booking.provider._id || booking.provider) === user._id)
  return <section className="page-section container">
    <div className="welcome-row"><div><span className="eyebrow"><span className="verified-label">✓ VERIFIED PROVIDER</span></span><h1>Your work, in real time.</h1><p>Manage incoming requests and keep customers updated.</p></div><div className="provider-score"><strong>{assigned.length}</strong><small>assigned jobs</small></div></div>
    <ErrorMessage>{error}</ErrorMessage>
    {statusNotice && <div className="notice success" role="status">{statusNotice}</div>}
    {requested.length > 0 && <><div className="content-heading"><div><span className="eyebrow">NEW REQUESTS</span><h2>Jobs in your service area</h2></div><span className="count-badge">{requested.length} new</span></div><div className="job-grid">{requested.map((booking) => {
      const assignedToProvider = String(booking.service?.provider || '') === String(user._id)
      return <ProviderJob
        key={booking._id}
        booking={booking}
        busy={busy}
        declining={busyBookingId === booking._id}
        onAction={() => updateStatus(booking._id, 'Accepted')}
        action="Accept job"
        onDecline={assignedToProvider ? () => {
          if (window.confirm('Decline this request? It will be cancelled for the customer.')) {
            updateStatus(booking._id, 'Cancelled')
          }
        } : undefined}
      />
    })}</div></>}
    <div className="content-heading"><div><span className="eyebrow">YOUR WORK</span><h2>Assigned jobs</h2></div></div>
    {loadingJobs ? <div className="job-grid job-grid-skeleton" aria-label="Loading assigned jobs"><div /><div /><div /></div> : assigned.length ? <div className="job-grid">{assigned.map((booking) => {
      const next = ({ Accepted: 'On the way', 'On the way': 'In Progress', 'In Progress': 'Completed' })[booking.status]
      return <ProviderJob key={booking._id} booking={booking} busy={busy} onAction={() => updateStatus(booking._id, next)} action={next ? `Mark ${next}` : ''} />
    })}</div> : !error && <div className="empty-state"><span><BriefcaseBusiness size={23} strokeWidth={1.8} /></span><h3>No assigned jobs yet</h3><p>New matching service requests will appear here in real time.</p></div>}
  </section>
}

function ProviderJob({ booking, busy, declining, onAction, action, onDecline }) {
  return <article className="job-card"><div className="job-card-top"><span className="job-icon"><CategoryIcon category={booking.service?.category} size={19} /></span><StatusPill status={booking.status} /></div><span className="eyebrow">{booking.trackingNumber}</span><h3>{booking.service?.name}</h3><p>{booking.customer?.name ? `Customer: ${booking.customer.name}` : 'New request'} · {booking.area}</p><small>{displayDate(booking.scheduledAt)}</small><div className="job-card-bottom"><strong>{money(booking.amount)}</strong><Link className="text-link" to={`/bookings/${booking._id}`}>Details <ArrowRight size={14} /></Link></div>{action && <button className="button button-primary button-wide" disabled={busy} onClick={onAction}>{busy ? 'Updating…' : action} <ArrowRight size={16} /></button>}{onDecline && <button className="button button-outline button-wide" disabled={busy} onClick={onDecline}>{declining ? 'Declining…' : 'Decline request'}</button>}</article>
}

function AdminDashboard() {
  const { socket } = useAuth()
  const [dashboard, setDashboard] = useState(null)
  const [applications, setApplications] = useState([])
  const [bookings, setBookings] = useState([])
  const [filters, setFilters] = useState({ search: '', status: '', category: '', area: '' })
  const [error, setError] = useState('')
  const [busyId, setBusyId] = useState('')
  const load = useCallback(async () => {
    try {
      const [stats, providers] = await Promise.all([api.get('/admin/dashboard'), api.get('/providers/applications')])
      setDashboard(stats.data); setApplications(providers.data.applications); setError('')
    } catch (requestError) { setError(requestError.response?.data?.message || 'Admin dashboard could not be loaded.') }
  }, [])
  const filterBookings = useCallback(() => {
    const query = new URLSearchParams(Object.entries(filters).filter(([, value]) => value))
    api.get(`/admin/bookings?${query}`).then(({ data }) => setBookings(data.bookings))
      .catch((requestError) => setError(requestError.response?.data?.message || 'Bookings could not be loaded.'))
  }, [filters])
  useEffect(() => {
    let active = true
    Promise.all([api.get('/admin/dashboard'), api.get('/providers/applications')])
      .then(([stats, providers]) => {
        if (!active) return
        setDashboard(stats.data)
        setApplications(providers.data.applications)
      })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'Admin dashboard could not be loaded.') })
    return () => { active = false }
  }, [])
  useEffect(() => {
    const timer = window.setTimeout(filterBookings, 200)
    return () => window.clearTimeout(timer)
  }, [filterBookings])
  useEffect(() => {
    if (!socket) return undefined
    const refreshBookings = () => {
      void load()
      filterBookings()
    }
    const refreshApplications = () => { void load() }
    socket.on('booking:new', refreshBookings)
    socket.on('booking:updated', refreshBookings)
    socket.on('provider:application:new', refreshApplications)
    socket.on('provider:application:updated', refreshApplications)
    return () => {
      socket.off('booking:new', refreshBookings)
      socket.off('booking:updated', refreshBookings)
      socket.off('provider:application:new', refreshApplications)
      socket.off('provider:application:updated', refreshApplications)
    }
  }, [socket, load, filterBookings])
  async function review(providerId, decision) {
    let reason
    if (decision === 'Rejected') {
      reason = window.prompt('Reason for rejection:')
      if (!reason?.trim()) return
    }
    setBusyId(providerId); setError('')
    try {
      await api.patch(`/providers/${providerId}/review`, { decision, reason })
      await load()
    } catch (requestError) { setError(requestError.response?.data?.message || 'Provider review failed.') }
    finally { setBusyId('') }
  }
  if (!dashboard && !error) return <AdminDashboardSkeleton />
  return <section className="page-section container">
    <div className="welcome-row"><div><span className="eyebrow">SAHULAT MARKETPLACE ADMIN</span><h1>Marketplace overview.</h1><p>Review providers, monitor service requests and follow platform activity.</p></div><button className="button button-outline" onClick={load}><RefreshCw size={16} /> Refresh data</button></div>
    <ErrorMessage>{error}</ErrorMessage>
    {dashboard && <>
      <div className="stat-grid admin-stats"><StatCard label="Customers" value={dashboard.totals.customers} icon={<UserRound size={20} />} link="/admin" action="Marketplace users" /><StatCard label="Providers" value={dashboard.totals.providers} icon={<BriefcaseBusiness size={20} />} link="#providers" action="Review applications" /><StatCard label="Bookings" value={dashboard.totals.totalBookings} icon={<ClipboardList size={20} />} link="#bookings" action="View bookings" /><StatCard label="Simulated revenue" value={money(dashboard.revenue.amount)} icon={<WalletCards size={20} />} link="#bookings" action={`${dashboard.revenue.payments} wallet payments`} /></div>
      <div className="admin-columns"><section className="admin-panel" id="providers"><div className="content-heading"><div><span className="eyebrow">PROVIDER MANAGEMENT</span><h2>Applications to review</h2></div><span className="count-badge">{dashboard.totals.pendingProviders} pending</span></div>
        {applications.length ? <div className="application-list">{applications.map((provider) => <article className="application-card" key={provider._id}><div className="application-heading"><span className="avatar large-avatar">{provider.name.slice(0, 1).toUpperCase()}</span><div><strong>{provider.name}</strong><small>{provider.email} · {provider.area || 'Area not specified'}</small></div></div><p>{provider.providerProfile?.bio}</p><div className="application-tags">{provider.providerProfile?.categories?.map((category) => <span key={category}>{category}</span>)}<span>{provider.providerProfile?.experienceYears || 0} years experience</span></div><div className="document-links">{provider.providerProfile?.documents?.map((document) => <a href={document.url} target="_blank" rel="noreferrer" key={document.publicId}><ArrowUpRight size={14} /> {document.name}</a>)}</div><div className="application-actions"><button className="button button-primary button-small" disabled={busyId === provider._id} onClick={() => review(provider._id, 'Verified')}><Check size={15} /> Verify</button><button className="button button-outline button-small" disabled={busyId === provider._id} onClick={() => review(provider._id, 'Rejected')}>Request changes</button></div></article>)}</div> : <div className="empty-inline">No provider applications are waiting for review.</div>}
      </section>
      <div className="admin-panel analytics-panel"><div className="content-heading"><div><span className="eyebrow">BOOKING INSIGHTS</span><h2>Marketplace mix</h2></div></div><h3>By status</h3><MetricList data={dashboard.byStatus} /><h3>By category</h3><MetricList data={dashboard.byCategory} /><h3>Top areas</h3><MetricList data={dashboard.byArea} /></div></div>
      <section className="admin-panel bookings-admin" id="bookings"><div className="content-heading"><div><span className="eyebrow">OPERATIONS</span><h2>Bookings and search</h2></div></div>
        <div className="admin-filters"><input placeholder="Tracking or customer" value={filters.search} onChange={(event) => setFilters({ ...filters, search: event.target.value })} /><select value={filters.status} onChange={(event) => setFilters({ ...filters, status: event.target.value })}><option value="">All statuses</option>{['Requested', 'Accepted', 'On the way', 'In Progress', 'Completed', 'Cancelled'].map((status) => <option key={status}>{status}</option>)}</select><select value={filters.category} onChange={(event) => setFilters({ ...filters, category: event.target.value })}><option value="">All categories</option>{categories.map((category) => <option key={category.name}>{category.name}</option>)}</select><input placeholder="Area" value={filters.area} onChange={(event) => setFilters({ ...filters, area: event.target.value })} /></div>
        <div className="admin-booking-list">{bookings.map((booking) => <div className="admin-booking-row" key={booking._id}><div><Link to={`/bookings/${booking._id}`}><strong>{booking.trackingNumber} · {booking.service?.name}</strong></Link><small>{booking.customer?.name} · {booking.area} · {booking.service?.category}</small></div><StatusPill status={booking.status} /><strong>{money(booking.amount)}</strong></div>)}</div>
        {!bookings.length && !error && <div className="empty-inline">No bookings match these filters.</div>}
      </section>
    </>}
  </section>
}

function MetricList({ data }) {
  if (!data?.length) return <p className="metric-empty">No activity recorded yet.</p>
  const max = Math.max(...data.map((item) => item.count))
  return <div className="metric-list">{data.map((item) => <div className="metric-item" key={item._id}><div><span>{item._id}</span><strong>{item.count}</strong></div><i><b style={{ width: `${Math.max(4, item.count / max * 100)}%` }} /></i></div>)}</div>
}

function NotificationsPage() {
  const [notifications, setNotifications] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const load = useCallback(() => api.get('/notifications').then(({ data }) => setNotifications(data.notifications))
    .catch((requestError) => setError(requestError.response?.data?.message || 'Notifications could not be loaded.'))
    .finally(() => setLoading(false)), [])
  useEffect(() => { load() }, [load])
  async function markRead(id) {
    try { await api.patch(`/notifications/${id}/read`); window.dispatchEvent(new Event('sahulat:notifications-updated')); await load() }
    catch (requestError) { setError(requestError.response?.data?.message || 'Notification could not be updated.') }
  }
  async function markAllRead() {
    try { await api.patch('/notifications/read-all'); window.dispatchEvent(new Event('sahulat:notifications-updated')); await load() }
    catch (requestError) { setError(requestError.response?.data?.message || 'Notifications could not be updated.') }
  }
  return <section className="page-section narrow-container"><div className="content-heading"><div><span className="eyebrow">YOUR INBOX</span><h1>Notifications</h1></div><button className="text-link text-button" onClick={markAllRead}>Mark all read</button></div><ErrorMessage>{error}</ErrorMessage>
    {loading ? <div className="page-loading"><span className="spinner" /> Loading notifications…</div> : error ? null : notifications.length ? <div className="notification-list">{notifications.map((item) => <article className={`notification-item ${item.readAt ? 'is-read' : ''}`} key={item._id}><span className="notification-mark">{item.readAt ? <CheckCircle2 size={19} /> : <Bell size={18} />}</span><div><strong>{item.title}</strong><p>{item.message}</p><small>{displayDate(item.createdAt)}</small>{item.booking && <Link className="text-link" to={`/bookings/${item.booking}`}>View booking <ArrowRight size={14} /></Link>}</div>{!item.readAt && <button className="mark-read" onClick={() => markRead(item._id)}>Mark read</button>}</article>)}</div> : <div className="empty-state"><span><Bell size={22} /></span><h3>All caught up</h3><p>Booking updates and service alerts will appear here.</p></div>}
  </section>
}

function ProfilePage() {
  const { user, updateUser } = useAuth()
  const [values, setValues] = useState({ name: user.name || '', phone: user.phone || '', area: user.area || '' })
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  async function submit(event) {
    event.preventDefault(); setBusy(true); setError(''); setMessage('')
    try { await updateUser(values); setMessage('Your profile has been updated.') }
    catch (requestError) { setError(requestError.response?.data?.message || 'Profile could not be updated.') }
    finally { setBusy(false) }
  }
  return <section className="page-section narrow-container"><div className="page-heading"><span className="eyebrow">YOUR ACCOUNT</span><h1>Profile & <em>details.</em></h1><p>Keep your account information up to date.</p></div><form className="form-card form-stack" onSubmit={submit}><div className="profile-identity"><span className="avatar profile-avatar">{user.name.slice(0, 1).toUpperCase()}</span><div><strong>{user.name}</strong><small>{user.email} · {user.role}</small></div></div><label>Full name<input required value={values.name} onChange={(event) => setValues({ ...values, name: event.target.value })} /></label><label>Phone<input value={values.phone} onChange={(event) => setValues({ ...values, phone: event.target.value })} /></label><label>City or area<input value={values.area} onChange={(event) => setValues({ ...values, area: event.target.value })} /></label><ErrorMessage>{error}</ErrorMessage>{message && <div className="notice success">{message}</div>}<button className="button button-primary" disabled={busy}>{busy ? 'Saving…' : 'Save changes'} <span>→</span></button></form></section>
}

function NotFoundPage() {
  return <section className="page-section narrow-container empty-state"><span>404</span><h1>We can’t find that page.</h1><p>Try exploring available services or return to the Sahulat home page.</p><Link className="button button-primary" to="/">Go to home <span>→</span></Link></section>
}

function App() {
  return <BrowserRouter><AuthProvider><Layout /></AuthProvider></BrowserRouter>
}

export default App
