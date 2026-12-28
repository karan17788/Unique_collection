import { useEffect, useMemo, useState } from 'react'
import { Link, Navigate, Route, Routes, useLocation, useNavigate, useParams, useSearchParams } from 'react-router-dom'
import axios from 'axios'
import { ArrowLeft, ArrowRight, ArrowUpRight, Bell, Boxes, ChartNoAxesCombined, Check, ChevronDown, ChevronRight, ClipboardList, CreditCard, Download, Gift, Heart, Instagram, LayoutDashboard, LogOut, Mail, Menu, Minus, Package, Plus, QrCode, RotateCcw, Search, Settings, ShieldCheck, ShoppingBag, SlidersHorizontal, Sparkles, Star, Tags, TicketPercent, Truck, UserRound, UsersRound, X } from 'lucide-react'
import api from './api'
import { categories, initialProducts } from './data'
import { useAuth } from './AuthContext'
import { ProtectedRoute } from './ProtectedRoute'
import { AccountPage, AddressesPage, LoginPage, OrdersPage, ProfilePage, SignupPage } from './AuthPages'

const waNumber = import.meta.env.VITE_SHOP_WHATSAPP_NUMBER || ''
const shopPhone = import.meta.env.VITE_SHOP_PHONE_NUMBER || ''
const shopAddress = import.meta.env.VITE_SHOP_ADDRESS || ''
const shopInstagram = import.meta.env.VITE_SHOP_INSTAGRAM_URL || 'https://instagram.com'
const formatPrice = (price) => `₹${Number(price).toLocaleString('en-IN')}`
const imageUrl = (product, index = 0) => product.images?.[index] || product.image || initialProducts[0].images[0]
const productSlug = (product) => product.slug || product.name.toLowerCase().normalize('NFKD').replace(/[\u0300-\u036f]/g, '').replace(/[^a-z0-9]+/g, '-').replace(/(^-|-$)/g, '')
const productPath = (product) => `/product/${productSlug(product)}`
const getDiscount = (product) => product.originalPrice > product.price ? Math.round((1 - product.price / product.originalPrice) * 100) : 0
const orderStatusLabel = (status) => status?.replaceAll('_', ' ').toUpperCase() || 'PENDING'
const whatsappUrl = (number, message) => `https://wa.me/${number.replace(/\D/g, '')}?text=${encodeURIComponent(message)}`

function useRecentlyViewed(products, currentId = '') {
  const [viewedIds, setViewedIds] = useState(() => {
    try {
      const saved = JSON.parse(localStorage.getItem('uc-recently-viewed') || '[]')
      return Array.isArray(saved) ? saved.filter((id) => typeof id === 'string') : []
    } catch (error) {
      console.warn('Could not read recently viewed products:', error)
      return []
    }
  })
  useEffect(() => {
    if (!currentId) return
    setViewedIds((previous) => {
      const updated = [currentId, ...previous.filter((id) => id !== currentId)].slice(0, 8)
      try { localStorage.setItem('uc-recently-viewed', JSON.stringify(updated)) } catch (error) { console.warn('Could not save recently viewed products:', error) }
      return updated
    })
  }, [currentId])
  return viewedIds.map((id) => products.find((product) => product._id === id)).filter(Boolean)
}

function whatsapp(message) {
  if (!waNumber) {
    window.alert('WhatsApp contact is not configured yet. Please add VITE_SHOP_WHATSAPP_NUMBER to the client environment.')
    return
  }
  window.open(whatsappUrl(waNumber, message), '_blank', 'noopener,noreferrer')
}

function whatsappTo(number, message) {
  const phone = String(number || '').replace(/\D/g, '')
  if (!phone) return
  window.open(whatsappUrl(phone, message), '_blank', 'noopener,noreferrer')
}

function createRequestKey() {
  if (globalThis.crypto?.randomUUID) return globalThis.crypto.randomUUID()
  if (!globalThis.crypto?.getRandomValues) throw new Error('Secure checkout retries require a browser with cryptographic random support.')
  const bytes = globalThis.crypto.getRandomValues(new Uint8Array(16))
  bytes[6] = (bytes[6] & 0x0f) | 0x40
  bytes[8] = (bytes[8] & 0x3f) | 0x80
  const hex = [...bytes].map((byte) => byte.toString(16).padStart(2, '0')).join('')
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`
}

function getSessionRequestKey(storageKey, fingerprint) {
  try {
    const saved = JSON.parse(sessionStorage.getItem(storageKey) || 'null')
    if (saved?.fingerprint === fingerprint && typeof saved.key === 'string') return saved.key
    const key = createRequestKey()
    sessionStorage.setItem(storageKey, JSON.stringify({ fingerprint, key }))
    return key
  } catch (error) {
    console.warn('Could not restore a checkout retry key:', error)
    return createRequestKey()
  }
}

function App() {
  const { user } = useAuth()
  const location = useLocation()
  const [products, setProducts] = useState(initialProducts)
  const [catalogError, setCatalogError] = useState('')
  const [cart, setCart] = useState(() => JSON.parse(localStorage.getItem('uc-cart') || '[]'))
  const [wishlist, setWishlist] = useState(() => JSON.parse(localStorage.getItem('uc-wishlist') || '[]'))
  const [menuOpen, setMenuOpen] = useState(false)
  const [searchOpen, setSearchOpen] = useState(false)
  const [searchQuery, setSearchQuery] = useState('')
  const [toast, setToast] = useState('')
  const [installPrompt, setInstallPrompt] = useState(null)

  useEffect(() => {
    api.get('/products')
      .then(({ data }) => { setProducts(data.products || []); setCatalogError('') })
      .catch((requestError) => setCatalogError(requestError.response?.data?.message || 'The product catalog could not be loaded. Please try again shortly.'))
  }, [])
  useEffect(() => localStorage.setItem('uc-cart', JSON.stringify(cart)), [cart])
  useEffect(() => localStorage.setItem('uc-wishlist', JSON.stringify(wishlist)), [wishlist])
  useEffect(() => {
    if (user) setWishlist(user.wishlist || [])
  }, [user])
  useEffect(() => {
    if (!toast) return
    const timer = setTimeout(() => setToast(''), 2400)
    return () => clearTimeout(timer)
  }, [toast])
  useEffect(() => {
    const onLogout = () => setToast('You have logged out successfully.')
    window.addEventListener('uc:auth-logout', onLogout)
    return () => window.removeEventListener('uc:auth-logout', onLogout)
  }, [])
  useEffect(() => {
    const onInstallPrompt = (event) => {
      event.preventDefault()
      setInstallPrompt(event)
    }
    const onInstalled = () => setInstallPrompt(null)
    window.addEventListener('beforeinstallprompt', onInstallPrompt)
    window.addEventListener('appinstalled', onInstalled)
    return () => {
      window.removeEventListener('beforeinstallprompt', onInstallPrompt)
      window.removeEventListener('appinstalled', onInstalled)
    }
  }, [])

  const addToCart = (product, options = {}) => {
    const size = options.size || product.sizes?.[0] || 'M'
    const color = options.color || product.colors?.[0] || 'Default'
    const key = `${product._id}-${size}-${color}`
    setCart((items) => {
      const found = items.find((item) => item.key === key)
      return found ? items.map((item) => item.key === key ? { ...item, quantity: Math.min(item.quantity + (options.quantity || 1), product.stock || 99) } : item) : [...items, { key, productId: product._id, name: product.name, price: product.price, image: imageUrl(product), size, color, quantity: options.quantity || 1, stock: product.stock || 99 }]
    })
    setToast('Added to your bag')
  }
  const changeCart = (key, delta) => setCart((items) => items.map((item) => item.key === key ? { ...item, quantity: Math.max(1, Math.min(item.quantity + delta, item.stock || 99)) } : item))
  const updateCartOption = (key, field, value) => setCart((items) => {
    const item = items.find((entry) => entry.key === key)
    if (!item) return items
    const updated = { ...item, [field]: value }
    updated.key = `${updated.productId}-${updated.size}-${updated.color}`
    const remaining = items.filter((entry) => entry.key !== key)
    const matching = remaining.find((entry) => entry.key === updated.key)
    return matching ? remaining.map((entry) => entry.key === updated.key ? { ...entry, quantity: Math.min(entry.quantity + updated.quantity, entry.stock || 99) } : entry) : [...remaining, updated]
  })
  const removeCart = (key) => setCart((items) => items.filter((item) => item.key !== key))
  const installApp = async () => {
    if (!installPrompt) return
    try {
      await installPrompt.prompt()
      const choice = await installPrompt.userChoice
      if (choice.outcome === 'accepted') setToast('UNIQUE COLLECTION is being installed.')
      setInstallPrompt(null)
    } catch (error) {
      console.error('Could not start app installation:', error)
      setToast('App installation is not available right now.')
    }
  }
  const toggleWishlist = (id) => {
    const updated = wishlist.includes(id) ? wishlist.filter((item) => item !== id) : [...wishlist, id]
    setWishlist(updated)
    if (user) api.put('/auth/wishlist', { productIds: updated }).catch((error) => {
      setWishlist(wishlist)
      setToast(error.response?.data?.message || 'Could not update your wishlist.')
    })
  }
  const cartCount = cart.reduce((total, item) => total + item.quantity, 0)
  const shared = { products, cart, wishlist, addToCart, changeCart, updateCartOption, removeCart, toggleWishlist, setToast }

  if (location.pathname === '/admin' || location.pathname.startsWith('/admin/')) {
    return <AdminPortal setProducts={setProducts} />
  }

  return <div className="min-h-screen bg-cream text-ink">
    <div className="announcement">Thoughtfully chosen pieces <span>— made for your everyday</span></div>
    <Header {...{ cartCount, menuOpen, setMenuOpen, searchOpen, setSearchOpen, searchQuery, setSearchQuery }} />
    {catalogError && <p className="catalog-load-error" role="alert">{catalogError}</p>}
    {searchOpen && <SearchBar query={searchQuery} setQuery={setSearchQuery} products={products} onClose={() => setSearchOpen(false)} />}
    <Routes>
      <Route path="/" element={<Home {...shared} />} />
      <Route path="/shop" element={<Shop {...shared} />} />
      <Route path="/offers" element={<OffersPage {...shared} />} />
      <Route path="/category/:category" element={<Shop {...shared} />} />
      <Route path="/product/:id" element={<ProductDetail {...shared} />} />
      <Route path="/cart" element={<Cart {...shared} />} />
      <Route path="/checkout" element={<ProtectedRoute><Checkout cart={cart} setCart={setCart} /></ProtectedRoute>} />
      <Route path="/order-confirmation/:id" element={<OrderConfirmation />} />
      <Route path="/newsletter/unsubscribe" element={<NewsletterUnsubscribe />} />
      <Route path="/qr/:slug" element={<QrCampaignRedirect />} />
      <Route path="/wishlist" element={<ProtectedRoute><Wishlist {...shared} /></ProtectedRoute>} />
      <Route path="/login" element={<LoginPage />} />
      <Route path="/signup" element={<SignupPage />} />
      <Route path="/account" element={<ProtectedRoute><AccountPage /></ProtectedRoute>} />
      <Route path="/profile" element={<ProtectedRoute><ProfilePage /></ProtectedRoute>} />
      <Route path="/addresses" element={<ProtectedRoute><AddressesPage /></ProtectedRoute>} />
      <Route path="/orders" element={<ProtectedRoute><OrdersPage addToCart={addToCart} /></ProtectedRoute>} />
      <Route path="/about" element={<InfoPage page="about" />} />
      <Route path="/contact" element={<InfoPage page="contact" />} />
      <Route path="/policies/:slug" element={<InfoPage />} />
      <Route path="*" element={<Home {...shared} />} />
    </Routes>
    {installPrompt && <button className="pwa-install-button" onClick={installApp}><Download size={16}/>Install app</button>}
    <Footer />
    <button className="whatsapp-float" onClick={() => whatsapp('Hi UNIQUE COLLECTION! I would love to know more about your collection.')} aria-label="Chat with us on WhatsApp"><span className="wa-mark">◉</span><span className="hidden sm:inline">Chat with us</span></button>
    {toast && <div className="toast"><Check size={17} />{toast}</div>}
  </div>
}

const adminSections = [
  { id: 'dashboard', label: 'Dashboard', path: '/admin/dashboard', icon: LayoutDashboard },
  { id: 'products', label: 'Products', path: '/admin/products', icon: Package },
  { id: 'banners', label: 'Website banners', path: '/admin/banners', icon: Sparkles },
  { id: 'categories', label: 'Categories', path: '/admin/categories', icon: Tags },
  { id: 'orders', label: 'Orders', path: '/admin/orders', icon: ClipboardList },
  { id: 'customers', label: 'Customers', path: '/admin/customers', icon: UsersRound },
  { id: 'inventory', label: 'Inventory & Stock', path: '/admin/inventory', icon: Boxes },
  { id: 'coupons', label: 'Coupons & Discounts', path: '/admin/coupons', icon: TicketPercent },
  { id: 'reviews', label: 'Reviews & Ratings', path: '/admin/reviews', icon: Star },
  { id: 'returns', label: 'Returns & Exchanges', path: '/admin/returns', icon: RotateCcw },
  { id: 'analytics', label: 'Sales Analytics', path: '/admin/analytics', icon: ChartNoAxesCombined },
  { id: 'invoices', label: 'Invoices', path: '/admin/invoices', icon: CreditCard },
  { id: 'qr', label: 'QR Code Manager', path: '/admin/qr', icon: QrCode },
  { id: 'notifications', label: 'Notifications', path: '/admin/notifications', icon: Bell },
  { id: 'newsletter', label: 'Newsletter Subscribers', path: '/admin/newsletter', icon: Mail },
  { id: 'loyalty', label: 'Referral & Loyalty', path: '/admin/loyalty', icon: Gift },
  { id: 'settings', label: 'Website Settings', path: '/admin/settings', icon: Settings },
  { id: 'profile', label: 'Admin Profile', path: '/admin/profile', icon: UserRound },
]

function AdminPortal({ setProducts }) {
  const { user, loading } = useAuth()
  const location = useLocation()
  if (loading) return <main className="admin-auth-page"><div className="admin-auth-card"><div className="admin-brand-mark">UC</div><p>Verifying administrator session…</p></div></main>
  if (!user) return <AdminLoginPage />
  if (user.role !== 'admin') return <AdminAccessDenied />

  const section = location.pathname === '/admin' || location.pathname === '/admin/' ? 'dashboard' : location.pathname.split('/')[2]
  if (!adminSections.some((item) => item.id === section)) return <Navigate to="/admin/dashboard" replace />
  return <Admin setProducts={setProducts} section={section} />
}

function AdminLoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [rememberMe, setRememberMe] = useState(false)
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setBusy(true)
    try {
      await login({ email: email.trim(), password, rememberMe, requiredRole: 'admin' })
      navigate('/admin/dashboard', { replace: true })
    } catch (requestError) {
      setError(requestError.response?.data?.message || requestError.message || 'Sign-in failed. Check your administrator credentials.')
    } finally {
      setBusy(false)
    }
  }

  return <main className="admin-auth-page">
    <div className="admin-auth-card">
      <Link to="/" className="admin-auth-brand"><span className="admin-brand-mark">UC</span><span>UNIQUE<small>COLLECTION</small></span></Link>
      <span className="eyebrow">SECURE ADMINISTRATION</span>
      <h1>Welcome back.</h1>
      <p>Sign in with your authorized administrator account to manage your store.</p>
      <form onSubmit={submit}>
        <label>Email address<input type="email" autoComplete="username" required value={email} onChange={(event) => setEmail(event.target.value)} /></label>
        <label>Password<input type="password" autoComplete="current-password" required value={password} onChange={(event) => setPassword(event.target.value)} /></label>
        <label className="admin-remember"><input type="checkbox" checked={rememberMe} onChange={(event) => setRememberMe(event.target.checked)} />Keep me signed in for 30 days</label>
        {error && <p className="admin-login-error" role="alert">{error}</p>}
        <button className="button button-dark" disabled={busy}>{busy ? 'Signing in…' : 'Secure login'}<ArrowRight size={16} /></button>
      </form>
      <small className="admin-auth-footnote"><ShieldCheck size={14} /> Administrator accounts are provisioned securely by the store owner.</small>
    </div>
  </main>
}

function AdminAccessDenied() {
  return <main className="admin-auth-page">
    <div className="admin-auth-card admin-denied-card">
      <div className="admin-brand-mark">UC</div>
      <span className="eyebrow">ACCESS RESTRICTED</span>
      <h1>Administrator access only.</h1>
      <p>This account does not have permission to enter the management area.</p>
      <Link className="button button-dark" to="/">Return to storefront <ArrowRight size={16} /></Link>
    </div>
  </main>
}

function Header({ cartCount, menuOpen, setMenuOpen, setSearchOpen }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [accountMenuOpen, setAccountMenuOpen] = useState(false)
  const handleLogout = async () => {
    if (!window.confirm('Are you sure you want to log out?')) return
    await logout()
    setAccountMenuOpen(false)
    setMenuOpen(false)
    window.dispatchEvent(new CustomEvent('uc:auth-logout'))
    navigate('/', { replace: true })
  }
  useEffect(() => {
    const closeMenu = () => setAccountMenuOpen(false)
    window.addEventListener('resize', closeMenu)
    return () => window.removeEventListener('resize', closeMenu)
  }, [])
  return <>
    <header className="site-header">
      <button className="icon-btn md:hidden" onClick={() => setMenuOpen(!menuOpen)} aria-label="Open menu">{menuOpen ? <X /> : <Menu />}</button>
      <Link to="/" className="brand"><span className="brand-monogram">UC</span><span>UNIQUE<span className="brand-second">COLLECTION</span></span></Link>
      <nav className={`main-nav ${menuOpen ? 'mobile-open' : ''}`}>
        <Link to="/shop?sort=newest" onClick={() => setMenuOpen(false)}>New Arrivals</Link>
        <Link to="/category/Women's%20Fashion" onClick={() => setMenuOpen(false)}>Women</Link>
        <Link to="/category/Men's%20Fashion" onClick={() => setMenuOpen(false)}>Men</Link>
        <Link to="/category/Kids'%20Fashion" onClick={() => setMenuOpen(false)}>Kids</Link>
        <Link to="/shop" onClick={() => setMenuOpen(false)}>Collections</Link>
        <Link to="/shop?filter=sale" onClick={() => setMenuOpen(false)} className="nav-sale">Sale</Link>
        {!user && <>
          <Link to="/login" onClick={() => setMenuOpen(false)}>Login</Link>
          <Link to="/signup" onClick={() => setMenuOpen(false)}>Sign Up</Link>
        </>}
      </nav>
      <div className="header-actions">
        <button className="icon-btn" onClick={() => setSearchOpen(true)} aria-label="Search"><Search /></button>
        {user ? <div className="account-menu-wrap"><button type="button" className="account-menu-trigger" onClick={() => setAccountMenuOpen((open) => !open)} aria-expanded={accountMenuOpen}><span className="nav-profile-avatar">{user.profileImage ? <img src={user.profileImage} alt="" /> : user.name.charAt(0).toUpperCase()}</span><span className="nav-profile-name">{user.name.split(' ')[0]}</span></button>{accountMenuOpen && <div className="account-dropdown"><div className="account-dropdown-user"><b>{user.name}</b><span>{user.email}</span></div><Link to="/account" onClick={() => setAccountMenuOpen(false)}>My Account</Link><Link to="/orders" onClick={() => setAccountMenuOpen(false)}>My Orders</Link><Link to="/wishlist" onClick={() => setAccountMenuOpen(false)}>Wishlist</Link><Link to="/profile" onClick={() => setAccountMenuOpen(false)}>Profile</Link><button type="button" className="dropdown-logout" onClick={handleLogout}>Logout</button></div>}</div> : <div className="auth-nav auth-desktop"><Link to="/login">Login</Link><Link to="/signup" className="signup-link">Sign Up</Link></div>}
        <Link to="/wishlist" className="icon-btn hidden sm:flex" aria-label="Wishlist"><Heart /></Link>
        <Link to="/cart" className="bag-link" aria-label={`Shopping bag, ${cartCount} items`}><ShoppingBag /><span className="bag-count">{cartCount}</span></Link>
      </div>
    </header>
  </>
}

function SearchBar({ query, setQuery, products, onClose }) {
  const navigate = useNavigate()
  const [remoteResults, setRemoteResults] = useState(null)
  const [searchFailed, setSearchFailed] = useState(false)
  const localResults = query.trim() ? products.filter((product) => `${product.name} ${product.category} ${product.description}`.toLowerCase().includes(query.trim().toLowerCase())) : []
  useEffect(() => {
    const term = query.trim()
    if (!term) {
      setRemoteResults(null)
      setSearchFailed(false)
      return
    }
    let active = true
    const timer = window.setTimeout(() => {
      api.get('/products', { params: { q: term } })
        .then(({ data }) => { if (active) { setRemoteResults(data.products || []); setSearchFailed(false) } })
        .catch(() => { if (active) { setRemoteResults(null); setSearchFailed(true) } })
    }, 250)
    return () => { active = false; window.clearTimeout(timer) }
  }, [query])
  const results = (remoteResults ?? localResults).slice(0, 5)
  const submitSearch = (event) => {
    if (event.key !== 'Enter' || !query.trim()) return
    event.preventDefault()
    navigate(`/shop?q=${encodeURIComponent(query.trim())}`)
    onClose()
  }
  return <div className="search-overlay"><div className="search-box"><Search size={20} /><input autoFocus value={query} onChange={(e) => setQuery(e.target.value)} onKeyDown={submitSearch} placeholder="Search names, categories and details..." /><button onClick={onClose}><X /></button></div>{results.length > 0 && <div className="search-results">{results.map((product) => <Link key={product._id} to={productPath(product)} onClick={onClose}><img src={imageUrl(product)} alt="" /><span>{product.name}<small>{formatPrice(product.price)} · {product.category}</small></span><ArrowUpRight size={17} /></Link>)}</div>}{query.trim() && results.length === 0 && <p className="search-empty">{searchFailed ? 'Search is temporarily unavailable. Try again in a moment.' : 'No pieces found. Try another search.'}</p>}</div>
}

function Home(props) {
  const { products, addToCart, wishlist, toggleWishlist } = props
  const [bestSellers, setBestSellers] = useState([])
  const [banners, setBanners] = useState([])
  const recentlyViewed = useRecentlyViewed(products)
  useEffect(() => {
    api.get('/products/best-sellers').then(({ data }) => setBestSellers(data.products || [])).catch(() => setBestSellers([]))
    api.get('/banners').then(({ data }) => setBanners(data.banners || [])).catch(() => setBanners([]))
  }, [])
  const banner = banners[0]
  return <main>
    <section className="hero">
      <img src={banner?.image || 'https://images.unsplash.com/photo-1483985988355-763728e1935b?auto=format&fit=crop&w=2200&q=90'} alt={banner?.title || 'New-season fashion collection'} />
      <div className="hero-shade"></div>
      <div className="hero-copy"><span className="eyebrow light-eyebrow">{banner ? 'A NOTE FROM UNIQUE COLLECTION' : 'THE NEW SEASON, YOUR WAY'}</span><h1>{banner?.title || <>Style that<br /><em>speaks for you.</em></>}</h1><p>{banner?.subtitle || 'Thoughtfully chosen pieces for your everyday, and every version of you.'}</p><div className="hero-actions"><Link className="button button-light" to={banner?.targetPath || "/category/Women's%20Fashion"}>{banner?.buttonText || 'Shop Women'} <ArrowRight size={17} /></Link>{!banner && <Link className="hero-secondary-link" to="/category/Men's%20Fashion">Shop Men</Link>}</div></div>
      <div className="hero-index">01 <span></span> 03</div>
    </section>
    <section className="intro strip">
      <span className="eyebrow">DRESS LIKE YOURSELF</span><p>Good style isn't about having more.<br /><span>It's about finding the pieces that feel like you.</span></p>
    </section>
    <section className="section-pad">
      <SectionHeading eyebrow="CURATED FOR YOU" title="Shop by feeling" link="/shop" linkText="View all categories" />
      <div className="category-grid">{[
        ['WOMEN', "Women's Fashion", 'photo-1483985988355-763728e1935b'],
        ['MEN', "Men's Fashion", 'photo-1516257984-b1b4d707412e'],
        ['LITTLE ONES', "Kids' Fashion", 'photo-1519238263530-99bdd11df2ea'],
      ].map(([label, category, image]) => <Link key={label} to={`/category/${encodeURIComponent(category)}`} className="category-card"><img src={`https://images.unsplash.com/${image}?auto=format&fit=crop&w=900&q=85`} alt={`${label} clothing`} /><div className="category-overlay"><span>{label}</span><ArrowUpRight /></div></Link>)}</div>
    </section>
    <section className="section-pad products-section">
      <SectionHeading eyebrow="JUST LANDED" title="New things, good things" link="/shop" linkText="Shop all new arrivals" />
      <ProductGrid products={[...products].sort((a,b)=>new Date(b.createdAt || 0)-new Date(a.createdAt || 0)).slice(0, 4)} addToCart={addToCart} wishlist={wishlist} toggleWishlist={toggleWishlist} />
    </section>
    {bestSellers.length > 0 && <section className="section-pad products-section best-seller-section"><SectionHeading eyebrow="LOVED BY OUR CUSTOMERS" title="Best sellers" link="/shop?sort=popular" linkText="Discover customer favourites" /><ProductGrid products={bestSellers.slice(0,4)} addToCart={addToCart} wishlist={wishlist} toggleWishlist={toggleWishlist} /></section>}
    {recentlyViewed.length > 0 && <section className="section-pad products-section"><SectionHeading eyebrow="PICK UP WHERE YOU LEFT OFF" title="Recently viewed" link="/shop" linkText="Browse the collection" /><ProductGrid products={recentlyViewed.slice(0,4)} addToCart={addToCart} wishlist={wishlist} toggleWishlist={toggleWishlist} /></section>}
    <section className="editorial">
      <div className="editorial-image"><img src="https://images.unsplash.com/photo-1539109136881-3be0616acf4b?auto=format&fit=crop&w=1100&q=85" alt="A new-season outfit in warm neutrals" /></div>
      <div className="editorial-copy"><span className="eyebrow">A LITTLE MORE YOU</span><h2>Everyday, <em>elevated.</em></h2><p>Considered details. Easy silhouettes. Pieces you'll reach for long after the moment passes.</p><Link className="text-link" to="/shop">Find your new favourite <ArrowRight size={16} /></Link></div>
    </section>
    <section className="section-pad products-section sale-section">
      <SectionHeading eyebrow="THE GOOD FINDS" title="A little extra lovely" link="/shop?filter=sale" linkText="Explore special offers" />
      <ProductGrid products={products.filter((product) => product.originalPrice > product.price).slice(0, 4)} addToCart={addToCart} wishlist={wishlist} toggleWishlist={toggleWishlist} />
    </section>
    <section className="section-pad products-section">
      <SectionHeading eyebrow="A GOOD PLACE TO START" title="Everyday favourites" link="/shop" linkText="Explore the collection" />
      <ProductGrid products={[...products].reverse().slice(0, 4)} addToCart={addToCart} wishlist={wishlist} toggleWishlist={toggleWishlist} />
    </section>
    <section className="instagram-gallery section-pad"><div className="section-heading"><div><span className="eyebrow">A LITTLE INSPIRATION</span><h2>Style, as it’s lived.</h2></div><a className="text-link" href={shopInstagram} target="_blank" rel="noreferrer">Follow along <ArrowUpRight size={16}/></a></div><div className="instagram-grid">{['photo-1483985988355-763728e1935b','photo-1539109136881-3be0616acf4b','photo-1515886657613-9f3515b0c78f','photo-1529139574466-a303027c1d8b'].map((image,index)=><a key={image} href={shopInstagram} target="_blank" rel="noreferrer" aria-label={`UNIQUE COLLECTION style inspiration ${index+1}`}><img src={`https://images.unsplash.com/${image}?auto=format&fit=crop&w=600&q=80`} alt="UNIQUE COLLECTION fashion inspiration" loading="lazy"/></a>)}</div></section>
    <Newsletter />
    <section className="benefits"><div><Truck /><span><b>Delivered with care</b><small>Reliable delivery across India</small></span></div><div><Sparkles /><span><b>Thoughtfully picked</b><small>Style for all your everyday moments</small></span></div><div><Heart /><span><b>Here to help</b><small>Real people, just a message away</small></span></div></section>
    <section className="testimonial"><span className="eyebrow">THE UNIQUE COLLECTION PROMISE</span><blockquote>“Wear what feels like you. Every day.”</blockquote><span className="reviewer">THOUGHTFUL STYLE · EVERYDAY COMFORT · PERSONAL SERVICE</span></section>
  </main>
}

function OffersPage({ products, addToCart, wishlist, toggleWishlist }) {
  const [offers, setOffers] = useState([])
  const [error, setError] = useState('')
  useEffect(() => {
    api.get('/offers')
      .then(({ data }) => setOffers(data.offers || []))
      .catch((requestError) => setError(requestError.response?.data?.message || 'Current offers could not be loaded.'))
  }, [])
  const offerProducts = [...new Map(offers.flatMap((offer) => {
    const linked = offer.products?.length
      ? offer.products
      : products.filter((product) => offer.categories?.includes(product.category))
    return linked.map((product) => [product._id, product])
  })).values()]
  return <main className="shop-page">
    <div className="shop-banner"><span className="eyebrow">A LITTLE EXTRA LOVELY</span><h1>Offers & <em>edits.</em></h1><p>Thoughtful selections for a little more value.</p></div>
    <div className="shop-content">
      {error && <p className="form-error" role="alert">{error}</p>}
      {offers.length ? <div className="active-offers-list">{offers.map((offer) => <article key={offer._id}><span className="eyebrow">LIMITED-TIME EDIT</span><h2>{offer.name}</h2><p>{offer.description}</p><small>Available until {new Date(offer.endsAt).toLocaleDateString('en-IN')}</small></article>)}</div> : !error && <p className="empty-note">There are no active offers right now. Check back soon.</p>}
      <ProductGrid products={offerProducts} addToCart={addToCart} wishlist={wishlist} toggleWishlist={toggleWishlist} />
    </div>
  </main>
}

function SectionHeading({ eyebrow, title, link, linkText }) {
  return <div className="section-heading"><div><span className="eyebrow">{eyebrow}</span><h2>{title}</h2></div><Link to={link} className="text-link">{linkText} <ArrowRight size={16} /></Link></div>
}

function Newsletter() {
  const [email, setEmail] = useState('')
  const [message, setMessage] = useState('')
  const [unsubscribeUrl, setUnsubscribeUrl] = useState('')
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)
  const subscribe = async (event) => {
    event.preventDefault(); setError(''); setMessage(''); setLoading(true)
    try { const {data} = await api.post('/newsletter',{email}); setMessage(data.message); setUnsubscribeUrl(data.unsubscribeUrl || ''); setEmail('') }
    catch(requestError) { setError(requestError.response?.data?.message || 'We could not save your subscription. Please try again.') }
    finally { setLoading(false) }
  }
  return <section className="newsletter-section"><span className="eyebrow">A NOTE FROM US</span><h2>A little more good style.</h2><p>New arrivals, thoughtful edits and occasional surprises. Only when we have something lovely to share.</p><form onSubmit={subscribe}><label className="sr-only" htmlFor="newsletter-email">Email address</label><input id="newsletter-email" type="email" required value={email} onChange={(event)=>setEmail(event.target.value)} placeholder="Your email address"/><button className="button button-dark" disabled={loading}>{loading ? 'Joining…' : 'Join us'}</button></form>{error && <span className="newsletter-error" role="alert">{error}</span>}{message && <span className="newsletter-success" role="status">{message} {unsubscribeUrl && <Link to={unsubscribeUrl.replace(/^.*\/newsletter\/unsubscribe/, '/newsletter/unsubscribe')}>Unsubscribe</Link>}</span>}</section>
}

function NewsletterUnsubscribe() {
  const [params] = useSearchParams()
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    const token = params.get('token')
    if (!token) {
      setError('This unsubscribe link is incomplete.')
      return
    }
    api.post('/newsletter/unsubscribe', { token })
      .then(({ data }) => setMessage(data.message))
      .catch((requestError) => setError(requestError.response?.data?.message || 'We could not process this unsubscribe link.'))
  }, [params])
  return <main className="info-page"><span className="eyebrow">EMAIL PREFERENCES</span><h1>{error ? 'We could not update your preferences.' : message ? 'You’re unsubscribed.' : 'Updating your preferences…'}</h1>{error && <p role="alert">{error}</p>}{message && <p role="status">{message}</p>}<Link className="text-link" to="/">Back to UNIQUE COLLECTION <ArrowRight size={16}/></Link></main>
}

function QrCampaignRedirect() {
  const { slug } = useParams()
  const navigate = useNavigate()
  const [error, setError] = useState('')
  useEffect(() => {
    let active = true
    api.get(`/qr/${encodeURIComponent(slug)}/visit`)
      .then(({ data }) => {
        if (!active) return
        if (typeof data.targetPath !== 'string' || !data.targetPath.startsWith('/') || data.targetPath.startsWith('//')) {
          setError('This QR campaign has an invalid destination.')
          return
        }
        navigate(data.targetPath, { replace: true })
      })
      .catch((requestError) => { if (active) setError(requestError.response?.data?.message || 'This QR campaign is unavailable.') })
    return () => { active = false }
  }, [slug, navigate])
  return <main className="info-page"><span className="eyebrow">UNIQUE COLLECTION</span><h1>{error ? 'Campaign unavailable' : 'Taking you to the collection…'}</h1>{error && <p role="alert">{error}</p>}{error && <Link className="text-link" to="/">Visit our storefront <ArrowRight size={16}/></Link>}</main>
}

function ProductGrid({ products, addToCart, wishlist, toggleWishlist }) {
  if (!products.length) return <p className="empty-note">We couldn't find anything here just yet.</p>
  return <div className="product-grid">{products.map((product) => <article className="product-card" key={product._id}>
    <div className="product-image"><Link to={productPath(product)}><img className="primary-product-image" src={imageUrl(product)} alt={product.name} loading="lazy" />{product.images?.[1] && <img className="secondary-product-image" src={imageUrl(product,1)} alt="" loading="lazy" />}</Link>{(product.badge || product.isBestSeller || product.isNewArrival) && <span className="product-badge">{product.badge || (product.isBestSeller ? 'BEST SELLER' : 'NEW ARRIVAL')}</span>}<button className={`wish-btn ${wishlist.includes(product._id) ? 'wish-active' : ''}`} onClick={() => toggleWishlist(product._id)} aria-label="Toggle wishlist"><Heart size={18} fill={wishlist.includes(product._id) ? 'currentColor' : 'none'} /></button>{(() => { const variant = product.stockByVariant?.find((item) => item.stock > 0); const inStock = product.stockByVariant?.length ? Boolean(variant) : product.stock > 0; return <button className="quick-add" disabled={!inStock} onClick={() => addToCart(product, variant ? { size: variant.size, color: variant.color, quantity: 1 } : undefined)}>{inStock ? <>Quick add <Plus size={15} /></> : 'Sold out'}</button> })()}</div>
    <div className="product-info"><Link to={productPath(product)} className="product-name">{product.name}</Link><span className="product-category">{product.category}</span>{product.colors?.length > 0 && <span className="product-colors">{product.colors.slice(0,3).join(' · ')}{product.colors.length > 3 ? ' +' : ''}</span>}<div className="product-prices"><b>{formatPrice(product.price)}</b>{product.originalPrice > product.price && <><del>{formatPrice(product.originalPrice)}</del><span>{getDiscount(product)}% OFF</span></>}</div></div>
  </article>)}</div>
}

function Shop({ products, addToCart, wishlist, toggleWishlist }) {
  const { category } = useParams()
  const [params, setParams] = useSearchParams()
  const [sort, setSort] = useState(params.get('sort') || 'featured')
  const [selectedCategory, setSelectedCategory] = useState(category ? decodeURIComponent(category) : 'All')
  const [filterOpen, setFilterOpen] = useState(false)
  const [maxPrice, setMaxPrice] = useState('')
  const [selectedSize, setSelectedSize] = useState('')
  const [selectedColor, setSelectedColor] = useState('')
  const [inStockOnly, setInStockOnly] = useState(false)
  const [discountOnly, setDiscountOnly] = useState(false)
  const [popularIds, setPopularIds] = useState([])
  const searchQuery = params.get('q') || ''
  const [remoteSearchProducts, setRemoteSearchProducts] = useState(null)
  const [searchError, setSearchError] = useState('')
  useEffect(() => { setSelectedCategory(category ? decodeURIComponent(category) : 'All') }, [category])
  useEffect(() => {
    const term = searchQuery.trim()
    if (!term) {
      setRemoteSearchProducts(null)
      setSearchError('')
      return
    }
    let active = true
    api.get('/products', { params: { q: term } })
      .then(({ data }) => { if (active) { setRemoteSearchProducts(data.products || []); setSearchError('') } })
      .catch((requestError) => { if (active) { setRemoteSearchProducts(null); setSearchError(requestError.response?.data?.message || 'Search is temporarily unavailable.') } })
    return () => { active = false }
  }, [searchQuery])
  useEffect(() => {
    if (sort === 'popular') api.get('/products/best-sellers').then(({ data }) => setPopularIds((data.products || []).map((product) => product._id))).catch(() => setPopularIds([]))
  }, [sort])
  const filtered = useMemo(() => {
    let list = (remoteSearchProducts || products).filter((p) => selectedCategory === 'All' || selectedCategory === 'Sale' || (selectedCategory === 'New Arrivals' ? p.isNewArrival || ['NEW', 'JUST IN', 'NEW ARRIVAL'].includes((p.badge || '').toUpperCase()) : p.category.toLowerCase() === selectedCategory.toLowerCase()))
    if (searchQuery) list = list.filter((product) => `${product.name} ${product.category} ${product.description}`.toLowerCase().includes(searchQuery.toLowerCase()))
    if (params.get('filter') === 'sale' || selectedCategory === 'Sale') list = list.filter((p) => p.originalPrice > p.price)
    if (maxPrice) list = list.filter((p) => p.price <= Number(maxPrice))
    if (selectedSize) list = list.filter((p) => p.sizes?.includes(selectedSize))
    if (selectedColor) list = list.filter((p) => p.colors?.includes(selectedColor))
    if (inStockOnly) list = list.filter((p) => p.stock > 0)
    if (discountOnly) list = list.filter((p) => p.originalPrice > p.price)
    if (sort === 'price-low') list = [...list].sort((a, b) => a.price - b.price)
    if (sort === 'price-high') list = [...list].sort((a, b) => b.price - a.price)
    if (sort === 'featured') list = [...list].sort((a, b) => Number(Boolean(b.featured)) - Number(Boolean(a.featured)))
    if (sort === 'newest' || selectedCategory === 'New Arrivals') list = [...list].sort((a, b) => new Date(b.createdAt || 0) - new Date(a.createdAt || 0))
    if (sort === 'popular' && popularIds.length) list = [...list].sort((a,b) => popularIds.indexOf(a._id) - popularIds.indexOf(b._id))
    return list
  }, [products, selectedCategory, sort, params, maxPrice, selectedSize, selectedColor, inStockOnly, discountOnly, popularIds, searchQuery, remoteSearchProducts])
  return <main className="shop-page"><div className="shop-banner"><span className="eyebrow">MADE FOR YOUR EVERYDAY</span><h1>Find your <em>feel-good.</em></h1><p>Thoughtfully chosen pieces for wherever the day takes you.</p></div><div className="shop-content">
    <div className="shop-topline"><span>{filtered.length} pieces to love</span><div className="shop-controls"><button className="filter-toggle" onClick={() => setFilterOpen(!filterOpen)}><SlidersHorizontal size={16} /> Filter</button><label>Sort by <select value={sort} onChange={(e) => setSort(e.target.value)}><option value="featured">Featured</option><option value="newest">Newest</option><option value="popular">Most loved</option><option value="price-low">Price: low to high</option><option value="price-high">Price: high to low</option></select></label></div></div>
    <div className="shop-layout">{filterOpen && <aside className="filter-sidebar"><h3>Categories</h3>{['All', ...categories].map((c) => <button key={c} className={selectedCategory === c ? 'filter-active' : ''} onClick={() => { setSelectedCategory(c); setParams(c === 'Sale' ? { filter: 'sale' } : {}) }}>{c}</button>)}<label className="catalog-filter-label">Maximum price (₹)<input type="number" min="0" value={maxPrice} onChange={(e)=>setMaxPrice(e.target.value)} placeholder="Any price"/></label><label className="catalog-filter-label">Size<select value={selectedSize} onChange={(e)=>setSelectedSize(e.target.value)}><option value="">All sizes</option>{[...new Set(products.flatMap((p)=>p.sizes || []))].sort().map((size)=><option key={size}>{size}</option>)}</select></label><label className="catalog-filter-label">Colour<select value={selectedColor} onChange={(e)=>setSelectedColor(e.target.value)}><option value="">All colours</option>{[...new Set(products.flatMap((p)=>p.colors || []))].sort().map((color)=><option key={color}>{color}</option>)}</select></label><label className="catalog-check"><input type="checkbox" checked={inStockOnly} onChange={(e)=>setInStockOnly(e.target.checked)}/>In stock</label><label className="catalog-check"><input type="checkbox" checked={discountOnly} onChange={(e)=>setDiscountOnly(e.target.checked)}/>On offer</label></aside>}<div className="shop-products"><ProductGrid products={filtered} addToCart={addToCart} wishlist={wishlist} toggleWishlist={toggleWishlist} /></div></div>
  </div></main>
}

function DeliveryEstimate({ label }) {
  return <p className="delivery-estimate"><Truck size={16} aria-hidden="true" /><span><b>{label}:</b> 2–3 Days</span></p>
}

function ProductDetail({ products, addToCart, wishlist, toggleWishlist }) {
  const { id } = useParams()
  const navigate = useNavigate()
  const { user } = useAuth()
  const product = products.find((item) => item._id === id || productSlug(item) === id) || initialProducts.find((item) => item._id === id || productSlug(item) === id)
  const [size, setSize] = useState('')
  const [color, setColor] = useState('')
  const [quantity, setQuantity] = useState(1)
  const [imageIndex, setImageIndex] = useState(0)
  const [recommendations, setRecommendations] = useState([])
  const [reviews, setReviews] = useState([])
  const [recommendationError, setRecommendationError] = useState('')
  const [myReviews, setMyReviews] = useState([])
  const [reviewOrders, setReviewOrders] = useState([])
  const [averageRating, setAverageRating] = useState(0)
  const [reviewCount, setReviewCount] = useState(0)
  const [reviewRating, setReviewRating] = useState(5)
  const [reviewOrderId, setReviewOrderId] = useState('')
  const [reviewTitle, setReviewTitle] = useState('')
  const [reviewBody, setReviewBody] = useState('')
  const [reviewError, setReviewError] = useState('')
  const [reviewMessage, setReviewMessage] = useState('')
  const [reviewLoading, setReviewLoading] = useState(false)
  const [sizeGuides, setSizeGuides] = useState([])
  const [sizeGuideOpen, setSizeGuideOpen] = useState(false)
  const [sizeGuideError, setSizeGuideError] = useState('')
  const recentlyViewed = useRecentlyViewed(products, product?._id || '')
  const persistedProduct = Boolean(product?._id && /^[a-f\d]{24}$/i.test(product._id))
  const ownReviewedOrders = new Set(myReviews.map((review) => String(review.order)))
  const availableReviewOrders = reviewOrders.filter((order) => order.status === 'delivered' && order.items?.some((item) => String(item.product) === String(product?._id)) && !ownReviewedOrders.has(String(order._id)))
  const relatedProducts = recommendations.length
    ? recommendations
    : products.filter((item) => item._id !== product?._id && item.category === product?.category).slice(0, 8)

  useEffect(() => {
    if (!persistedProduct) return
    let active = true
    setReviews([])
    setRecommendations([])
    setAverageRating(0)
    setReviewCount(0)
    setReviewError('')
    setReviewMessage('')
    setRecommendationError('')
    api.get(`/products/${product._id}/reviews`)
      .then(({ data }) => {
        if (!active) return
        setReviews(data.reviews || [])
        setAverageRating(data.averageRating || 0)
        setReviewCount(data.reviewCount || 0)
      })
      .catch((requestError) => { if (active) setReviewError(requestError.response?.data?.message || 'Reviews could not be loaded.') })
    api.get(`/products/${product._id}/recommendations`)
      .then(({ data }) => { if (active) setRecommendations(data.products || []) })
      .catch((requestError) => { if (active) setRecommendationError(requestError.response?.data?.message || 'Recommendations could not be loaded.') })
    return () => { active = false }
  }, [product?._id, persistedProduct])

  useEffect(() => {
    setSize('')
    setColor('')
    setQuantity(1)
    setImageIndex(0)
    if (!user || !persistedProduct) {
      setReviewOrders([])
      setMyReviews([])
      return
    }
    setReviewOrders([])
    setMyReviews([])
    let active = true
    Promise.all([api.get('/orders/mine'), api.get('/reviews/mine', { params: { product: product._id } })])
      .then(([orderResponse, reviewResponse]) => {
        if (!active) return
        setReviewOrders(orderResponse.data.orders || [])
        setMyReviews(reviewResponse.data.reviews || [])
      })
      .catch((requestError) => { if (active) setReviewError(requestError.response?.data?.message || 'Your verified orders could not be loaded.') })
    return () => { active = false }
  }, [user?._id, product?._id, persistedProduct])

  if (!product) return <div className="not-found"><h2>That piece has moved on.</h2><Link className="button button-dark" to="/shop">Explore the collection</Link></div>
  const images = product.images?.length ? product.images : [product.image]
  const variant = product.stockByVariant?.find((entry) => entry.size === size && entry.color === color)
  const availableStock = product.stockByVariant?.length ? (size && color ? variant?.stock || 0 : product.stock) : product.stock
  const chooseAdd = (goToCart = false) => {
    if (!size) return window.alert('Please select a size to continue.')
    if (!color) return window.alert('Please select a colour to continue.')
    if (quantity > availableStock) return window.alert(`Only ${availableStock} of this size and colour are available.`)
    addToCart(product, { size, color, quantity })
    if (goToCart) navigate('/checkout')
  }
  const loadSizeGuide = async () => {
    setSizeGuideOpen(true)
    if (sizeGuides.length) return
    setSizeGuideError('')
    try {
      const { data } = await api.get('/size-guides')
      setSizeGuides(data.guides || [])
    } catch (requestError) { setSizeGuideError(requestError.response?.data?.message || 'Size guides could not be loaded.') }
  }
  const submitReview = async (event) => {
    event.preventDefault()
    setReviewError(''); setReviewMessage(''); setReviewLoading(true)
    try {
      const { data } = await api.post(`/products/${product._id}/reviews`, { orderId: reviewOrderId, rating: reviewRating, title: reviewTitle, body: reviewBody })
      setMyReviews((previous) => [...previous, data.review])
      setReviewTitle(''); setReviewBody('')
      setReviewMessage('Thank you. Your verified-purchase review is awaiting moderation.')
    } catch (requestError) { setReviewError(requestError.response?.data?.message || 'Could not submit your review.') }
    finally { setReviewLoading(false) }
  }
  const sizeGuide = sizeGuides.find((guide) => guide.category.toLowerCase() === product.category.toLowerCase())
  return <main className="detail-page">
    <div className="breadcrumbs"><Link to="/">Home</Link><span>/</span><Link to="/shop">Shop</Link><span>/</span>{product.name}</div>
    <div className="detail-layout">
      <div className="detail-gallery"><div className="detail-main-image"><img src={images[imageIndex]} alt={product.name} /></div><div className="detail-thumbs">{images.map((image, index) => <button key={image} className={index === imageIndex ? 'thumb-selected' : ''} onClick={() => setImageIndex(index)}><img src={image} alt={`${product.name} view ${index + 1}`} /></button>)}</div></div>
      <div className="detail-info">
        <span className="eyebrow">{product.category}</span><h1>{product.name}</h1>
        <div className="detail-prices"><b>{formatPrice(product.price)}</b>{product.originalPrice > product.price && <><del>{formatPrice(product.originalPrice)}</del><span>{getDiscount(product)}% OFF</span></>}</div>
        {reviewCount > 0 && <p className="product-rating">★ {averageRating.toFixed(1)} · {reviewCount} verified review{reviewCount === 1 ? '' : 's'}</p>}
        <p className="tax-note">Inclusive of all taxes</p><p className="detail-description">{product.description}</p>
        <div className="selector"><div className="selector-heading"><b>Choose size</b><button onClick={loadSizeGuide}>Size guide</button></div><div className="size-options">{(product.sizes || ['S', 'M', 'L', 'XL', 'XXL']).map((item) => <button key={item} className={size === item ? 'option-selected' : ''} onClick={() => setSize(item)}>{item}</button>)}</div></div>
        <div className="selector"><div className="selector-heading"><b>Choose colour</b><span>{color}</span></div><div className="color-options">{(product.colors || ['Default']).map((item, index) => <button key={item} className={color === item ? 'color-selected' : ''} onClick={() => setColor(item)}><i style={{ background: ['#b2b59b', '#e7dfd1', '#383b39', '#c07e65'][index % 4] }} />{item}</button>)}</div></div>
        <div className="stock-status"><span className="stock-dot"></span>{availableStock > 0 ? `In stock — ${availableStock} ${size && color ? 'in this option' : 'pieces'} available` : 'Currently out of stock in this option'}</div>
        <DeliveryEstimate label="Estimated Delivery" />
        <div className="purchase-row"><div className="quantity-picker"><button onClick={() => setQuantity(Math.max(1, quantity - 1))}><Minus size={15} /></button><span>{quantity}</span><button onClick={() => setQuantity(Math.min(availableStock || 1, quantity + 1))}><Plus size={15} /></button></div><button disabled={!availableStock} className="button button-dark add-detail" onClick={() => chooseAdd()}>Add to bag <ShoppingBag size={17} /></button><button className={`detail-wish ${wishlist.includes(product._id) ? 'wish-active' : ''}`} onClick={() => toggleWishlist(product._id)} aria-label="Wishlist"><Heart fill={wishlist.includes(product._id) ? 'currentColor' : 'none'} /></button></div>
        <button disabled={!availableStock} className="button button-outline buy-now" onClick={() => chooseAdd(true)}>Buy now</button>
        <button className="whatsapp-inquiry" onClick={() => whatsapp(`Hi UNIQUE COLLECTION! I’m interested in ${product.name} (${formatPrice(product.price)}). Size: ${size || 'please advise'}; Colour: ${color || 'please advise'}. Product: ${window.location.href}`)}>Ask about this on WhatsApp <ArrowUpRight size={16} /></button>
        <div className="detail-perks"><div><Truck size={18} /><span>Delivery across India</span></div><div><Check size={18} /><span>Easy exchange support</span></div></div>
      </div>
    </div>
    <section className="product-reviews">
      <div className="product-reviews-heading"><div><span className="eyebrow">VERIFIED PURCHASES</span><h2>Customer reviews</h2></div>{reviewCount > 0 && <b>★ {averageRating.toFixed(1)} / 5 · {reviewCount} reviews</b>}</div>
      {reviewError && <p className="form-error" role="alert">{reviewError}</p>}
      {reviews.length ? <div className="product-review-list">{reviews.map((review) => <article key={review._id}><div><b>{review.user?.name || 'Customer'}</b><span>{'★'.repeat(review.rating)}{'☆'.repeat(5 - review.rating)} · Verified purchase</span></div>{review.title && <strong>{review.title}</strong>}<p>{review.body}</p><small>{new Date(review.createdAt).toLocaleDateString('en-IN')}</small></article>)}</div> : <p className="empty-note">No approved reviews yet. Be the first verified customer to share your experience.</p>}
      {user && availableReviewOrders.length > 0 && <form className="product-review-form" onSubmit={submitReview}>
        <h3>Review this item</h3><label>Delivered order<select required value={reviewOrderId} onChange={(event) => setReviewOrderId(event.target.value)}><option value="">Choose an order</option>{availableReviewOrders.map((order) => <option value={order._id} key={order._id}>{order.orderNumber}</option>)}</select></label>
        <label>Rating<select value={reviewRating} onChange={(event) => setReviewRating(Number(event.target.value))}><option value="5">5 — Excellent</option><option value="4">4 — Great</option><option value="3">3 — Good</option><option value="2">2 — Fair</option><option value="1">1 — Poor</option></select></label>
        <label>Title (optional)<input maxLength="100" value={reviewTitle} onChange={(event) => setReviewTitle(event.target.value)} /></label>
        <label>Your review<textarea required minLength="5" maxLength="2000" value={reviewBody} onChange={(event) => setReviewBody(event.target.value)} /></label>
        <button className="button button-dark" disabled={reviewLoading}>{reviewLoading ? 'Submitting…' : 'Submit verified review'}</button>
      </form>}
        {reviewMessage && <p className="dashboard-success" role="status">{reviewMessage}</p>}
        {user && availableReviewOrders.length === 0 && <p className="empty-note">Reviews are available after delivery, once per product per order.</p>}
      {!user && <p className="empty-note"><Link to="/login">Sign in</Link> after delivery to write a verified-purchase review.</p>}
    </section>
    <section className="section-pad products-section related"><SectionHeading eyebrow="MORE TO LOVE" title="You might like these" link="/shop" linkText="View everything" /><ProductGrid products={relatedProducts.slice(0, 4)} addToCart={addToCart} wishlist={wishlist} toggleWishlist={toggleWishlist} />{recommendationError && <p className="empty-note">{recommendationError}</p>}</section>
    {recentlyViewed.filter((item) => item._id !== product._id).length > 0 && <section className="section-pad products-section"><SectionHeading eyebrow="PICK UP WHERE YOU LEFT OFF" title="Recently viewed" link="/shop" linkText="Browse all" /><ProductGrid products={recentlyViewed.filter((item) => item._id !== product._id).slice(0, 4)} addToCart={addToCart} wishlist={wishlist} toggleWishlist={toggleWishlist} /></section>}
    {sizeGuideOpen && <div className="whatsapp-order-overlay"><section className="size-guide-dialog" role="dialog" aria-modal="true" aria-labelledby="size-guide-title"><button type="button" className="whatsapp-dialog-close" onClick={() => setSizeGuideOpen(false)} aria-label="Close size guide">×</button><span className="eyebrow">FIT & MEASUREMENTS</span><h2 id="size-guide-title">{product.category} size guide</h2>{sizeGuideError ? <p className="form-error">{sizeGuideError}</p> : sizeGuide ? <div className="size-guide-table"><div><b>Size</b><b>Chest cm</b><b>Waist cm</b><b>Hip cm</b><b>Height cm</b></div>{sizeGuide.measurements.map((row) => <div key={row.size}><span>{row.size}</span><span>{row.chestCm}</span><span>{row.waistCm}</span><span>{row.hipCm}</span><span>{row.heightCm}</span></div>)}</div> : <p>No size guide has been published for this category yet. Please contact us for fit advice.</p>}</section></div>}
  </main>
}

function Cart({ cart, products, changeCart, updateCartOption, removeCart, setCart }) {
  const { user } = useAuth()
  const [showWhatsappForm, setShowWhatsappForm] = useState(false)
  const [whatsappLoading, setWhatsappLoading] = useState(false)
  const [whatsappError, setWhatsappError] = useState('')
  const [whatsappOrder, setWhatsappOrder] = useState(null)
  const [deliveryPolicy, setDeliveryPolicy] = useState(null)
  const [deliveryPolicyError, setDeliveryPolicyError] = useState('')
  const [customer, setCustomer] = useState({ name: '', mobile: '', whatsapp: '', address: '', city: '', state: '', pincode: '', notes: '' })
  const cartFingerprint = JSON.stringify(cart.map(({ productId, quantity, size, color }) => ({ productId, quantity, size, color })))
  const [whatsappIdempotencyKey, setWhatsappIdempotencyKey] = useState(() => getSessionRequestKey('uc-whatsapp-idempotency', cartFingerprint))
  const subtotal = cart.reduce((sum, item) => sum + item.price * item.quantity, 0)
  useEffect(() => {
    api.get('/delivery-policy')
      .then(({ data }) => { setDeliveryPolicy(data.policy); setDeliveryPolicyError('') })
      .catch((requestError) => setDeliveryPolicyError(requestError.response?.data?.message || 'Delivery charges could not be loaded.'))
  }, [])
  useEffect(() => {
    if (cart.length) setWhatsappIdempotencyKey(getSessionRequestKey('uc-whatsapp-idempotency', cartFingerprint))
  }, [cartFingerprint])
  useEffect(() => {
    if (!user) return
    const address = user.addresses?.find((item) => item.isDefault) || user.addresses?.[0]
    setCustomer((current) => ({
      ...current,
      name: current.name || address?.fullName || user.name || '',
      mobile: current.mobile || address?.mobile || user.mobile || '',
      whatsapp: current.whatsapp || address?.mobile || user.mobile || '',
      address: current.address || (address ? [address.house, address.street, address.area].filter(Boolean).join(', ') : ''),
      city: current.city || address?.city || '',
      state: current.state || address?.state || '',
      pincode: current.pincode || address?.pincode || '',
    }))
  }, [user])
  const submitWhatsappOrder = async (event) => {
    event.preventDefault()
    if (!waNumber) return setWhatsappError('WhatsApp contact is not configured. Please contact the shop directly.')
    setWhatsappError('')
    setWhatsappLoading(true)
    const chatWindow = window.open('about:blank', '_blank')
    let order
    try {
      const { data } = await api.post('/orders/whatsapp', {
        customer,
        items: cart.map(({ productId, quantity, size, color }) => ({ product: productId, quantity, size, color })),
        idempotencyKey: whatsappIdempotencyKey,
      })
      order = data.order
    } catch (error) {
      if (chatWindow) chatWindow.close()
      setWhatsappError(error.response?.data?.message || 'We could not save your order. Please try again.')
      setWhatsappLoading(false)
      return
    }
    const message = `Hello UNIQUE COLLECTION! I placed order ${order.orderNumber}.\n${order.items.map((item) => `• ${item.name} — ${item.quantity} × ${formatPrice(item.price)} | Size ${item.size} | ${item.color}`).join('\n')}\n\nSubtotal: ${formatPrice(order.subtotal)}\nDelivery: ${formatPrice(order.deliveryCharges)}\nTotal: ${formatPrice(order.total)}\nStatus: PENDING`
    const link = whatsappUrl(waNumber, message)
    setCart([])
    sessionStorage.removeItem('uc-whatsapp-idempotency')
    let opened = Boolean(chatWindow)
    if (chatWindow) {
      try {
        chatWindow.opener = null
        chatWindow.location.href = link
      } catch {
        opened = false
      }
    }
    setShowWhatsappForm(false)
    setWhatsappOrder({ orderNumber: order.orderNumber, link, opened })
    setWhatsappLoading(false)
  }
  const estimatedDelivery = deliveryPolicy
    ? deliveryPolicy.freeDeliveryThreshold > 0 && subtotal >= deliveryPolicy.freeDeliveryThreshold ? 0 : deliveryPolicy.standardCharge
    : null
  const estimatedTotal = subtotal + (estimatedDelivery || 0)
  return <main className="cart-page"><div className="page-title"><span className="eyebrow">YOUR EDIT</span><h1>Your bag <span>({cart.reduce((n, i) => n + i.quantity, 0)})</span></h1></div>{!cart.length && !whatsappOrder ? <div className="empty-state"><ShoppingBag size={36} /><h2>It's a little empty here.</h2><p>Find something that feels like you.</p><Link to="/shop" className="button button-dark">Explore the collection</Link></div> : whatsappOrder ? <div className="whatsapp-order-success"><span className="eyebrow">ORDER SAVED · PENDING APPROVAL</span><h2>Thank you for your order.</h2><p>Order ID <b>{whatsappOrder.orderNumber}</b> is now recorded. {whatsappOrder.opened ? 'WhatsApp has opened with your order details; press Send there to message the shop.' : 'Your browser blocked the WhatsApp pop-up. Use the button below to open your pre-filled message.'}</p><a className="button button-dark" href={whatsappOrder.link} target="_blank" rel="noreferrer">Open WhatsApp message <ArrowUpRight size={16} /></a><Link to={`/order-confirmation/${whatsappOrder.orderNumber}`} className="text-link">Track this order <ArrowRight size={16} /></Link></div> : <div className="cart-layout"><div className="cart-items">{cart.map((item) => { const product = products.find((entry) => entry._id === item.productId); const path = product ? productPath(product) : `/product/${item.productId}`; return <div className="cart-item" key={item.key}><Link to={path}><img src={item.image} alt={item.name} /></Link><div className="cart-item-info"><Link to={path} className="cart-item-name">{item.name}</Link><div className="cart-options"><label>Size<select value={item.size} onChange={(e) => updateCartOption(item.key, 'size', e.target.value)}>{(product?.sizes || [item.size]).map((size) => <option key={size}>{size}</option>)}</select></label><label>Colour<select value={item.color} onChange={(e) => updateCartOption(item.key, 'color', e.target.value)}>{(product?.colors || [item.color]).map((color) => <option key={color}>{color}</option>)}</select></label></div><b>{formatPrice(item.price)}</b><div className="cart-quantity"><button onClick={() => changeCart(item.key, -1)} aria-label="Decrease quantity"><Minus size={13} /></button><span>{item.quantity}</span><button onClick={() => changeCart(item.key, 1)} aria-label="Increase quantity"><Plus size={13} /></button><button className="remove-item" onClick={() => removeCart(item.key)}>Remove</button></div></div><b className="cart-line-price">{formatPrice(item.price * item.quantity)}</b></div> })}</div><aside className="order-summary"><h2>Order summary</h2><DeliveryEstimate label="Expected Delivery" /><div><span>Subtotal</span><b>{formatPrice(subtotal)}</b></div><div><span>Delivery</span><b>{estimatedDelivery === null ? 'Checking…' : estimatedDelivery === 0 ? 'FREE' : formatPrice(estimatedDelivery)}</b></div>{deliveryPolicy?.freeDeliveryThreshold > 0 && <p>Free delivery on orders of {formatPrice(deliveryPolicy.freeDeliveryThreshold)} or more.</p>}{deliveryPolicyError && <p className="form-error" role="alert">{deliveryPolicyError}</p>}<div className="summary-total"><b>Estimated total</b><strong>{formatPrice(estimatedTotal)}</strong></div><p>Final delivery charges are confirmed at checkout using current product prices.</p><Link to="/checkout" className="button button-dark checkout-button">Continue to checkout <ArrowRight size={17} /></Link><button className="whatsapp-order" onClick={() => { setWhatsappError(''); setWhatsappOrder(null); setShowWhatsappForm(true) }}>Order on WhatsApp <ArrowUpRight size={16} /></button><Link to="/shop" className="continue-shopping"><ArrowLeft size={15} /> Continue shopping</Link></aside></div>}
    {showWhatsappForm && <div className="whatsapp-order-overlay"><section className="whatsapp-order-dialog" role="dialog" aria-modal="true" aria-labelledby="whatsapp-order-title"><button type="button" className="whatsapp-dialog-close" onClick={() => setShowWhatsappForm(false)} aria-label="Close">×</button><span className="eyebrow">WHATSAPP ORDER</span><h2 id="whatsapp-order-title">Where should we deliver?</h2><p>Your order is saved in our system before WhatsApp opens. We'll confirm it after reviewing availability.</p><form className="whatsapp-order-form" onSubmit={submitWhatsappOrder}><label>Full name<input required minLength="2" maxLength="100" value={customer.name} onChange={(event) => setCustomer({ ...customer, name: event.target.value })} /></label><label>Mobile number<input required pattern="[0-9+ ()-]{10,16}" value={customer.mobile} onChange={(event) => setCustomer({ ...customer, mobile: event.target.value })} /></label><label>WhatsApp number<input required pattern="[0-9+ ()-]{10,16}" value={customer.whatsapp} onChange={(event) => setCustomer({ ...customer, whatsapp: event.target.value })} /></label><label className="wide">Delivery address<input required minLength="8" maxLength="500" value={customer.address} onChange={(event) => setCustomer({ ...customer, address: event.target.value })} /></label><label>City<input required minLength="2" value={customer.city} onChange={(event) => setCustomer({ ...customer, city: event.target.value })} /></label><label>State<input required minLength="2" value={customer.state} onChange={(event) => setCustomer({ ...customer, state: event.target.value })} /></label><label>PIN code<input required pattern="[0-9]{6}" value={customer.pincode} onChange={(event) => setCustomer({ ...customer, pincode: event.target.value })} /></label><label className="wide">Order notes (optional)<textarea maxLength="1000" rows="2" value={customer.notes} onChange={(event) => setCustomer({ ...customer, notes: event.target.value })} /></label>{whatsappError && <p className="form-error wide" role="alert">{whatsappError}</p>}<button className="button button-dark wide" disabled={whatsappLoading}>{whatsappLoading ? 'Saving order…' : 'Save order & open WhatsApp'} <ArrowUpRight size={16} /></button></form></section></div>}
  </main>
}

function Checkout({ cart, setCart }) {
  const { user } = useAuth()
  const navigate = useNavigate()
  const [loading, setLoading] = useState(false)
  const [error, setError] = useState('')
  const [paymentMethod, setPaymentMethod] = useState('cod')
  const [couponCode, setCouponCode] = useState('')
  const [coupon, setCoupon] = useState(null)
  const [couponError, setCouponError] = useState('')
  const [couponLoading, setCouponLoading] = useState(false)
  const [quote, setQuote] = useState(null)
  const [quoteError, setQuoteError] = useState('')
  const [quoteLoading, setQuoteLoading] = useState(true)
  const cartFingerprint = JSON.stringify(cart.map(({ productId, quantity, size, color }) => ({ productId, quantity, size, color })))
  const [idempotencyKey, setIdempotencyKey] = useState(() => getSessionRequestKey('uc-checkout-idempotency', cartFingerprint))
  const [form, setForm] = useState({ name: '', mobile: '', whatsapp: '', address: '', city: '', state: '', pincode: '', notes: '' })
  const [selectedAddressId, setSelectedAddressId] = useState('')
  useEffect(() => {
    if (cart.length) setIdempotencyKey(getSessionRequestKey('uc-checkout-idempotency', cartFingerprint))
  }, [cartFingerprint])
  useEffect(() => {
    let active = true
    setQuote(null)
    setQuoteError('')
    setQuoteLoading(true)
    api.post('/checkout/quote', {
      items: cart.map(({ productId, quantity, size, color }) => ({ product: productId, quantity, size, color })),
      couponCode: coupon?.coupon?.code || '',
    })
      .then(({ data }) => { if (active) setQuote(data) })
      .catch((requestError) => { if (active) setQuoteError(requestError.response?.data?.message || 'Your checkout total could not be calculated.') })
      .finally(() => { if (active) setQuoteLoading(false) })
    return () => { active = false }
  }, [cart, coupon?.coupon?.code])
  const subtotal = quote?.subtotal ?? 0
  const total = quote?.total ?? 0
  useEffect(() => {
    const address = user?.addresses?.find((item) => item.isDefault) || user?.addresses?.[0]
    if (!address) return
    setSelectedAddressId(address._id)
    setForm((value) => ({
      ...value,
      name: address.fullName,
      mobile: address.mobile,
      whatsapp: address.mobile,
      address: [address.house, address.street, address.area].filter(Boolean).join(', '),
      city: address.city,
      state: address.state,
      pincode: address.pincode,
    }))
  }, [user])
  const selectAddress = (id) => {
    setSelectedAddressId(id)
    const address = user?.addresses?.find((item) => item._id === id)
    if (!address) return
    setForm((value) => ({
      ...value,
      name: address.fullName,
      mobile: address.mobile,
      whatsapp: address.mobile,
      address: [address.house, address.street, address.area].filter(Boolean).join(', '),
      city: address.city,
      state: address.state,
      pincode: address.pincode,
    }))
  }
  const update = (e) => setForm((value) => ({ ...value, [e.target.name]: e.target.value }))
  const applyCoupon = async () => {
    setCouponError('')
    setCouponLoading(true)
    try {
      const { data } = await api.post('/coupons/validate', {
        code: couponCode,
        items: cart.map(({ productId, quantity, size, color }) => ({ product: productId, quantity, size, color })),
      })
      setCoupon(data)
      setCouponCode(data.coupon.code)
    } catch (requestError) {
      setCoupon(null)
      setCouponError(requestError.response?.data?.message || 'This coupon could not be applied.')
    } finally {
      setCouponLoading(false)
    }
  }
  const submit = async (e) => {
    e.preventDefault()
    if (!cart.length) return setError('Your bag is empty.')
    setError(''); setLoading(true)
    try {
      const { data } = await api.post('/orders', { customer: form, items: cart.map(({ productId, quantity, size, color }) => ({ product: productId, quantity, size, color })), paymentMethod, couponCode: coupon?.coupon?.code || '', idempotencyKey })
      if (paymentMethod === 'razorpay') {
        if (data.order.paymentStatus === 'paid' || data.order.paymentStatus === 'refunded') {
          setCart([])
          sessionStorage.removeItem('uc-checkout-idempotency')
          navigate(`/order-confirmation/${data.order.orderNumber}`)
          return
        }
        if (!window.Razorpay) throw new Error('Online payment is unavailable right now. Please choose COD or WhatsApp.')
        const { data: payment } = await api.post('/payments/razorpay/order', { orderId: data.order._id })
        const razorpay = new window.Razorpay({ key: payment.keyId, amount: payment.amount, currency: payment.currency, name: 'UNIQUE COLLECTION', description: `Order ${data.order.orderNumber}`, order_id: payment.razorpayOrderId, handler: async (response) => {
          try { await api.post('/payments/razorpay/verify', { ...response, orderId: data.order._id }); setCart([]); sessionStorage.removeItem('uc-checkout-idempotency'); navigate(`/order-confirmation/${data.order.orderNumber}`) } catch (verificationError) { setError(verificationError.response?.data?.message || 'Payment verification failed. Your payment has not been marked successful. Contact support with your order ID.') }
        }, modal: { ondismiss: () => setError('Payment was not completed. Your order is still pending payment.') } })
        razorpay.open()
      } else {
        setCart([])
        sessionStorage.removeItem('uc-checkout-idempotency')
        navigate(`/order-confirmation/${data.order.orderNumber}${paymentMethod === 'upi' ? `?payment=upi&amount=${data.order.total}` : ''}`)
      }
    } catch (err) { setError(err.response?.data?.message || err.message || 'We could not place your order. Please try again.') }
    finally { setLoading(false) }
  }
  if (!cart.length) return <main className="empty-state page-empty"><h2>Your bag is waiting for something lovely.</h2><Link className="button button-dark" to="/shop">Continue shopping</Link></main>
  return <main className="checkout-page">
    <div className="page-title"><span className="eyebrow">ALMOST YOURS</span><h1>Checkout</h1></div>
    <form className="checkout-layout" onSubmit={submit}>
      <div className="checkout-form">
        <section className="form-section">
          <h2>Delivery details</h2><p>Where should we send your new favourites?</p>
          <div className="form-grid">
            {user?.addresses?.length > 0 && <label className="wide">Use a saved address<select value={selectedAddressId} onChange={(event) => selectAddress(event.target.value)}><option value="">Enter a new address</option>{user.addresses.map((address) => <option key={address._id} value={address._id}>{address.label} · {address.city}{address.isDefault ? ' (Default)' : ''}</option>)}</select></label>}
            <label className="wide">Full name<input name="name" required value={form.name} onChange={update} autoComplete="name" /></label>
            <label>Mobile number<input name="mobile" required pattern="[0-9+ \(\)\-]{10,16}" value={form.mobile} onChange={update} autoComplete="tel" /></label>
            <label>WhatsApp number<input name="whatsapp" required pattern="[0-9+ \(\)\-]{10,16}" value={form.whatsapp} onChange={update} /></label>
            <label className="wide">Complete delivery address<textarea name="address" required rows="3" value={form.address} onChange={update} autoComplete="street-address" /></label>
            <label>City<input name="city" required value={form.city} onChange={update} autoComplete="address-level2" /></label>
            <label>State<input name="state" required value={form.state} onChange={update} autoComplete="address-level1" /></label>
            <label>PIN code<input name="pincode" required inputMode="numeric" maxLength="6" pattern="[0-9]{6}" value={form.pincode} onChange={update} autoComplete="postal-code" /></label>
            <label className="wide">Order notes <span className="optional">(optional)</span><textarea name="notes" rows="2" value={form.notes} onChange={update} /></label>
          </div>
        </section>
        <section className="form-section">
          <h2>Payment method</h2>
          <div className="payment-options">
            <label className={paymentMethod === 'cod' ? 'payment-selected' : ''}><input type="radio" name="payment" value="cod" checked={paymentMethod === 'cod'} onChange={() => setPaymentMethod('cod')} /><span><b>Cash on delivery</b><small>Pay when your order arrives</small></span><span className="radio-dot"></span></label>
            <label className={paymentMethod === 'razorpay' ? 'payment-selected' : ''}><input type="radio" name="payment" value="razorpay" checked={paymentMethod === 'razorpay'} onChange={() => setPaymentMethod('razorpay')} /><span><b>Pay online</b><small>Secure payment powered by Razorpay</small></span><span className="radio-dot"></span></label>
            <label className={paymentMethod === 'upi' ? 'payment-selected' : ''}><input type="radio" name="payment" value="upi" checked={paymentMethod === 'upi'} onChange={() => setPaymentMethod('upi')} /><span><b>UPI / pay with the shop</b><small>We'll share payment details on WhatsApp</small></span><span className="radio-dot"></span></label>
          </div>
        </section>
      </div>
      <aside className="order-summary checkout-summary">
        <h2>Your order</h2>
        <DeliveryEstimate label="Expected Delivery" />
        {cart.map((item) => <div className="checkout-product" key={item.key}><img src={item.image} alt="" /><span>{item.name}<small>Size {item.size} · {item.color} · Qty {item.quantity}</small></span><b>{formatPrice(item.price * item.quantity)}</b></div>)}
        <div className="coupon-entry">
          <label htmlFor="checkout-coupon">Coupon code</label>
          <div><input id="checkout-coupon" value={couponCode} onChange={(event) => setCouponCode(event.target.value.toUpperCase())} placeholder="Enter code" disabled={Boolean(coupon)} /><button type="button" className="button button-outline" disabled={couponLoading || !couponCode.trim()} onClick={applyCoupon}>{couponLoading ? 'Checking…' : coupon ? 'Applied' : 'Apply'}</button></div>
          {coupon && <p className="coupon-success">{coupon.coupon.code} applied · You save {formatPrice(coupon.discount)} <button type="button" onClick={() => { setCoupon(null); setCouponCode('') }}>Remove</button></p>}
          {couponError && <p className="form-error" role="alert">{couponError}</p>}
        </div>
        <div className="order-summary-lines">
          <span>Subtotal <b>{quoteLoading ? 'Calculating…' : formatPrice(subtotal)}</b></span>
          {coupon && <span>Discount <b>−{formatPrice(quote?.discount ?? coupon.discount)}</b></span>}
          <span>Delivery <b>{quoteLoading ? 'Calculating…' : quote?.deliveryCharges === 0 ? 'FREE' : formatPrice(quote?.deliveryCharges || 0)}</b></span>
        </div>
          {quote?.deliveryPolicy?.freeDeliveryThreshold > 0 && <p className="delivery-policy-note">{quote.deliveryPolicy.policyText || `Free delivery on orders of ${formatPrice(quote.deliveryPolicy.freeDeliveryThreshold)} or more.`}</p>}
          {quoteError && <p className="form-error" role="alert">{quoteError}</p>}
        <div className="summary-total"><b>Total</b><strong>{formatPrice(total)}</strong></div>
        {error && <p className="form-error" role="alert">{error}</p>}
        <button className="button button-dark checkout-button" disabled={loading || quoteLoading || !quote}>{loading ? 'Placing your order…' : quoteLoading ? 'Calculating total…' : paymentMethod === 'razorpay' ? 'Continue to secure payment' : 'Place your order'} <ArrowRight size={17} /></button>
        <p className="secure-note">Your details are used only to fulfil your order.</p>
      </aside>
    </form>
  </main>
}

function OrderConfirmation() {
  const { id } = useParams()
  const [params] = useSearchParams()
  const [order, setOrder] = useState(null)
  const [error, setError] = useState('')
  useEffect(() => { api.get(`/orders/number/${id}`).then(({ data }) => setOrder(data.order)).catch((e) => setError(e.response?.data?.message || 'We could not confirm this order. Please contact the shop with your order number.')) }, [id])
  if (!order && !error) return <main className="confirmation"><span className="eyebrow">CHECKING YOUR ORDER</span><p>One moment while we confirm the order details…</p></main>
  if (error) return <main className="confirmation"><span className="eyebrow">ORDER NOT CONFIRMED</span><h1>We couldn't find<br /><em>that order.</em></h1><p>{error}</p><div className="order-number">ORDER NUMBER <b>{id}</b></div><Link to="/shop" className="text-link">Back to the collection <ArrowRight size={16} /></Link></main>
  const isPaid = order.paymentStatus === 'paid'
  const isRejected = order.status === 'rejected'
  const isCancelled = order.status === 'cancelled'
  const isDelivered = order.status === 'delivered'
  const isInProgress = ['confirmed', 'processing', 'shipped', 'out_for_delivery'].includes(order.status)
  const statusMessage = isRejected
    ? 'This order was rejected. See the reason below or contact us for help.'
    : isCancelled
      ? 'This order was cancelled.'
      : isPaid
        ? `Your payment is verified. Order status: ${orderStatusLabel(order.status)}.`
        : order.paymentMethod === 'upi'
          ? `Your order is saved and ${orderStatusLabel(order.status).toLowerCase()}. Contact us to get UPI payment details.`
          : `Your order is saved and ${orderStatusLabel(order.status).toLowerCase()}. We'll update you after it is reviewed.`
  return <main className="confirmation">
    <div className="confirmation-check"><Check /></div>
    <span className="eyebrow">{isPaid ? 'PAYMENT RECEIVED' : 'ORDER RECEIVED'}</span>
    <h1>{isRejected ? <>An update<br /><em>on your order.</em></> : isCancelled ? <>Your order<br /><em>was cancelled.</em></> : isDelivered ? <>Your order<br /><em>has arrived.</em></> : isInProgress ? <>It's on its way<br /><em>to becoming yours.</em></> : <>Thank you for<br /><em>your order.</em></>}</h1>
    <p>{statusMessage}</p>
    <div className="order-number">ORDER NUMBER <b>{order.orderNumber}</b></div>
    <div className="public-order-tracking">
      <div><span>Current status</span><b className={`order-status status-${order.status}`}>{orderStatusLabel(order.status)}</b></div>
      <div><span>Order date</span><b>{new Date(order.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })}</b></div>
      <div><span>Payment</span><b>{order.paymentMethod?.toUpperCase()} · {order.paymentStatus?.toUpperCase()}</b></div>
      <div><span>Order total</span><b>{formatPrice(order.total)}</b></div>
    </div>
    <DeliveryEstimate label="Estimated Delivery" />
    <div className="public-order-items">{order.items?.map((item, index) => <div className="order-detail-item" key={`${item.name}-${index}`}><img src={item.image} alt={item.name} /><span><b>{item.name}</b><small>Size {item.size} · {item.color} · Qty {item.quantity}</small></span><b>{formatPrice(item.price * item.quantity)}</b></div>)}</div>
    {order.rejectionReason && <p className="form-error">Order rejected: {order.rejectionReason}</p>}
    <button className="button button-outline" onClick={() => whatsapp(params.get('payment') === 'upi' ? `Hi UNIQUE COLLECTION! I placed order ${id} for ${formatPrice(Number(params.get('amount') || order.total))} and would like to pay by UPI. Please share your payment details.` : `Hi UNIQUE COLLECTION! I’d like to check on my order ${id}.`)}>{params.get('payment') === 'upi' ? 'Request UPI payment details on WhatsApp' : 'Ask about your order on WhatsApp'} <ArrowUpRight size={16} /></button>
    <Link to="/shop" className="text-link">Back to the collection <ArrowRight size={16} /></Link>
  </main>
}

function Wishlist(props) {
  const products = props.products.filter((p) => props.wishlist.includes(p._id))
  return <main className="cart-page"><div className="page-title"><span className="eyebrow">SAVED FOR LATER</span><h1>Your wishlist</h1></div>{!products.length ? <div className="empty-state"><Heart size={34} /><h2>Your favourites will find their place here.</h2><Link className="button button-dark" to="/shop">Explore the collection</Link></div> : <ProductGrid products={products} addToCart={props.addToCart} wishlist={props.wishlist} toggleWishlist={props.toggleWishlist} />}</main>
}

function Admin({ setProducts, section }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()
  const [adminProducts, setAdminProducts] = useState([])
  const [orders, setOrders] = useState([])
  const [customers, setCustomers] = useState([])
  const [analytics, setAnalytics] = useState(null)
  const [adminAlerts, setAdminAlerts] = useState([])
  const [loyaltySummary, setLoyaltySummary] = useState(null)
  const [siteSettings, setSiteSettings] = useState(null)
  const [deliveryForm, setDeliveryForm] = useState({ standardCharge: '0', freeDeliveryThreshold: '0', policyText: '' })
  const [stockMovements, setStockMovements] = useState([])
  const [lowStockProducts, setLowStockProducts] = useState([])
  const [coupons, setCoupons] = useState([])
  const [returnRequests, setReturnRequests] = useState([])
  const [newsletterSubscribers, setNewsletterSubscribers] = useState([])
  const [reviews, setReviews] = useState([])
  const [sizeGuides, setSizeGuides] = useState([])
  const [qrCampaigns, setQrCampaigns] = useState([])
  const [banners, setBanners] = useState([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loadingData, setLoadingData] = useState(true)
  const [orderFilter, setOrderFilter] = useState('all')
  const [customerQuery, setCustomerQuery] = useState('')
  const [productQuery, setProductQuery] = useState('')
  const [processingId, setProcessingId] = useState('')
  const [editingId, setEditingId] = useState('')
  const [uploading, setUploading] = useState(false)
  const [couponForm, setCouponForm] = useState({ code: '', discountType: 'percentage', discountValue: '', minimumOrder: '', usageLimit: '' })
  const [sizeGuideForm, setSizeGuideForm] = useState({ category: '', measurements: '' })
  const [qrCampaignForm, setQrCampaignForm] = useState({ name: '', type: 'website', targetPath: '/' })
  const [bannerForm, setBannerForm] = useState({ title: '', subtitle: '', image: '', buttonText: 'Shop now', targetPath: '/shop', sortOrder: '0', active: true })
  const [editingBannerId, setEditingBannerId] = useState('')
  const [editingGuideId, setEditingGuideId] = useState('')
  const [adminPassword, setAdminPassword] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [qrPreview, setQrPreview] = useState(null)
  const [form, setForm] = useState({ name: '', category: "Women's Fashion", sku: '', price: '', originalPrice: '', costPrice: '', stock: '', lowStockThreshold: '5', stockByVariant: '', images: '', sizes: 'S, M, L, XL, XXL', colors: 'Sage, Ivory', badge: '', featured: false, isNewArrival: false, isBestSeller: false, active: true, description: '' })
  const load = async () => {
    try {
      const [o, p, c, a, movements, lowStock, couponResponse, returns, subscribers, reviewResponse, guideResponse, qrResponse, notifications, loyalty, settings, bannerResponse, deliveryResponse] = await Promise.all([
        api.get('/admin/orders'), api.get('/admin/products'), api.get('/admin/customers'),
        api.get('/admin/analytics'), api.get('/admin/inventory/movements'), api.get('/admin/inventory/low-stock'), api.get('/admin/coupons'),
        api.get('/admin/returns'), api.get('/admin/newsletter'), api.get('/admin/reviews'), api.get('/admin/size-guides'), api.get('/admin/qr-campaigns'),
        api.get('/admin/notifications'), api.get('/admin/loyalty'), api.get('/admin/settings'), api.get('/admin/banners'), api.get('/admin/delivery-policy'),
      ])
      setOrders(o.data.orders || [])
      setAdminProducts(p.data.products || [])
      setProducts((p.data.products || []).filter((product) => product.active !== false))
      setCustomers(c.data.customers || [])
      setAnalytics(a.data)
      setAdminAlerts(notifications.data.alerts || [])
      setLoyaltySummary(loyalty.data)
      setSiteSettings(settings.data)
      setDeliveryForm({ standardCharge: String(deliveryResponse.data.policy.standardCharge), freeDeliveryThreshold: String(deliveryResponse.data.policy.freeDeliveryThreshold), policyText: deliveryResponse.data.policy.policyText || '' })
      setStockMovements(movements.data.movements || [])
      setLowStockProducts(lowStock.data.products || [])
      setCoupons(couponResponse.data.coupons || [])
      setReturnRequests(returns.data.requests || [])
      setNewsletterSubscribers(subscribers.data.subscribers || [])
      setReviews(reviewResponse.data.reviews || [])
      setSizeGuides(guideResponse.data.guides || [])
      setQrCampaigns(qrResponse.data.campaigns || [])
      setBanners(bannerResponse.data.banners || [])
      setError('')
    } catch (e) {
      setError(e.response?.data?.message || 'Admin access required. Sign in with an administrator account.')
    } finally {
      setLoadingData(false)
    }
  }
  useEffect(() => { load() }, [])
  useEffect(() => () => { if (qrPreview?.url) URL.revokeObjectURL(qrPreview.url) }, [qrPreview])
  const resetForm = () => { setEditingId(''); setForm({ name: '', category: "Women's Fashion", sku: '', price: '', originalPrice: '', costPrice: '', stock: '', lowStockThreshold: '5', stockByVariant: '', images: '', sizes: 'S, M, L, XL, XXL', colors: 'Sage, Ivory', badge: '', featured: false, isNewArrival: false, isBestSeller: false, active: true, description: '' }) }
  const save = async (e) => {
    e.preventDefault()
    let stockByVariant
    try {
      stockByVariant = form.stockByVariant.trim()
        ? form.stockByVariant.split(/\r?\n/).filter(Boolean).map((line) => {
          const [size, color, quantity] = line.split(':').map((value) => value.trim())
          if (!size || !color || quantity === undefined || !/^\d+$/.test(quantity)) throw new Error('Use one size:colour:quantity per line for variant stock.')
          return { size, color, stock: Number(quantity) }
        })
        : undefined
    } catch (parseError) {
      setError(parseError.message)
      return
    }
    const body = { ...form, price: Number(form.price), originalPrice: Number(form.originalPrice), costPrice: Number(form.costPrice || 0), stock: Number(form.stock), lowStockThreshold: Number(form.lowStockThreshold || 0), stockByVariant, sizes: form.sizes.split(',').map((value) => value.trim()).filter(Boolean), colors: form.colors.split(',').map((value) => value.trim()).filter(Boolean), images: form.images.split(',').map((value) => value.trim()).filter(Boolean) }
    try { if (editingId) await api.patch(`/admin/products/${editingId}`, body); else await api.post('/admin/products', body); resetForm(); await load(); setNotice('Product saved.') } catch (e) { setError(e.response?.data?.message || 'Could not save product.') }
  }
  const remove = async (id) => { if (!window.confirm('Delete this product?')) return; try { await api.delete(`/admin/products/${id}`); await load(); setNotice('Product deleted.') } catch (e) { setError(e.response?.data?.message || 'Could not delete product.') } }
  const toggleProductActive = async (product) => {
    try {
      await api.patch(`/admin/products/${product._id}`, { active: !product.active })
      await load()
      setNotice(`${product.name} ${product.active ? 'deactivated' : 'activated'}.`)
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not update product status.') }
  }
  const handleAdminLogout = async () => {
    try {
      await logout()
      navigate('/admin', { replace: true })
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not sign out. Please try again.')
    }
  }
  const updateOrder = async (id, status) => {
    setProcessingId(id); setError(''); setNotice('')
    try { const { data } = await api.patch(`/admin/orders/${id}`, { status }); await load(); setNotice(data.loyaltyWarning || `Order updated to ${orderStatusLabel(status)}.`) }
    catch (e) { setError(e.response?.data?.message || 'Could not update order.') }
    finally { setProcessingId('') }
  }
  const retryOrderRewards = async (order) => {
    setProcessingId(order._id); setError(''); setNotice('')
    try {
      const { data } = await api.post(`/admin/orders/${order._id}/reward-points`)
      await load()
      const total = (data.rewards?.earnedPoints || 0) + (data.rewards?.referralPoints || 0)
      setNotice(total ? `Reconciled ${total} loyalty points for ${order.orderNumber}.` : `Rewards for ${order.orderNumber} were already recorded or are disabled.`)
    } catch (e) { setError(e.response?.data?.message || 'Could not reconcile loyalty rewards.') }
    finally { setProcessingId('') }
  }
  const approveOrder = async (order) => {
    setProcessingId(order._id); setError(''); setNotice('')
    try { await api.post(`/admin/orders/${order._id}/approve`); await load(); setNotice(`Order ${order.orderNumber} approved.`) }
    catch (e) { setError(e.response?.data?.message || 'Could not approve order.') }
    finally { setProcessingId('') }
  }
  const rejectOrder = async (order) => {
    const reason = window.prompt(`Why are you rejecting order ${order.orderNumber}?`)
    if (reason === null) return
    if (reason.trim().length < 3) { setError('Please enter a rejection reason of at least 3 characters.'); return }
    setProcessingId(order._id); setError(''); setNotice('')
    try { await api.post(`/admin/orders/${order._id}/reject`, { reason }); await load(); setNotice(`Order ${order.orderNumber} rejected.`) }
    catch (e) { setError(e.response?.data?.message || 'Could not reject order.') }
    finally { setProcessingId('') }
  }
  const refundOrder = async (order) => {
    if (!window.confirm(`Request a full Razorpay refund and cancel order ${order.orderNumber}?`)) return
    const reason = window.prompt('Enter the refund reason (3–500 characters):')
    if (reason === null) return
    if (reason.trim().length < 3) { setError('Please enter a refund reason of at least 3 characters.'); return }
    setProcessingId(order._id); setError(''); setNotice('')
    try {
      const { data } = await api.post(`/admin/orders/${order._id}/refund`, { reason: reason.trim() })
      await load()
      setNotice(`${data.message}${data.inventoryWarning ? ` ${data.inventoryWarning}` : ''}`)
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not confirm the Razorpay refund.') }
    finally { setProcessingId('') }
  }
  const reconcileRefund = async (order) => {
    const refundId = window.prompt('Enter the refund ID shown in Razorpay:', order.razorpayRefundId || '')
    if (!refundId) return
    setProcessingId(order._id); setError(''); setNotice('')
    try {
      const { data } = await api.post(`/admin/orders/${order._id}/refund/reconcile`, { refundId: refundId.trim() })
      await load()
      setNotice(`${data.message}${data.inventoryWarning ? ` ${data.inventoryWarning}` : ''}`)
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not reconcile the Razorpay refund.') }
    finally { setProcessingId('') }
  }
  const contactCustomer = (order) => {
    const message = `Hi ${order.customer?.name}, this is UNIQUE COLLECTION regarding order ${order.orderNumber}. Total: ${formatPrice(order.total)}. Current status: ${orderStatusLabel(order.status)}.`
    if (!order.customer?.whatsapp && !order.customer?.mobile) return setError('This customer has no contact number on the order.')
    whatsappTo(order.customer.whatsapp || order.customer.mobile, message)
  }
  const confirmationMessage = (order) => `Hello ${order.customer?.name}, your order ${order.orderNumber} is CONFIRMED!\n${order.items?.map((item) => `• ${item.name} — ${item.quantity} × ${formatPrice(item.price)} | Size ${item.size} | ${item.color}`).join('\n')}\n\nTotal: ${formatPrice(order.total)}\nStatus: CONFIRMED\n\nThank you for shopping with UNIQUE COLLECTION.`
  const createCoupon = async (event) => {
    event.preventDefault()
    setError(''); setNotice('')
    try {
      await api.post('/admin/coupons', { ...couponForm, discountValue: Number(couponForm.discountValue), minimumOrder: Number(couponForm.minimumOrder || 0), usageLimit: Number(couponForm.usageLimit || 0), validUntil: null })
      setCouponForm({ code: '', discountType: 'percentage', discountValue: '', minimumOrder: '', usageLimit: '' })
      await load()
      setNotice('Coupon created.')
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not create coupon.') }
  }
  const toggleCoupon = async (coupon) => {
    try { await api.patch(`/admin/coupons/${coupon._id}`, { active: !coupon.active }); await load(); setNotice(`Coupon ${coupon.active ? 'disabled' : 'enabled'}.`) }
    catch (requestError) { setError(requestError.response?.data?.message || 'Could not update coupon.') }
  }
  const adjustStock = async (product) => {
    const rawChange = window.prompt(`Stock change for ${product.name} (positive adds stock, negative removes it). Variant products require size|colour|change, for example M|Ivory|5.`)
    if (rawChange === null) return
    const parts = rawChange.split('|').map((part) => part.trim())
    const variantChange = product.stockByVariant?.length > 0
    const delta = Number(parts[variantChange ? 2 : 0])
    if (!Number.isInteger(delta) || delta === 0 || (variantChange && (!parts[0] || !parts[1]))) return setError('Enter a non-zero whole number stock adjustment and a size and colour if required.')
    const reason = window.prompt('Reason for this stock adjustment:')
    if (!reason || reason.trim().length < 3) return setError('A stock adjustment reason of at least 3 characters is required.')
    try {
      await api.post('/admin/inventory/adjust', { product: product._id, ...(variantChange ? { size: parts[0], color: parts[1] } : {}), delta, reason: reason.trim() })
      await load()
      setNotice('Inventory updated.')
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not adjust inventory.') }
  }
  const updateReturnRequest = async (request, status) => {
    const rejectionReason = status === 'rejected' ? window.prompt('Why is this return or exchange being rejected?') : ''
    if (status === 'rejected' && rejectionReason === null) return
    if (status === 'rejected' && rejectionReason.trim().length < 3) return setError('A rejection reason of at least 3 characters is required.')
    try {
      await api.patch(`/admin/returns/${request._id}`, { status, rejectionReason: rejectionReason || '' })
      await load()
      setNotice(`Return request updated to ${status}.`)
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not update the return request.') }
  }
  const updateRefund = async (request, refundStatus) => {
    const refundReference = refundStatus === 'refunded' ? window.prompt('Enter the completed refund transaction reference:') : ''
    if (refundStatus === 'refunded' && !refundReference) return
    try {
      await api.patch(`/admin/returns/${request._id}`, { refundStatus, ...(refundReference ? { refundReference } : {}) })
      await load()
      setNotice('Refund record updated.')
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not update the refund record.') }
  }
  const moderateReview = async (review, approved) => {
    try { await api.patch(`/admin/reviews/${review._id}`, { approved }); await load(); setNotice(`Review ${approved ? 'approved' : 'hidden'}.`) }
    catch (requestError) { setError(requestError.response?.data?.message || 'Could not update the review.') }
  }
  const saveSizeGuide = async (event) => {
    event.preventDefault()
    let measurements
    try {
      measurements = sizeGuideForm.measurements.split(/\r?\n/).filter(Boolean).map((line) => {
        const [size, chest, waist, hip, height] = line.split(':').map((value) => value.trim())
        const values = [chest, waist, hip, height].map(Number)
        if (!size || values.some((value, index) => !Number.isFinite(value) || value < 0 || ![chest, waist, hip, height][index])) throw new Error('Use size:chest:waist:hip:height in centimetres, one row per line.')
        return { size, chestCm: values[0], waistCm: values[1], hipCm: values[2], heightCm: values[3] }
      })
      if (!measurements.length) throw new Error('Add at least one size measurement.')
    } catch (parseError) { setError(parseError.message); return }
    try {
      const body = { category: sizeGuideForm.category, measurements }
      if (editingGuideId) await api.patch(`/admin/size-guides/${editingGuideId}`, body)
      else await api.post('/admin/size-guides', body)
      setSizeGuideForm({ category: '', measurements: '' }); setEditingGuideId('')
      await load()
      setNotice('Size guide saved.')
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not save the size guide.') }
  }
  const editSizeGuide = (guide) => {
    setEditingGuideId(guide._id)
    setSizeGuideForm({ category: guide.category, measurements: guide.measurements.map((row) => `${row.size}:${row.chestCm}:${row.waistCm}:${row.hipCm}:${row.heightCm}`).join('\n') })
  }
  const deleteSizeGuide = async (guide) => {
    if (!window.confirm(`Delete the ${guide.category} size guide?`)) return
    try { await api.delete(`/admin/size-guides/${guide._id}`); await load(); setNotice('Size guide deleted.') }
    catch (requestError) { setError(requestError.response?.data?.message || 'Could not delete the size guide.') }
  }
  const createQrCampaign = async (event) => {
    event.preventDefault()
    try {
      await api.post('/admin/qr-campaigns', qrCampaignForm)
      setQrCampaignForm({ name: '', type: 'website', targetPath: '/' })
      await load()
      setNotice('QR campaign created.')
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not create QR campaign.') }
  }
  const editQrCampaign = async (campaign) => {
    const targetPath = window.prompt('Enter an internal storefront path for this campaign:', campaign.targetPath)
    if (targetPath === null || targetPath === campaign.targetPath) return
    try { await api.patch(`/admin/qr-campaigns/${campaign._id}`, { targetPath }); await load(); setNotice('QR destination updated.') }
    catch (requestError) { setError(requestError.response?.data?.message || 'Could not update QR campaign.') }
  }
  const toggleQrCampaign = async (campaign) => {
    try { await api.patch(`/admin/qr-campaigns/${campaign._id}`, { active: !campaign.active }); await load(); setNotice(`QR campaign ${campaign.active ? 'disabled' : 'enabled'}.`) }
    catch (requestError) { setError(requestError.response?.data?.message || 'Could not update QR campaign.') }
  }
  const deleteQrCampaign = async (campaign) => {
    if (!window.confirm(`Delete QR campaign "${campaign.name}" and its scan counts?`)) return
    try { await api.delete(`/admin/qr-campaigns/${campaign._id}`); await load(); setNotice('QR campaign deleted.') }
    catch (requestError) { setError(requestError.response?.data?.message || 'Could not delete QR campaign.') }
  }
  const downloadQrAsset = async (campaign, format) => {
    try {
      const { data } = await api.get(`/admin/qr-campaigns/${campaign._id}/qr.${format}`, { responseType: 'blob' })
      const url = URL.createObjectURL(data)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = format === 'pdf' ? `${campaign.slug}-print.pdf` : `${campaign.slug}.${format}`
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not download the QR asset.') }
  }
  const previewQrCampaign = async (campaign) => {
    try {
      const { data } = await api.get(`/admin/qr-campaigns/${campaign._id}/qr.png`, { responseType: 'blob' })
      setQrPreview({ id: campaign._id, name: campaign.name, url: URL.createObjectURL(data) })
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not load the QR preview.') }
  }
  const downloadInvoice = async (order) => {
    try {
      const { data } = await api.get(`/admin/orders/${order._id}/invoice`, { responseType: 'blob' })
      const url = URL.createObjectURL(data)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `${order.orderNumber}.pdf`
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not download the invoice.') }
  }
  const updateAdminPassword = async (event) => {
    event.preventDefault()
    if (adminPassword.newPassword !== adminPassword.confirmPassword) {
      setError('New passwords do not match.')
      return
    }
    try {
      const { data } = await api.patch('/auth/password', { currentPassword: adminPassword.currentPassword, newPassword: adminPassword.newPassword })
      setAdminPassword({ currentPassword: '', newPassword: '', confirmPassword: '' })
      setNotice(data.message || 'Administrator password updated.')
      setError('')
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update the administrator password.')
    }
  }
  const saveDeliveryPolicy = async (event) => {
    event.preventDefault()
    setError(''); setNotice('')
    try {
      const { data } = await api.patch('/admin/delivery-policy', {
        standardCharge: Number(deliveryForm.standardCharge),
        freeDeliveryThreshold: Number(deliveryForm.freeDeliveryThreshold),
        policyText: deliveryForm.policyText,
      })
      setDeliveryForm({ standardCharge: String(data.policy.standardCharge), freeDeliveryThreshold: String(data.policy.freeDeliveryThreshold), policyText: data.policy.policyText || '' })
      setNotice('Delivery policy saved.')
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not save delivery settings.') }
  }
  const edit = (product) => { setEditingId(product._id); setForm({ name: product.name, category: product.category, sku: product.sku || `LEGACY-${product._id.slice(-8).toUpperCase()}`, price: product.price, originalPrice: product.originalPrice, costPrice: product.costPrice || 0, stock: product.stock, lowStockThreshold: product.lowStockThreshold ?? 5, stockByVariant: (product.stockByVariant || []).map((variant) => `${variant.size}:${variant.color}:${variant.stock}`).join('\n'), images: (product.images || []).join(', '), sizes: (product.sizes || []).join(', '), colors: (product.colors || []).join(', '), badge: product.badge || '', featured: Boolean(product.featured), isNewArrival: Boolean(product.isNewArrival), isBestSeller: Boolean(product.isBestSeller), active: product.active !== false, description: product.description }) }
  const uploadImages = async (files) => {
    if (!files.length) return
    setUploading(true); setError('')
    try {
      const { data: signed } = await api.post('/admin/cloudinary-signature', { folder: 'unique-collection/products' })
      const uploaded = await Promise.all([...files].map(async (file) => {
        const body = new FormData()
        body.append('file', file); body.append('api_key', signed.apiKey); body.append('timestamp', String(signed.timestamp)); body.append('folder', signed.folder); body.append('signature', signed.signature)
        const response = await axios.post(`https://api.cloudinary.com/v1_1/${signed.cloudName}/image/upload`, body)
        return response.data.secure_url
      }))
      setForm((value) => ({ ...value, images: [...value.images.split(',').map((image) => image.trim()).filter(Boolean), ...uploaded].join(', ') }))
    } catch (e) { setError(e.response?.data?.message || 'Image upload failed. Check Cloudinary configuration and try again.') }
    finally { setUploading(false) }
  }
  const uploadBannerImage = async (file) => {
    if (!file) return
    setUploading(true); setError('')
    try {
      const { data: signed } = await api.post('/admin/cloudinary-signature', { folder: 'unique-collection/banners' })
      const body = new FormData()
      body.append('file', file); body.append('api_key', signed.apiKey); body.append('timestamp', String(signed.timestamp)); body.append('folder', signed.folder); body.append('signature', signed.signature)
      const { data } = await axios.post(`https://api.cloudinary.com/v1_1/${signed.cloudName}/image/upload`, body)
      setBannerForm((value) => ({ ...value, image: data.secure_url }))
    } catch (requestError) { setError(requestError.response?.data?.message || 'Banner image upload failed. Check Cloudinary configuration and try again.') }
    finally { setUploading(false) }
  }
  const saveBanner = async (event) => {
    event.preventDefault()
    setError(''); setNotice('')
    const body = { ...bannerForm, sortOrder: Number(bannerForm.sortOrder) }
    try {
      if (editingBannerId) await api.patch(`/admin/banners/${editingBannerId}`, body)
      else await api.post('/admin/banners', body)
      setBannerForm({ title: '', subtitle: '', image: '', buttonText: 'Shop now', targetPath: '/shop', sortOrder: '0', active: true })
      setEditingBannerId('')
      await load()
      setNotice('Website banner saved.')
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not save the website banner.') }
  }
  const editBanner = (banner) => {
    setEditingBannerId(banner._id)
    setBannerForm({ title: banner.title, subtitle: banner.subtitle || '', image: banner.image, buttonText: banner.buttonText || '', targetPath: banner.targetPath, sortOrder: String(banner.sortOrder || 0), active: banner.active !== false })
  }
  const toggleBanner = async (banner) => {
    try { await api.patch(`/admin/banners/${banner._id}`, { active: !banner.active }); await load(); setNotice(`Banner ${banner.active ? 'hidden' : 'published'}.`) }
    catch (requestError) { setError(requestError.response?.data?.message || 'Could not update the banner.') }
  }
  const deleteBanner = async (banner) => {
    if (!window.confirm(`Delete the "${banner.title}" banner?`)) return
    try { await api.delete(`/admin/banners/${banner._id}`); await load(); setNotice('Banner deleted.') }
    catch (requestError) { setError(requestError.response?.data?.message || 'Could not delete the banner.') }
  }
  const bestSelling = analytics?.bestSelling || orders.flatMap((order) => order.items || []).reduce((summary, item) => { const found = summary.find((entry) => entry.name === item.name); if (found) found.units += item.quantity; else summary.push({ name: item.name, units: item.quantity }); return summary }, []).sort((a, b) => b.units - a.units).slice(0, 5)
  const visibleOrders = orderFilter === 'all' ? orders : orders.filter((order) => order.status === orderFilter)
  const filteredProducts = adminProducts.filter((product) => `${product.name} ${product.sku || ''} ${product.category}`.toLowerCase().includes(productQuery.trim().toLowerCase()))
  const filteredCustomers = customers.filter((customer) => `${customer.name} ${customer.email} ${customer.mobile}`.toLowerCase().includes(customerQuery.trim().toLowerCase()))
  const categoryNames = [...new Set([...categories.filter((category) => !['New Arrivals', 'Sale'].includes(category)), ...adminProducts.map((product) => product.category)])]
  const categorySummaries = categoryNames.map((category) => ({ name: category, total: adminProducts.filter((product) => product.category.toLowerCase() === category.toLowerCase()).length, active: adminProducts.filter((product) => product.category.toLowerCase() === category.toLowerCase() && product.active !== false).length }))
  const currentAdminSection = adminSections.find((item) => item.id === section) || adminSections[0]
  const nextStatuses = { confirmed: ['processing', 'cancelled'], processing: ['shipped', 'cancelled'], shipped: ['out_for_delivery'], out_for_delivery: ['delivered'] }
  const orderFilters = ['all', 'pending', 'confirmed', 'processing', 'shipped', 'out_for_delivery', 'delivered', 'cancelled', 'rejected']
  const maxDailyRevenue = Math.max(1, ...(analytics?.dailySales || []).map((day) => day.total))
  return <div className="admin-layout">
    <aside className="admin-sidebar">
      <Link to="/admin/dashboard" className="admin-sidebar-brand"><span className="admin-brand-mark">UC</span><span>UNIQUE<small>COLLECTION · ADMIN</small></span></Link>
      <label className="admin-mobile-nav-label" htmlFor="admin-mobile-nav">Go to</label>
      <select id="admin-mobile-nav" className="admin-mobile-nav" aria-label="Admin section" value={currentAdminSection.path} onChange={(event) => navigate(event.target.value)}>{adminSections.map((item) => <option key={item.id} value={item.path}>{item.label}</option>)}</select>
      <div className="admin-sidebar-label">STORE MANAGEMENT</div>
      <nav className="admin-sidebar-nav" aria-label="Admin sections">{adminSections.map((item) => {
        const Icon = item.icon
        return <Link key={item.id} to={item.path} className={section === item.id ? 'admin-nav-active' : ''}><Icon size={17}/><span>{item.label}</span>{item.id === 'notifications' && adminAlerts.length > 0 && <b>{adminAlerts.length}</b>}</Link>
      })}</nav>
      <div className="admin-sidebar-footer"><div className="admin-sidebar-user"><span>{user?.name?.charAt(0)?.toUpperCase() || 'A'}</span><div><b>{user?.name || 'Administrator'}</b><small>{user?.email}</small></div></div><button type="button" onClick={handleAdminLogout}><LogOut size={16}/>Log out</button></div>
    </aside>
    <main className="admin-main">
      <header className="admin-topbar"><div><span className="eyebrow">UNIQUE COLLECTION · ADMIN</span><h1>{currentAdminSection.label}</h1></div><div className="admin-topbar-actions"><span className="admin-session-chip"><span/>Administrator</span><button type="button" onClick={load} disabled={loadingData} aria-label="Refresh dashboard">{loadingData ? 'Loading…' : 'Refresh data'}</button></div></header>
    {error && <div className="admin-error" role="alert">{error}<button onClick={() => { setError(''); load() }}>Retry</button></div>}
    {notice && <div className="admin-success" role="status">{notice}<button onClick={() => setNotice('')}>Dismiss</button></div>}
    {loadingData && <div className="admin-loading-state" role="status">Loading live store data…</div>}
    <div className="admin-metrics" hidden={section !== 'dashboard'}>
      <div><span>Total revenue</span><b>{formatPrice(analytics?.metrics?.totalRevenue || 0)}</b></div><div><span>Total orders</span><b>{analytics?.metrics?.totalOrders ?? orders.length}</b></div>
      <div><span>Pending orders</span><b>{analytics?.metrics?.pendingOrders ?? 0}</b></div><div><span>Confirmed orders</span><b>{analytics?.metrics?.confirmedOrders ?? 0}</b></div>
      <div><span>Total customers</span><b>{analytics?.metrics?.totalCustomers ?? customers.length}</b></div><div><span>Active products</span><b>{adminProducts.filter((product) => product.active !== false).length}</b></div>
      <div><span>Low stock</span><b>{analytics?.metrics?.lowStockProducts ?? 0}</b></div><div><span>Today's revenue</span><b>{formatPrice(analytics?.metrics?.todayRevenue || 0)}</b></div>
    </div>
    <section className="admin-panel" hidden={section !== 'dashboard'}>
      <div className="admin-panel-heading"><div><h2>Needs your attention</h2><p>Pending orders, low stock and return requests.</p></div><Link to="/admin/notifications">View all alerts <ChevronRight size={15}/></Link></div>
      {adminAlerts.length ? <div className="admin-alert-list">{adminAlerts.slice(0, 5).map((alert) => <article key={alert.id} className={`admin-alert-card alert-${alert.priority}`}><span className="admin-alert-icon">{alert.type === 'order' ? <ClipboardList size={18}/> : alert.type === 'inventory' ? <Boxes size={18}/> : <RotateCcw size={18}/>}</span><div><b>{alert.title}</b><small>{alert.detail}</small></div><Link to={alert.href}>Review <ArrowRight size={14}/></Link></article>)}</div> : <p className="empty-note">No pending orders, stock alerts or return requests.</p>}
    </section>
    <section className="admin-panel admin-analytics" hidden={section !== 'dashboard' && section !== 'analytics'}>
      <h2>{section === 'dashboard' ? 'Sales at a glance' : 'Sales performance'}</h2>
      <div className="admin-analytics-summary"><span>Total revenue<b>{formatPrice(analytics?.metrics?.totalRevenue || 0)}</b></span><span>7-day revenue<b>{formatPrice(analytics?.metrics?.weeklyRevenue || 0)}</b></span><span>This month<b>{formatPrice(analytics?.metrics?.monthlyRevenue || 0)}</b></span><span>Estimated gross product profit<b>{formatPrice(analytics?.metrics?.estimatedGrossProfit || 0)}</b></span></div>
      <div className="admin-chart" role="img" aria-label="Daily recognized revenue over the last 30 days">{(analytics?.dailySales || []).map((day) => <div className="admin-chart-day" key={day._id} title={`${day._id}: ${formatPrice(day.total)} across ${day.orders} orders`}><span style={{ height: `${Math.max(3, (day.total / maxDailyRevenue) * 100)}%` }}/><small>{day._id.slice(5)}</small></div>)}</div>
      <div className="admin-analytics-summary"><span>Average order value<b>{formatPrice(analytics?.metrics?.averageOrderValue || 0)}</b></span><span>Delivered orders<b>{analytics?.metrics?.deliveredOrders ?? 0}</b></span><span>Cancelled orders<b>{analytics?.metrics?.cancelledOrders ?? 0}</b></span><span>Estimated margin only<b>Not net profit</b></span></div>
      <p className="admin-data-note">Estimated gross product profit uses recorded item costs and recognized order totals. It excludes operating expenses, payment and fulfilment fees, taxes, and other costs; it is not net profit.</p>
      <h3 className="admin-subhead">Monthly revenue</h3><div className="admin-sales-list">{(analytics?.monthlySales || []).map((month) => <div key={month._id}><span>{month._id}</span><b>{formatPrice(month.total)}</b></div>)}</div>
      <h3 className="admin-subhead">Category sales</h3><div className="admin-category-sales">{(analytics?.categorySales || []).map((category) => <p key={category._id || 'uncategorized'}>{category._id || 'Uncategorized'} <b>{category.units} units · {formatPrice(category.revenue)}</b></p>)}</div>
    </section>
    <section className="admin-panel" hidden={section !== 'dashboard'}>
      <div className="admin-panel-heading"><h2>Recent orders</h2><Link to="/admin/orders">View all orders <ChevronRight size={15}/></Link></div>
      {orders.slice(0, 6).map((order) => <div className="admin-recent-order" key={order._id}><div><b>{order.orderNumber}</b><small>{order.customer?.name} · {new Date(order.createdAt).toLocaleDateString('en-IN')}</small></div><span className={`order-status status-${order.status}`}>{orderStatusLabel(order.status)}</span><b>{formatPrice(order.total)}</b></div>)}
      {!orders.length && !loadingData && <p className="empty-note">No orders are recorded yet.</p>}
      <h3 className="admin-subhead">Best-selling products</h3>{bestSelling.length ? bestSelling.map((item) => <p className="admin-best-seller" key={item.name || item._id}>{item.name}<b>{item.units} units</b></p>) : <p className="empty-note">Best sellers will appear when orders are placed.</p>}
    </section>
    <div className="admin-columns admin-route-panels" hidden={section !== 'products' && section !== 'orders'}>
      <section className="admin-panel" hidden={section !== 'products'}>
        <h2>{editingId ? 'Edit product' : 'Add a product'}</h2>
        <form className="admin-product-form" onSubmit={save}>
          {[['name', 'Product name'], ['sku', 'SKU'], ['price', 'Price (₹)'], ['originalPrice', 'Sale / original price (₹)'], ['costPrice', 'Purchase cost (₹)'], ['stock', 'Aggregate stock'], ['lowStockThreshold', 'Low-stock alert at'], ['badge', 'Badge (optional)']].map(([key, label]) => <label key={key}>{label}<input required={key !== 'badge'} type={['price', 'originalPrice', 'costPrice', 'stock', 'lowStockThreshold'].includes(key) ? 'number' : 'text'} min="0" value={form[key]} onChange={(e) => setForm({ ...form, [key]: e.target.value })} /></label>)}
          <label>Category<select value={form.category} onChange={(event) => setForm({ ...form, category: event.target.value })}>{!categories.includes(form.category) && <option>{form.category}</option>}{categories.filter((category) => !['New Arrivals', 'Sale'].includes(category)).map((category) => <option key={category}>{category}</option>)}</select></label>
          <label className="wide">Variant stock (one size:colour:quantity per line)<textarea value={form.stockByVariant} onChange={(e) => setForm({ ...form, stockByVariant: e.target.value })} placeholder={'S:Ivory:8\\nM:Ivory:5'} /><small>Leave blank to use legacy aggregate stock. When variants are set, aggregate stock is calculated automatically.</small></label>
          <label className="admin-featured-toggle"><input type="checkbox" checked={form.featured} onChange={(e) => setForm({ ...form, featured: e.target.checked })} />Featured product</label>
          <label className="admin-featured-toggle"><input type="checkbox" checked={form.isNewArrival} onChange={(e) => setForm({ ...form, isNewArrival: e.target.checked })} />Show in New Arrivals</label>
          <label className="admin-featured-toggle"><input type="checkbox" checked={form.isBestSeller} onChange={(e) => setForm({ ...form, isBestSeller: e.target.checked })} />Mark as Best Seller</label>
          <label className="wide">Image URLs (comma separated)<textarea required value={form.images} onChange={(e) => setForm({ ...form, images: e.target.value })} /></label>
          <label className="wide">Upload product images<input type="file" accept="image/*" multiple disabled={uploading} onChange={(e) => uploadImages(e.target.files)} /><small>{uploading ? 'Uploading images…' : 'Requires Cloudinary server configuration.'}</small></label>
          <label>Sizes (comma separated)<input required value={form.sizes} onChange={(e) => setForm({ ...form, sizes: e.target.value })} /></label>
          <label>Colours (comma separated)<input required value={form.colors} onChange={(e) => setForm({ ...form, colors: e.target.value })} /></label>
          <label className="wide">Description<textarea required value={form.description} onChange={(e) => setForm({ ...form, description: e.target.value })} /></label>
          <button className="button button-dark" disabled={uploading}>{editingId ? 'Save changes' : 'Add product'}</button>
          {editingId && <button type="button" className="button button-outline" onClick={resetForm}>Cancel edit</button>}
        </form>
        <div className="admin-panel-heading admin-subhead"><h2>Products ({adminProducts.length})</h2><input aria-label="Search products" placeholder="Search name, SKU or category" value={productQuery} onChange={(event) => setProductQuery(event.target.value)} /></div>
        <div className="admin-list">{filteredProducts.map((p) => <div key={p._id}><img src={imageUrl(p)} alt="" /><span>{p.name}<small>{formatPrice(p.price)} · {p.stock} in stock · SKU {p.sku || '—'} · {p.active === false ? 'INACTIVE' : 'ACTIVE'}{p.featured ? ' · FEATURED' : ''}{p.isNewArrival ? ' · NEW ARRIVAL' : ''}{p.isBestSeller ? ' · BEST SELLER' : ''}{p.isSample ? ' · SAMPLE' : ''}</small></span><button onClick={() => adjustStock(p)}>Adjust stock</button><button onClick={() => edit(p)}>Edit</button><button onClick={() => toggleProductActive(p)}>{p.active === false ? 'Activate' : 'Deactivate'}</button><button onClick={() => remove(p._id)}>Delete</button></div>)}</div>
      </section>
      <section className="admin-panel" hidden={section !== 'orders'}>
        <h2>Orders ({orders.length})</h2>
        <div className="order-filter-list" aria-label="Filter orders by status">{orderFilters.map((status) => <button key={status} className={orderFilter === status ? 'order-filter-active' : ''} onClick={() => setOrderFilter(status)}>{status === 'all' ? 'All Orders' : orderStatusLabel(status)}</button>)}</div>
        {visibleOrders.length ? <div className="admin-orders-list">{visibleOrders.map((order) => {
          const canProgress = (nextStatuses[order.status] || []).filter((status) => !(status === 'cancelled' && order.paymentStatus === 'paid'))
          return <details key={order._id} className="admin-order-details">
            <summary><span><b>{order.orderNumber}</b><small>{order.customer?.name} · {formatPrice(order.total)} · {new Date(order.createdAt).toLocaleDateString('en-IN')}</small></span><span className={`order-status status-${order.status}`}>{orderStatusLabel(order.status)}</span></summary>
            <div className="admin-order-info">
              <p><b>Customer:</b> {order.customer?.name} · Mobile {order.customer?.mobile} · WhatsApp {order.customer?.whatsapp}</p>
              <p><b>Delivery:</b> {order.customer?.address}, {order.customer?.city}, {order.customer?.state} {order.customer?.pincode}</p>
              <p><b>Payment:</b> {order.paymentMethod?.toUpperCase()} · {order.paymentStatus?.toUpperCase()}{order.razorpayRefundStatus ? ` · Refund ${order.razorpayRefundStatus.toUpperCase()}${order.razorpayRefundId ? ` (${order.razorpayRefundId})` : ''}` : ''}</p>
              {order.duplicatePaymentId && <p className="form-error"><b>Duplicate captured payment:</b> {order.duplicatePaymentId}. Reconcile and refund this extra payment in Razorpay before closing the support issue.</p>}
              <div className="admin-order-items">{order.items?.map((item, index) => <div className="admin-order-item" key={`${item.name}-${index}`}><img src={item.image} alt={item.name} /><span><b>{item.name}</b><small>Size {item.size} · Colour {item.color} · Qty {item.quantity}</small><small>{formatPrice(item.price)} each</small></span><b>{formatPrice(item.price * item.quantity)}</b></div>)}</div>
              <div className="admin-order-totals"><span>Subtotal <b>{formatPrice(order.subtotal)}</b></span><span>Delivery charges <b>{formatPrice(order.deliveryCharges || 0)}</b></span><span>Final total <b>{formatPrice(order.total)}</b></span></div>
              <button className="invoice-download-button" onClick={() => downloadInvoice(order)}><Download size={15}/>Download invoice PDF</button>
              {order.statusHistory?.length > 0 && <div className="order-status-history"><b>Order timeline</b>{order.statusHistory.map((entry, index) => <p key={`${entry.status}-${index}`}><span>{orderStatusLabel(entry.status)}</span><small>{entry.note} · {new Date(entry.changedAt).toLocaleString('en-IN')}</small></p>)}</div>}
              {order.rejectionReason && <p className="form-error"><b>Rejection reason:</b> {order.rejectionReason}</p>}
              {order.status === 'pending' && <div className="admin-order-actions"><button disabled={processingId === order._id || order.inventoryReservationInProgress} className="button button-dark" onClick={() => approveOrder(order)}>{processingId === order._id ? 'Processing…' : 'Approve order'}</button>{order.paymentStatus !== 'paid' && <button disabled={processingId === order._id} className="button button-outline reject-order-button" onClick={() => rejectOrder(order)}>Reject order</button>}<button className="button button-outline" onClick={() => contactCustomer(order)}>Contact customer <ArrowUpRight size={15} /></button>{order.paymentMethod === 'razorpay' && order.paymentStatus === 'paid' && (order.razorpayRefundStatus === 'pending' ? <button disabled={processingId === order._id} className="button button-outline" onClick={() => reconcileRefund(order)}>Reconcile refund</button> : <button disabled={processingId === order._id || order.razorpayRefundStatus === 'processed'} className="button button-outline" onClick={() => refundOrder(order)}>{processingId === order._id ? 'Processing refund…' : 'Refund & cancel'}</button>)}</div>}
              {order.status !== 'pending' && <div className="admin-order-actions"><button className="button button-outline" onClick={() => contactCustomer(order)}>Contact customer <ArrowUpRight size={15} /></button>{order.status === 'confirmed' && <button className="button button-dark" onClick={() => whatsappTo(order.customer?.whatsapp || order.customer?.mobile, confirmationMessage(order))}>Send confirmation on WhatsApp <ArrowUpRight size={15} /></button>}{order.status === 'delivered' && <button disabled={processingId === order._id} className="button button-outline" onClick={() => retryOrderRewards(order)}>{processingId === order._id ? 'Processing…' : 'Reconcile loyalty rewards'}</button>}{order.paymentMethod === 'razorpay' && order.paymentStatus === 'paid' && order.status !== 'delivered' && (order.razorpayRefundStatus === 'pending' ? <button disabled={processingId === order._id} className="button button-outline" onClick={() => reconcileRefund(order)}>Reconcile refund</button> : <button disabled={processingId === order._id || order.razorpayRefundStatus === 'processed'} className="button button-outline" onClick={() => refundOrder(order)}>{processingId === order._id ? 'Processing refund…' : 'Refund & cancel'}</button>)}{canProgress.length > 0 && <label className="admin-status-update">Update status<select value={order.status} disabled={processingId === order._id} onChange={(event) => updateOrder(order._id, event.target.value)}><option value={order.status}>{orderStatusLabel(order.status)}</option>{canProgress.map((status) => <option key={status} value={status}>{orderStatusLabel(status)}</option>)}</select></label>}</div>}
              {order.status === 'confirmed' && <small className="whatsapp-delivery-note">WhatsApp opens with a pre-filled message. The customer must press Send; delivery is not confirmed by this site.</small>}
            </div>
          </details>
        })}</div> : <p className="empty-note">No {orderFilter === 'all' ? '' : `${orderStatusLabel(orderFilter).toLowerCase()} `}orders found.</p>}
      </section>
    </div>
    <div className="admin-columns admin-extra-columns" hidden={!['products', 'qr', 'reviews', 'coupons', 'returns', 'inventory', 'newsletter'].includes(section)}>
      <section className="admin-panel" hidden={section !== 'qr'}>
        <h2>QR campaigns ({qrCampaigns.length})</h2>
        {!siteSettings?.store?.publicUrlConfigured && <div className="admin-data-note admin-warning">Set `PUBLIC_SITE_URL` to the live HTTPS storefront domain before creating or downloading production QR codes.</div>}
        <form className="admin-coupon-form" onSubmit={createQrCampaign}>
          <label>Campaign name<input required minLength="2" maxLength="100" value={qrCampaignForm.name} onChange={(event) => setQrCampaignForm({ ...qrCampaignForm, name: event.target.value })}/></label>
          <label>Campaign type<select value={qrCampaignForm.type} onChange={(event) => setQrCampaignForm({ ...qrCampaignForm, type: event.target.value })}><option value="website">Website</option><option value="product">Product</option><option value="category">Category</option><option value="offer">Offer</option></select></label>
          <label className="wide">Internal destination path<input required maxLength="300" value={qrCampaignForm.targetPath} onChange={(event) => setQrCampaignForm({ ...qrCampaignForm, targetPath: event.target.value })} placeholder={qrCampaignForm.type === 'product' ? '/product/product-slug' : qrCampaignForm.type === 'category' ? '/category/Women%27s%20Fashion' : qrCampaignForm.type === 'offer' ? '/shop?filter=sale' : '/'}/></label>
          <p className="wide">Use a relative storefront path beginning with /. External destinations are rejected.</p>
          <button className="button button-dark" disabled={!siteSettings?.store?.publicUrlConfigured}>Create QR campaign</button>
        </form>
        <div className="admin-resource-list">{qrCampaigns.map((campaign) => <div key={campaign._id}>
          <span><b>{campaign.name}</b><small>{campaign.targetPath} · {campaign.scans} unique daily scans{campaign.lastScanAt ? ` · Last ${new Date(campaign.lastScanAt).toLocaleDateString('en-IN')}` : ''}</small></span>
          <div className="admin-resource-actions"><button onClick={() => previewQrCampaign(campaign)}>Preview</button><button disabled={!siteSettings?.store?.publicUrlConfigured} onClick={() => downloadQrAsset(campaign, 'png')}>PNG</button><button disabled={!siteSettings?.store?.publicUrlConfigured} onClick={() => downloadQrAsset(campaign, 'svg')}>SVG</button><button disabled={!siteSettings?.store?.publicUrlConfigured} onClick={() => downloadQrAsset(campaign, 'pdf')}>Print PDF</button><button onClick={() => editQrCampaign(campaign)}>Edit target</button><button onClick={() => toggleQrCampaign(campaign)}>{campaign.active ? 'Disable' : 'Enable'}</button><button onClick={() => deleteQrCampaign(campaign)}>Delete</button></div>
        </div>)}</div>
        {qrPreview && <div className="admin-qr-preview"><div><h3>{qrPreview.name}</h3><button type="button" onClick={() => setQrPreview(null)}>Close preview</button></div><img src={qrPreview.url} alt={`QR code preview for ${qrPreview.name}`}/><small>{siteSettings?.store?.publicUrl}</small></div>}
      </section>
      <section className="admin-panel" hidden={section !== 'products'}>
        <h2>Size guides ({sizeGuides.length})</h2>
        <form className="admin-coupon-form" onSubmit={saveSizeGuide}>
          <label>Product category<input required minLength="2" maxLength="60" value={sizeGuideForm.category} onChange={(event) => setSizeGuideForm({ ...sizeGuideForm, category: event.target.value })}/></label>
          <label className="wide">Measurements in centimetres (size:chest:waist:hip:height per line)<textarea required value={sizeGuideForm.measurements} onChange={(event) => setSizeGuideForm({ ...sizeGuideForm, measurements: event.target.value })} placeholder={'S:86:68:92:160\\nM:92:74:98:168'}/></label>
          <button className="button button-dark">{editingGuideId ? 'Save size guide' : 'Add size guide'}</button>
          {editingGuideId && <button type="button" className="button button-outline" onClick={() => { setEditingGuideId(''); setSizeGuideForm({ category: '', measurements: '' }) }}>Cancel edit</button>}
        </form>
        <div className="admin-resource-list">{sizeGuides.map((guide) => <div key={guide._id}><span><b>{guide.category}</b><small>{guide.measurements.length} sizes</small></span><button onClick={() => editSizeGuide(guide)}>Edit</button><button onClick={() => deleteSizeGuide(guide)}>Delete</button></div>)}</div>
      </section>
      <section className="admin-panel" hidden={section !== 'reviews'}>
        <h2>Product review moderation ({reviews.length})</h2>
        {reviews.length ? <div className="admin-resource-list">{reviews.map((review) => <article className="admin-return-card" key={review._id}>
          <div><b>{review.product?.name || 'Product'} · {'★'.repeat(review.rating)}</b><span>{review.title || 'Customer review'}</span><small>{review.user?.name || 'Customer'} · Order {review.order} · {new Date(review.createdAt).toLocaleDateString('en-IN')}</small><p>{review.body}</p></div>
          <div className="admin-resource-actions"><span className={review.approved ? 'resource-active' : 'resource-inactive'}>{review.approved ? 'Published' : 'Pending'}</span><button onClick={() => moderateReview(review, !review.approved)}>{review.approved ? 'Hide review' : 'Approve review'}</button></div>
        </article>)}</div> : <p className="empty-note">No customer reviews have been submitted.</p>}
      </section>
      <section className="admin-panel" hidden={section !== 'coupons'}>
        <h2>Coupons ({coupons.length})</h2>
        <form className="admin-coupon-form" onSubmit={createCoupon}>
          <label>Code<input required minLength="3" maxLength="40" value={couponForm.code} onChange={(event) => setCouponForm({ ...couponForm, code: event.target.value.toUpperCase() })}/></label>
          <label>Discount type<select value={couponForm.discountType} onChange={(event) => setCouponForm({ ...couponForm, discountType: event.target.value })}><option value="percentage">Percentage</option><option value="fixed">Fixed amount</option></select></label>
          <label>Discount value<input type="number" min="0.01" step="0.01" required value={couponForm.discountValue} onChange={(event) => setCouponForm({ ...couponForm, discountValue: event.target.value })}/></label>
          <label>Minimum order (₹)<input type="number" min="0" value={couponForm.minimumOrder} onChange={(event) => setCouponForm({ ...couponForm, minimumOrder: event.target.value })}/></label>
          <label>Usage limit (0 = unlimited)<input type="number" min="0" step="1" value={couponForm.usageLimit} onChange={(event) => setCouponForm({ ...couponForm, usageLimit: event.target.value })}/></label>
          <button className="button button-dark">Create coupon</button>
        </form>
        <div className="admin-resource-list">{coupons.map((coupon) => <div key={coupon._id}><span><b>{coupon.code}</b><small>{coupon.discountType === 'percentage' ? `${coupon.discountValue}% off` : `${formatPrice(coupon.discountValue)} off`} · Used {coupon.usedCount}{coupon.usageLimit ? ` / ${coupon.usageLimit}` : ''}</small></span><span className={coupon.active ? 'resource-active' : 'resource-inactive'}>{coupon.active ? 'Active' : 'Disabled'}</span><button onClick={() => toggleCoupon(coupon)}>{coupon.active ? 'Disable' : 'Enable'}</button></div>)}</div>
      </section>
      <section className="admin-panel" hidden={section !== 'returns'}>
        <h2>Returns & exchanges ({returnRequests.length})</h2>
        {returnRequests.length ? <div className="admin-resource-list">{returnRequests.map((request) => {
          const next = { requested: ['approved', 'rejected'], approved: ['processing'], processing: ['completed'] }[request.status] || []
          return <article className="admin-return-card" key={request._id}>
            <div><b>{request.requestType.toUpperCase()} · {request.order?.orderNumber}</b><span>{request.order?.items?.[request.orderItemIndex]?.name} · Size {request.order?.items?.[request.orderItemIndex]?.size} / {request.order?.items?.[request.orderItemIndex]?.color}</span><span>{request.reason} · Qty {request.quantity} · {request.status.toUpperCase()}</span><small>{request.user?.name} · {request.user?.mobile || request.user?.email}</small></div>
            {request.rejectionReason && <p className="form-error">{request.rejectionReason}</p>}
            <div className="admin-resource-actions">{next.map((status) => <button key={status} className={status === 'rejected' ? 'reject-order-button' : ''} onClick={() => updateReturnRequest(request, status)}>{status}</button>)}
              {request.requestType === 'return' && <><span>Refund: {request.refundStatus}</span>{request.refundStatus !== 'refunded' && <select aria-label="Update refund status" value={request.refundStatus} onChange={(event) => updateRefund(request, event.target.value)}><option value="pending">Pending</option><option value="processing">Processing</option><option value="refunded">Mark refunded…</option></select>}</>}
            </div>
          </article>
        })}</div> : <p className="empty-note">No return or exchange requests yet.</p>}
      </section>
      <section className="admin-panel" hidden={section !== 'inventory'}>
        <h2>Low stock alerts ({lowStockProducts.length})</h2>
        {lowStockProducts.length ? <div className="admin-resource-list">{lowStockProducts.map((product) => <div key={product._id}><span><b>{product.name}</b><small>{product.stock} units remaining · alert at {product.lowStockThreshold ?? 5}</small></span><button onClick={() => adjustStock(product)}>Adjust stock</button></div>)}</div> : <p className="empty-note">No products are below their stock alert threshold.</p>}
      </section>
      <section className="admin-panel" hidden={section !== 'inventory'}>
        <h2>Inventory movement history</h2>
        {stockMovements.length ? <div className="admin-resource-list">{stockMovements.slice(0, 100).map((movement) => <div key={movement._id}><span><b>{movement.product?.name || 'Product removed'} · {movement.size || '—'} / {movement.color || '—'}</b><small>{movement.reason} · {new Date(movement.createdAt).toLocaleString('en-IN')}</small></span><b className={movement.delta < 0 ? 'stock-down' : 'stock-up'}>{movement.delta > 0 ? '+' : ''}{movement.delta}</b></div>)}</div> : <p className="empty-note">Stock adjustments will appear here.</p>}
      </section>
      <section className="admin-panel" hidden={section !== 'newsletter'}>
        <h2>Newsletter subscribers ({newsletterSubscribers.length})</h2>
        <p>Only active subscribers are listed. Respect consent and include an unsubscribe link in any campaign.</p>
        <div className="admin-resource-list">{newsletterSubscribers.slice(0, 100).map((subscriber) => <div key={subscriber._id}><span>{subscriber.email}</span><small>{new Date(subscriber.createdAt).toLocaleDateString('en-IN')}</small></div>)}</div>
      </section>
    </div>
    <section className="admin-panel admin-page-panel" hidden={section !== 'banners'}>
      <div className="admin-panel-heading"><div><h2>{editingBannerId ? 'Edit website banner' : 'Create a website banner'}</h2><p>The first active banner by display order appears on the storefront home page.</p></div></div>
      <form className="admin-coupon-form admin-banner-form" onSubmit={saveBanner}>
        <label>Headline<input required minLength="2" maxLength="120" value={bannerForm.title} onChange={(event) => setBannerForm({ ...bannerForm, title: event.target.value })}/></label>
        <label>Button label<input maxLength="40" value={bannerForm.buttonText} onChange={(event) => setBannerForm({ ...bannerForm, buttonText: event.target.value })}/></label>
        <label className="wide">Supporting text<textarea maxLength="240" value={bannerForm.subtitle} onChange={(event) => setBannerForm({ ...bannerForm, subtitle: event.target.value })}/></label>
        <label>Storefront destination<input required maxLength="300" value={bannerForm.targetPath} onChange={(event) => setBannerForm({ ...bannerForm, targetPath: event.target.value })} placeholder="/shop"/></label>
        <label>Display order<input type="number" min="0" step="1" value={bannerForm.sortOrder} onChange={(event) => setBannerForm({ ...bannerForm, sortOrder: event.target.value })}/></label>
        <label className="wide">Banner image URL<input required type="url" value={bannerForm.image} onChange={(event) => setBannerForm({ ...bannerForm, image: event.target.value })}/></label>
        <label className="wide">Upload image from phone<input type="file" accept="image/*" disabled={uploading} onChange={(event) => uploadBannerImage(event.target.files?.[0])}/><small>{uploading ? 'Uploading image…' : 'Choose an image from your gallery or camera. Requires Cloudinary configuration.'}</small></label>
        <label className="admin-featured-toggle"><input type="checkbox" checked={bannerForm.active} onChange={(event) => setBannerForm({ ...bannerForm, active: event.target.checked })}/>Publish banner</label>
        <button className="button button-dark" disabled={uploading}>{editingBannerId ? 'Save banner' : 'Create banner'}</button>
        {editingBannerId && <button type="button" className="button button-outline" onClick={() => { setEditingBannerId(''); setBannerForm({ title: '', subtitle: '', image: '', buttonText: 'Shop now', targetPath: '/shop', sortOrder: '0', active: true }) }}>Cancel edit</button>}
      </form>
      {banners.length ? <div className="admin-resource-list">{banners.map((banner) => <article className="admin-banner-card" key={banner._id}><img src={banner.image} alt=""/><div><b>{banner.title}</b><small>{banner.subtitle || 'No supporting text'} · {banner.targetPath} · Order {banner.sortOrder}</small><span className={banner.active ? 'resource-active' : 'resource-inactive'}>{banner.active ? 'Published' : 'Hidden'}</span></div><div className="admin-resource-actions"><button onClick={() => editBanner(banner)}>Edit</button><button onClick={() => toggleBanner(banner)}>{banner.active ? 'Hide' : 'Publish'}</button><button onClick={() => deleteBanner(banner)}>Delete</button></div></article>)}</div> : <p className="empty-note">No banners created yet. The storefront will continue to show its default hero.</p>}
    </section>
    <section className="admin-panel admin-page-panel" hidden={section !== 'categories'}>
      <div className="admin-panel-heading"><h2>Product categories</h2><Link to="/admin/products">Manage products <ChevronRight size={15}/></Link></div>
      <p>Categories are derived from the catalogue. Choose a category to create a product in that collection.</p>
      <div className="admin-category-grid">{categorySummaries.map((category) => <article key={category.name}><div><span className="eyebrow">CATALOGUE CATEGORY</span><h3>{category.name}</h3></div><b>{category.total} products</b><small>{category.active} active · {category.total - category.active} inactive</small><button type="button" onClick={() => { setForm((value) => ({ ...value, category: category.name })); navigate('/admin/products') }}>Add product to category <ArrowRight size={14}/></button></article>)}</div>
      {!categorySummaries.length && <p className="empty-note">Categories will appear when products are added.</p>}
    </section>
    <section className="admin-panel admin-page-panel" hidden={section !== 'customers'}>
      <div className="admin-panel-heading"><div><h2>Customer directory</h2><small>{customers.length} customers loaded</small></div><label className="admin-table-search">Search customers<input type="search" value={customerQuery} onChange={(event) => setCustomerQuery(event.target.value)} placeholder="Name, email or mobile"/></label></div>
      {filteredCustomers.length ? <div className="admin-customer-list">{filteredCustomers.map((customer) => <details className="admin-customer-card" key={customer._id}>
        <summary><span className="admin-customer-avatar">{customer.profileImage ? <img src={customer.profileImage} alt=""/> : customer.name?.charAt(0)?.toUpperCase()}</span><span className="admin-customer-summary"><b>{customer.name}</b><small>{customer.email} · {customer.mobile || 'No mobile number'}</small></span><span className="admin-customer-purchase"><b>{formatPrice(customer.totalPurchases || 0)}</b><small>{customer.orders?.length || 0} orders</small></span><ChevronDown size={16}/></summary>
        <div className="admin-customer-details"><p><b>Customer since:</b> {new Date(customer.createdAt).toLocaleDateString('en-IN')} · <b>Referral code:</b> {customer.referralCode || 'Not assigned'}</p>
          {customer.addresses?.length > 0 && <div><b>Saved delivery addresses</b>{customer.addresses.map((address, index) => <p key={`${address.pincode}-${index}`}>{address.fullName} · {address.mobile} · {address.house}{address.street ? `, ${address.street}` : ''}, {address.city}, {address.state} {address.pincode}</p>)}</div>}
          <h3>Order history</h3>{customer.orders?.length ? customer.orders.map((order) => <div className="admin-customer-order" key={order._id}><span><b>{order.orderNumber}</b><small>{new Date(order.createdAt).toLocaleDateString('en-IN')} · {order.paymentMethod?.toUpperCase()} / {order.paymentStatus?.toUpperCase()}</small></span><span className={`order-status status-${order.status}`}>{orderStatusLabel(order.status)}</span><b>{formatPrice(order.total)}</b></div>) : <p>No orders recorded for this customer.</p>}
        </div>
      </details>)}</div> : <p className="empty-note">No customers match this search.</p>}
    </section>
    <section className="admin-panel admin-page-panel" hidden={section !== 'invoices'}>
      <div className="admin-panel-heading"><div><h2>Order invoices</h2><p>Generate invoices from real order records.</p></div></div>
      {orders.length ? <div className="admin-invoice-list">{orders.map((order) => <div key={order._id}><div><b>{order.orderNumber}</b><small>{order.customer?.name} · {new Date(order.createdAt).toLocaleDateString('en-IN')}</small></div><span className={`order-status status-${order.status}`}>{orderStatusLabel(order.status)}</span><b>{formatPrice(order.total)}</b><button type="button" className="invoice-download-button" onClick={() => downloadInvoice(order)}><Download size={15}/>Download PDF</button></div>)}</div> : <p className="empty-note">Invoices will be available after orders are placed.</p>}
    </section>
    <section className="admin-panel admin-page-panel" hidden={section !== 'notifications'}>
      <div className="admin-panel-heading"><div><h2>Operational notifications</h2><p>Live alerts derived from pending orders, stock levels and return requests.</p></div><button type="button" onClick={load}>Refresh alerts</button></div>
      {adminAlerts.length ? <div className="admin-alert-list">{adminAlerts.map((alert) => <article key={alert.id} className={`admin-alert-card alert-${alert.priority}`}><span className="admin-alert-icon">{alert.type === 'order' ? <ClipboardList size={18}/> : alert.type === 'inventory' ? <Boxes size={18}/> : <RotateCcw size={18}/>}</span><div><b>{alert.title}</b><small>{alert.detail}{alert.createdAt ? ` · ${new Date(alert.createdAt).toLocaleString('en-IN')}` : ''}</small></div><Link to={alert.href}>Review <ArrowRight size={14}/></Link></article>)}</div> : <p className="empty-note">There are no active operational alerts.</p>}
    </section>
    <section className="admin-panel admin-page-panel" hidden={section !== 'loyalty'}>
      <div className="admin-panel-heading"><div><h2>Referral & loyalty</h2><p>Balances and rewards calculated from the MongoDB loyalty ledger.</p></div></div>
      <div className="admin-analytics-summary"><span>Points issued<b>{loyaltySummary?.metrics?.pointsIssued || 0}</b></span><span>Customers with points<b>{loyaltySummary?.metrics?.customersWithPoints || 0}</b></span><span>Referred customers<b>{loyaltySummary?.metrics?.referredCustomers || 0}</b></span><span>Ledger entries<b>{loyaltySummary?.metrics?.transactions || 0}</b></span></div>
      <p className="admin-data-note">Reward configuration is environment-managed. Points per rupee: {loyaltySummary?.rewardSettings?.pointsPerRupee ?? 0}; referral bonus: {loyaltySummary?.rewardSettings?.referralPoints ?? 0}. Delivered-order retries are available from the Orders workspace.</p>
      {loyaltySummary?.customers?.length ? <div className="admin-resource-list">{loyaltySummary.customers.map((entry) => <div key={entry._id}><span><b>{entry.customer?.name || 'Customer'}</b><small>{entry.customer?.email || 'Account'} · {entry.transactions} ledger entries</small></span><b>{entry.points} points</b></div>)}</div> : <p className="empty-note">No loyalty ledger entries yet.</p>}
    </section>
    <section className="admin-panel admin-page-panel" hidden={section !== 'settings'}>
      <div className="admin-panel-heading"><div><h2>Website settings</h2><p>Secret integrations remain server-managed. Delivery pricing is editable here.</p></div></div>
      {siteSettings && <>
        <div className="admin-settings-grid"><article><small>Store name</small><b>{siteSettings.store.name}</b></article><article><small>Public storefront URL</small><b>{siteSettings.store.publicUrl || 'Not configured'}</b><span className={siteSettings.store.publicUrlConfigured ? 'resource-active' : 'resource-inactive'}>{siteSettings.store.publicUrlConfigured ? 'Live HTTPS domain verified' : 'Set a production HTTPS domain for QR codes'}</span></article><article><small>Returns window</small><b>{siteSettings.policies.returnWindowDays} days</b></article><article><small>Loyalty points per rupee</small><b>{siteSettings.policies.loyaltyPointsPerRupee}</b></article><article><small>Referral reward points</small><b>{siteSettings.policies.referralRewardPoints}</b></article></div>
        <h3 className="admin-subhead">Integration readiness</h3><div className="admin-resource-list">{[['Cloudinary image uploads', siteSettings.integrations.cloudinaryConfigured], ['Online payment verification', siteSettings.integrations.onlinePaymentsConfigured], ['Password reset email', siteSettings.integrations.passwordResetEmailConfigured]].map(([label, enabled]) => <div key={label}><span>{label}</span><b className={enabled ? 'resource-active' : 'resource-inactive'}>{enabled ? 'Configured' : 'Not configured'}</b></div>)}</div>
        <p className="admin-data-note">{siteSettings.management}</p>
      </>}
      <form className="admin-profile-form delivery-policy-form" onSubmit={saveDeliveryPolicy}>
        <h3>Delivery charges & policies</h3>
        <label>Standard delivery charge (₹)<input type="number" min="0" max="10000000" step="0.01" required value={deliveryForm.standardCharge} onChange={(event) => setDeliveryForm({ ...deliveryForm, standardCharge: event.target.value })}/></label>
        <label>Free delivery threshold (₹)<input type="number" min="0" max="10000000" step="0.01" required value={deliveryForm.freeDeliveryThreshold} onChange={(event) => setDeliveryForm({ ...deliveryForm, freeDeliveryThreshold: event.target.value })}/></label>
        <small>Set the threshold to 0 to disable free delivery.</small>
        <label>Customer-facing delivery policy<textarea maxLength="500" rows="3" value={deliveryForm.policyText} onChange={(event) => setDeliveryForm({ ...deliveryForm, policyText: event.target.value })}/></label>
        <button className="button button-dark">Save delivery policy</button>
      </form>
    </section>
    <section className="admin-panel admin-page-panel" hidden={section !== 'profile'}>
      <div className="admin-panel-heading"><div><h2>Administrator profile</h2><p>Account identity and password security.</p></div></div>
      <div className="admin-profile-summary"><span>{user?.name?.charAt(0)?.toUpperCase()}</span><div><b>{user?.name}</b><small>{user?.email}</small><small>Role: {user?.role?.toUpperCase()}</small></div></div>
      <form className="admin-profile-form" onSubmit={updateAdminPassword}><h3>Change administrator password</h3><label>Current password<input type="password" autoComplete="current-password" minLength="8" required value={adminPassword.currentPassword} onChange={(event) => setAdminPassword({ ...adminPassword, currentPassword: event.target.value })}/></label><label>New password<input type="password" autoComplete="new-password" minLength="8" required value={adminPassword.newPassword} onChange={(event) => setAdminPassword({ ...adminPassword, newPassword: event.target.value })}/></label><label>Confirm new password<input type="password" autoComplete="new-password" minLength="8" required value={adminPassword.confirmPassword} onChange={(event) => setAdminPassword({ ...adminPassword, confirmPassword: event.target.value })}/></label><button className="button button-dark">Update password</button></form>
    </section>
    </main>
  </div>
}

function InfoPage({ page }) {
  const { slug } = useParams()
  const title = page === 'about' ? 'About UNIQUE COLLECTION' : page === 'contact' ? 'We’re here for you.' : ({
    returns: 'Returns & exchanges',
    privacy: 'Privacy policy',
    terms: 'Terms & conditions',
  }[slug] || 'Information')
  return <main className="info-page"><span className="eyebrow">UNIQUE COLLECTION</span><h1>{title}</h1>{page === 'about' ? <p>We believe getting dressed should feel easy, personal and a little joyful. UNIQUE COLLECTION brings together thoughtfully chosen clothing for everyday moments, for the whole family.</p> : page === 'contact' ? <><p>Questions about sizing, an order, or finding the right piece? Send us a message and our team will be happy to help.</p>{shopPhone && <p>Phone: <a href={`tel:${shopPhone}`}>{shopPhone}</a></p>}{shopAddress && <p>Visit us: {shopAddress}</p>}{waNumber && <button className="button button-dark" onClick={() => whatsapp('Hi UNIQUE COLLECTION! I have a question.')}>Message us on WhatsApp <ArrowUpRight size={16} /></button>}</> : <p>{slug === 'returns' ? 'For help with an exchange or return, please contact our team with your order number. Eligibility and timelines will be confirmed by the shop before your order is placed.' : slug === 'privacy' ? 'We use the details you provide only to manage your account, process orders, arrange delivery and respond to support requests. We do not display your personal details publicly.' : 'Product availability, prices and order acceptance are confirmed by UNIQUE COLLECTION. Online payments are considered complete only after payment verification. Please contact the shop if you need help with an order or these terms.'}</p>}</main>
}

function Footer() {
  return <footer className="site-footer"><div className="footer-main"><div className="footer-brand"><Link to="/" className="brand footer-logo"><span className="brand-monogram">UC</span><span>UNIQUE<span className="brand-second">COLLECTION</span></span></Link><p>Your Style, Your Collection.</p><a href={shopInstagram} className="instagram-link" target="_blank" rel="noreferrer"><Instagram size={18} /> Instagram</a></div><div className="footer-col"><b>Explore</b><Link to="/about">About us</Link><Link to="/shop">Shop all</Link><Link to="/offers">Offers</Link><Link to="/category/Women's%20Fashion">Women</Link><Link to="/category/Men's%20Fashion">Men</Link><Link to="/category/Kids'%20Fashion">Kids</Link></div><div className="footer-col"><b>Here to help</b><Link to="/contact">Contact us</Link><Link to="/account">My account & orders</Link>{shopPhone && <a href={`tel:${shopPhone}`}>{shopPhone}</a>}{shopAddress && <span>{shopAddress}</span>}<Link to="/policies/returns">Returns & exchanges</Link><Link to="/policies/privacy">Privacy policy</Link><Link to="/policies/terms">Terms & conditions</Link></div><div className="footer-newsletter"><b>A note from us</b><p>New arrivals, little surprises and all things good style.</p><Link to="/shop" className="text-link">Come on in <ArrowRight size={16} /></Link></div></div><div className="footer-bottom"><span>© 2026 UNIQUE COLLECTION. All rights reserved.</span><span>Made for your everyday, in India.</span></div></footer>
}

export default App
