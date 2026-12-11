import { useEffect, useState } from 'react'
import { ArrowRight, Download, Eye, EyeOff, Package, Heart, ShoppingBag, UserRound, MapPin, Headphones, RotateCcw, ShieldCheck, Truck, Pencil, ChevronRight, CreditCard, X, Gift, Copy } from 'lucide-react'
import { Link, useLocation, useNavigate, useSearchParams } from 'react-router-dom'
import api from './api'
import { useAuth } from './AuthContext'

export function LoginPage() {
  const { login } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [params, setParams] = useSearchParams()
  const mode = params.get('reset') ? 'reset' : params.get('mode') === 'forgot' ? 'forgot' : 'login'
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [form, setForm] = useState({ email: '', password: '' })
  const [confirmPassword, setConfirmPassword] = useState('')
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const [loading, setLoading] = useState(false)

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    setMessage('')
    if (mode === 'reset') {
      if (form.password.length < 8) return setError('Password must be at least 8 characters.')
      if (form.password !== confirmPassword) return setError('Passwords do not match.')
      setLoading(true)
      try {
        const { data } = await api.post('/auth/reset-password', { token: params.get('reset'), password: form.password })
        setMessage(data.message)
        setParams({})
      } catch (requestError) {
        setError(requestError.response?.data?.message || 'Could not reset your password.')
      } finally {
        setLoading(false)
      }
      return
    }
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) return setError('Enter a valid email address.')
    if (mode === 'forgot') {
      setLoading(true)
      try {
        const { data } = await api.post('/auth/forgot-password', { email: form.email })
        setMessage(data.message)
      } catch (requestError) {
        setError(requestError.response?.data?.message || 'Could not send a reset email.')
      } finally {
        setLoading(false)
      }
      return
    }
    if (!form.password) return setError('Enter your password.')
    setLoading(true)
    try {
      await login({ email: form.email, password: form.password, rememberMe })
      navigate(location.state?.from || '/', { replace: true })
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Login failed. Please try again.')
    } finally {
      setLoading(false)
    }
  }

  return <main className="auth-page"><div className="auth-card"><span className="eyebrow">UNIQUE COLLECTION</span><h1>{mode === 'forgot' ? 'Reset password' : mode === 'reset' ? 'Choose a new password' : 'Welcome back.'}</h1><p>{mode === 'forgot' ? 'Enter your email to receive a password reset link.' : mode === 'reset' ? 'Enter and confirm your new password.' : 'Sign in to view your orders and favourites.'}</p><form onSubmit={submit}>{mode !== 'reset' && <label>Email address<input type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label>} {(mode === 'login' || mode === 'reset') && <label>{mode === 'reset' ? 'New password' : 'Password'}<div className="password-field"><input type={showPassword ? 'text' : 'password'} autoComplete={mode === 'reset' ? 'new-password' : 'current-password'} required value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label>}{mode === 'reset' && <label>Confirm password<input type={showPassword ? 'text' : 'password'} autoComplete="new-password" required value={confirmPassword} onChange={(e) => setConfirmPassword(e.target.value)} /></label>}<div className="auth-options">{mode === 'login' ? <><label className="remember-option"><input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} />Remember me</label><button type="button" onClick={() => setParams({ mode: 'forgot' })}>Forgot password?</button></> : <button type="button" onClick={() => setParams({})}>Back to login</button>}</div>{error && <p className="auth-error" role="alert">{error}</p>}{message && <p className="auth-success" role="status">{message}</p>}<button className="button button-dark auth-submit" disabled={loading}>{loading ? 'Please wait…' : mode === 'forgot' ? 'Send reset link' : mode === 'reset' ? 'Update password' : 'Login'}<ArrowRight size={16} /></button></form><div className="auth-switch">New to UNIQUE COLLECTION? <Link to="/signup">Create an account</Link></div></div></main>
}

export function SignupPage() {
  const { register } = useAuth()
  const navigate = useNavigate()
  const location = useLocation()
  const [params] = useSearchParams()
  const [showPassword, setShowPassword] = useState(false)
  const [rememberMe, setRememberMe] = useState(true)
  const [form, setForm] = useState({ name: '', email: '', mobile: '', password: '', confirmPassword: '', referralCode: '' })
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(false)

  useEffect(() => {
    const referralCode = params.get('ref')
    if (referralCode) setForm((value) => ({ ...value, referralCode: value.referralCode || referralCode.toUpperCase() }))
  }, [params])

  const submit = async (event) => {
    event.preventDefault()
    setError('')
    if (form.name.trim().length < 2) return setError('Enter your full name.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(form.email)) return setError('Enter a valid email address.')
    if (!/^[0-9+ ()-]{10,16}$/.test(form.mobile)) return setError('Enter a valid mobile number.')
    if (form.password.length < 8) return setError('Password must be at least 8 characters.')
    if (form.password !== form.confirmPassword) return setError('Passwords do not match.')
    setLoading(true)
    try {
      await register({ ...form, rememberMe })
      navigate(location.state?.from || '/account', { replace: true })
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not create your account.')
    } finally {
      setLoading(false)
    }
  }

  return <main className="auth-page"><div className="auth-card signup-card"><span className="eyebrow">YOUR STYLE STARTS HERE</span><h1>Create account</h1><p>Save your favourites and keep track of every order.</p><form onSubmit={submit}><label>Full name<input type="text" autoComplete="name" required value={form.name} onChange={(e) => setForm({ ...form, name: e.target.value })} /></label><label>Email address<input type="email" autoComplete="email" required value={form.email} onChange={(e) => setForm({ ...form, email: e.target.value })} /></label><label>Mobile number<input type="tel" autoComplete="tel" required value={form.mobile} onChange={(e) => setForm({ ...form, mobile: e.target.value })} /></label><label>Referral code (optional)<input maxLength="24" autoCapitalize="characters" value={form.referralCode} onChange={(e) => setForm({ ...form, referralCode: e.target.value.toUpperCase() })} /></label><label>Password<div className="password-field"><input type={showPassword ? 'text' : 'password'} autoComplete="new-password" required minLength="8" value={form.password} onChange={(e) => setForm({ ...form, password: e.target.value })} /><button type="button" onClick={() => setShowPassword((value) => !value)} aria-label={showPassword ? 'Hide password' : 'Show password'}>{showPassword ? <EyeOff size={18} /> : <Eye size={18} />}</button></div></label><label>Confirm password<input type={showPassword ? 'text' : 'password'} autoComplete="new-password" required minLength="8" value={form.confirmPassword} onChange={(e) => setForm({ ...form, confirmPassword: e.target.value })} /></label><label className="remember-option signup-remember"><input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} />Keep me signed in</label>{error && <p className="auth-error" role="alert">{error}</p>}<button className="button button-dark auth-submit" disabled={loading}>{loading ? 'Creating account…' : 'Create account'}<ArrowRight size={16} /></button></form><div className="auth-switch">Already have an account? <Link to="/login">Login</Link></div></div></main>
}

export function AccountPage() {
  const { user } = useAuth()
  const [orders, setOrders] = useState([])
  const [error, setError] = useState('')
  const [loading, setLoading] = useState(true)
  const [wishlistCount, setWishlistCount] = useState(0)
  const [cartCount, setCartCount] = useState(0)
  const [loyalty, setLoyalty] = useState(null)
  const [loyaltyError, setLoyaltyError] = useState('')
  const [copiedReferral, setCopiedReferral] = useState(false)

  useEffect(() => {
    const cart = JSON.parse(localStorage.getItem('uc-cart') || '[]')
    setCartCount(cart.reduce((sum, item) => sum + Number(item.quantity || 0), 0))
    setWishlistCount((user?.wishlist || []).length)
    Promise.all([api.get('/orders/mine'), api.get('/auth/me')])
      .then(([orderResponse, meResponse]) => {
        setOrders(orderResponse.data.orders || [])
        setWishlistCount((meResponse.data.user?.wishlist || []).length)
      })
      .catch((requestError) => setError(requestError.response?.data?.message || 'Could not load your account.'))
      .finally(() => setLoading(false))
    api.get('/loyalty/mine')
      .then(({ data }) => setLoyalty(data))
      .catch((requestError) => setLoyaltyError(requestError.response?.data?.message || 'Could not load your rewards.'))
  }, [])

  const copyReferralLink = async () => {
    try {
      await navigator.clipboard.writeText(loyalty.referralUrl)
      setCopiedReferral(true)
      setLoyaltyError('')
    } catch {
      setLoyaltyError('Copy was blocked by the browser. Select and copy the referral link.')
    }
  }

  const completedProfile = [user?.name, user?.email, user?.mobile, user?.addresses?.length].filter(Boolean).length
  const cards = [
    { title: 'My Orders', value: `${orders.length} order${orders.length === 1 ? '' : 's'}`, detail: 'View, track and manage', to: '/orders', icon: Package },
    { title: 'My Wishlist', value: `${wishlistCount} saved`, detail: 'Your favourite pieces', to: '/wishlist', icon: Heart },
    { title: 'My Cart', value: `${cartCount} item${cartCount === 1 ? '' : 's'}`, detail: 'Continue your shopping', to: '/cart', icon: ShoppingBag },
    { title: 'My Profile', value: `${Math.round((completedProfile / 4) * 100)}% complete`, detail: 'Personal account details', to: '/profile', icon: UserRound },
  ]

  return <main className="account-dashboard">
    <div className="dashboard-shell">
      <aside className="dashboard-sidebar">
        <div className="customer-identity"><div className="customer-avatar">{user?.profileImage ? <img src={user.profileImage} alt="" /> : user?.name?.charAt(0)?.toUpperCase()}</div><div><b>{user?.name}</b><span>{user?.email}</span></div></div>
        <nav className="dashboard-menu">
          <Link className="active" to="/account"><UserRound size={18}/>Overview</Link>
          <Link to="/orders"><Package size={18}/>My Orders</Link>
          <Link to="/wishlist"><Heart size={18}/>My Wishlist</Link>
          <Link to="/profile"><ShieldCheck size={18}/>My Profile</Link>
          <Link to="/addresses"><MapPin size={18}/>My Addresses</Link>
          <Link to="/cart"><ShoppingBag size={18}/>Shopping Cart</Link>
          <Link to="/contact"><Headphones size={18}/>Help & Support</Link>
          <Link to="/policies/returns"><RotateCcw size={18}/>Returns & Refunds</Link>
        </nav>
      </aside>
      <section className="dashboard-main">
        <header className="dashboard-welcome"><div><span className="eyebrow">YOUR ACCOUNT</span><h1>Hello, {user?.name?.split(' ')[0]}!</h1><p>Welcome back to UNIQUE COLLECTION.</p></div><Link to="/profile" className="edit-profile-button"><Pencil size={15}/>Edit Profile</Link></header>
        {error && <div className="dashboard-error" role="alert">{error}</div>}
        {loading ? <div className="dashboard-grid">{[1,2,3,4].map((item) => <div className="dashboard-card skeleton-card" key={item}/>)}</div> : <div className="dashboard-grid">{cards.map((card) => { const Icon = card.icon; return <Link className="dashboard-card" to={card.to} key={card.title}><div className="dashboard-card-icon"><Icon size={21}/></div><div><span>{card.title}</span><b>{card.value}</b><small>{card.detail}</small></div><ChevronRight className="card-arrow" size={18}/></Link> })}</div>}
        <section className="customer-loyalty-panel">
          <div className="dashboard-section-heading"><div><span className="eyebrow">CUSTOMER REWARDS</span><h2><Gift size={20}/> Loyalty & referrals</h2></div><b className="loyalty-points-total">{loyalty?.points ?? '—'} points</b></div>
          {loyaltyError && <p className="dashboard-error" role="alert">{loyaltyError}</p>}
          {loyalty ? <>
            <p>Share your referral code. Rewards are added after a referred customer’s first order is delivered.</p>
            <div className="referral-link-row"><input aria-label="Your referral link" readOnly value={loyalty.referralUrl}/><button type="button" className="button button-outline" onClick={copyReferralLink}><Copy size={15}/>{copiedReferral ? 'Copied' : 'Copy link'}</button></div>
            <small className="referral-summary">Code <b>{loyalty.referralCode}</b> · {loyalty.referrals} referral{loyalty.referrals === 1 ? '' : 's'}</small>
            {loyalty.transactions.length > 0 && <div className="loyalty-history">{loyalty.transactions.slice(0, 5).map((transaction) => <div key={transaction._id}><span>{transaction.reason}{transaction.order?.orderNumber ? ` · ${transaction.order.orderNumber}` : ''}</span><b>+{transaction.points}</b></div>)}</div>}
            {!loyalty.rewardSettings.pointsPerRupee && !loyalty.rewardSettings.referralPoints && <small className="referral-summary">Points rewards are currently disabled by the store.</small>}
          </> : !loyaltyError && <div className="orders-loading"><div/></div>}
        </section>
        <section className="dashboard-orders"><div className="dashboard-section-heading"><div><span className="eyebrow">RECENT ACTIVITY</span><h2>My Orders</h2></div>{orders.length > 0 && <Link to="/orders" className="text-link">View all orders <ChevronRight size={15}/></Link>}</div>
          {loading ? <div className="order-history-card skeleton-order"/> : error ? null : orders.length ? orders.slice(0, 3).map((order) => <div className="order-history-card" key={order._id}><div className="order-product-thumb"><img src={order.items?.[0]?.image || ''} alt={order.items?.[0]?.name || 'Order item'} /></div><div className="order-summary-block"><span>Order {order.orderNumber}</span><b>{order.items?.[0]?.name || 'UNIQUE COLLECTION order'}{order.items?.length > 1 ? ` +${order.items.length - 1} more` : ''}</b><small>{new Date(order.createdAt).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' })}</small></div><div className="order-status-block"><span className={`order-status status-${order.status}`}>{order.status?.replaceAll('_',' ')}</span><b>₹{Number(order.total).toLocaleString('en-IN')}</b><small>{order.paymentMethod?.toUpperCase()}</small></div><Link className="order-view-link" to={`/orders?order=${order._id}`}>View details <ChevronRight size={14}/></Link></div>) : <div className="account-empty"><div className="empty-icon"><Package size={28}/></div><h3>You haven't placed any orders yet.</h3><p>Discover pieces made for your everyday.</p><Link className="button button-dark" to="/shop">Start Shopping <ArrowRight size={16}/></Link></div>}
        </section>
        <section className="account-management"><div className="dashboard-section-heading"><div><span className="eyebrow">ACCOUNT SETTINGS</span><h2>Manage your account</h2></div></div><div className="management-grid">
          {[['My Profile','Personal details and password',ShieldCheck,'/profile'],['My Addresses','Saved delivery locations',MapPin,'/addresses'],['My Wishlist','Saved favourite pieces',Heart,'/wishlist'],['Shopping Cart','Items ready to order',ShoppingBag,'/cart'],['Help & Support','Get help with an order',Headphones,'/contact'],['Returns & Refunds','Request or review a return',RotateCcw,'/policies/returns']].map(([title,detail,Icon,to]) => <Link className="management-card" to={to} key={title}><Icon size={20}/><div><b>{title}</b><span>{detail}</span></div><ChevronRight size={17}/></Link>)}
        </div></section>
      </section>
    </div>
  </main>
}

export function ProfilePage() {
  const { user, refreshUser } = useAuth()
  const [form, setForm] = useState({ name: '', mobile: '', profileImage: '' })
  const [password, setPassword] = useState({ currentPassword: '', newPassword: '', confirmPassword: '' })
  const [message, setMessage] = useState('')
  const [error, setError] = useState('')
  useEffect(() => {
    setForm({ name: user?.name || '', mobile: user?.mobile || '', profileImage: user?.profileImage || '' })
  }, [user])
  const saveProfile = async (event) => {
    event.preventDefault(); setError(''); setMessage('')
    try { await api.patch('/auth/profile', form); await refreshUser(); setMessage('Profile updated successfully.') } catch (requestError) { setError(requestError.response?.data?.message || 'Could not update your profile.') }
  }
  const savePassword = async (event) => {
    event.preventDefault(); setError(''); setMessage('')
    if (password.newPassword !== password.confirmPassword) return setError('New passwords do not match.')
    try { const { data } = await api.patch('/auth/password', { currentPassword: password.currentPassword, newPassword: password.newPassword }); setPassword({ currentPassword:'',newPassword:'',confirmPassword:'' }); setMessage(data.message) } catch (requestError) { setError(requestError.response?.data?.message || 'Could not change your password.') }
  }
  return <main className="account-form-page"><div className="account-breadcrumb"><Link to="/account">My Account</Link><span>/</span><b>My Profile</b></div><div className="account-form-heading"><span className="eyebrow">CUSTOMER PROFILE</span><h1>Profile & Security</h1></div>{error && <div className="dashboard-error">{error}</div>}{message && <div className="dashboard-success">{message}</div>}<div className="profile-layout"><form className="profile-form-card" onSubmit={saveProfile}><h2>Personal details</h2><div className="profile-photo-row"><div className="customer-avatar large">{form.profileImage ? <img src={form.profileImage} alt="" /> : user?.name?.charAt(0)?.toUpperCase()}</div><div><b>Profile photo</b><small>Add a public image URL</small></div></div><label>Full name<input value={form.name} onChange={(e)=>setForm({...form,name:e.target.value})} required /></label><label>Email address<input value={user?.email || ''} disabled /></label><label>Mobile number<input value={form.mobile} onChange={(e)=>setForm({...form,mobile:e.target.value})} required /></label><label>Profile image URL<input type="url" value={form.profileImage} onChange={(e)=>setForm({...form,profileImage:e.target.value})} placeholder="https://" /></label><button className="button button-dark">Save changes</button></form><form className="profile-form-card" onSubmit={savePassword}><h2>Change password</h2><label>Current password<input type="password" value={password.currentPassword} onChange={(e)=>setPassword({...password,currentPassword:e.target.value})} required /></label><label>New password<input type="password" minLength="8" value={password.newPassword} onChange={(e)=>setPassword({...password,newPassword:e.target.value})} required /></label><label>Confirm new password<input type="password" minLength="8" value={password.confirmPassword} onChange={(e)=>setPassword({...password,confirmPassword:e.target.value})} required /></label><button className="button button-outline">Update password</button></form></div></main>
}

export function OrdersPage() {
  const [orders, setOrders] = useState([])
  const [returns, setReturns] = useState([])
  const [notifications, setNotifications] = useState([])
  const [error, setError] = useState('')
  const [notice, setNotice] = useState('')
  const [loading, setLoading] = useState(true)
  const [params, setParams] = useSearchParams()
  const selectedId = params.get('order')
  useEffect(() => {
    Promise.all([api.get('/orders/mine'), api.get('/returns/mine'), api.get('/notifications/mine')])
      .then(([orderResponse, returnResponse, notificationResponse]) => {
        setOrders(orderResponse.data.orders || [])
        setReturns(returnResponse.data.requests || [])
        setNotifications(notificationResponse.data.notifications || [])
      })
      .catch((requestError) => setError(requestError.response?.data?.message || 'Could not load your order information.'))
      .finally(() => setLoading(false))
  }, [])
  const selected = orders.find((order) => order._id === selectedId)
  const downloadInvoice = async (order) => {
    try {
      const { data } = await api.get(`/orders/mine/${order._id}/invoice`, { responseType: 'blob' })
      const url = URL.createObjectURL(data)
      const anchor = document.createElement('a')
      anchor.href = url
      anchor.download = `${order.orderNumber}.pdf`
      anchor.click()
      URL.revokeObjectURL(url)
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not download the invoice.') }
  }
  const requestReturn = async (order, item, orderItemIndex, requestType) => {
    const reason = window.prompt(`Why would you like to request this ${requestType}?`)
    if (reason === null) return
    if (reason.trim().length < 3) return setError('Please enter a reason of at least 3 characters.')
    const quantity = Number(window.prompt(`How many of this item (maximum ${item.quantity})?`, '1'))
    if (!Number.isInteger(quantity) || quantity < 1 || quantity > item.quantity) return setError('Enter a valid quantity for this order item.')
    let exchangeSize = ''
    if (requestType === 'exchange') {
      exchangeSize = window.prompt('What size would you like?') || ''
      if (!exchangeSize.trim()) return setError('An exchange size is required.')
    }
    try {
      const { data } = await api.post(`/orders/mine/${order._id}/returns`, { orderItemIndex, requestType, quantity, reason: reason.trim(), ...(exchangeSize ? { exchangeSize: exchangeSize.trim() } : {}) })
      setReturns((items) => [{ ...data.request, order: { _id: order._id, orderNumber: order.orderNumber } }, ...items])
      setNotice('Your return or exchange request was submitted for review.')
      setError('')
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not submit this request.') }
  }
  const markNotificationRead = async (notification) => {
    try {
      const { data } = await api.patch(`/notifications/mine/${notification._id}/read`)
      setNotifications((items) => items.map((item) => item._id === notification._id ? data.notification : item))
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not update this notification.') }
  }
  const markAllRead = async () => {
    try {
      await api.post('/notifications/mine/read-all')
      setNotifications((items) => items.map((item) => ({ ...item, readAt: item.readAt || new Date().toISOString() })))
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not update notifications.') }
  }
  const cancelOrder = async (order) => {
    if (!window.confirm(`Cancel order ${order.orderNumber}?`)) return
    try {
      const { data } = await api.patch(`/orders/mine/${order._id}/cancel`)
      setOrders((items) => items.map((item) => item._id === order._id ? data.order : item))
      setError('')
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not cancel this order.') }
  }
  const buyAgain = async (order) => {
    try {
      const products = await Promise.all(order.items.map(async (item) => {
        const { data } = await api.get(`/products/${item.product}`)
        return { product: data.product, item }
      }))
      products.forEach(({ product, item }) => addToCart?.(product, { size: item.size, color: item.color, quantity: item.quantity }))
    } catch (requestError) { setError(requestError.response?.data?.message || 'Some order items are no longer available.') }
  }
  return <main className="account-form-page">
    <div className="account-breadcrumb"><Link to="/account">My Account</Link><span>/</span><b>My Orders</b></div>
    <div className="account-form-heading"><span className="eyebrow">ORDER HISTORY</span><h1>{selected ? 'Order details' : 'My Orders'}</h1></div>
    {error && <div className="dashboard-error" role="alert">{error}</div>}
    {notice && <div className="dashboard-success" role="status">{notice}</div>}
    {notifications.length > 0 && <section className="customer-notifications">
      <div><h2>Order updates</h2>{notifications.some((item) => !item.readAt) && <button onClick={markAllRead}>Mark all read</button>}</div>
      {notifications.slice(0, 10).map((notification) => <article className={notification.readAt ? '' : 'notification-unread'} key={notification._id}>
        <span><b>{notification.title}</b><small>{notification.message} · {new Date(notification.createdAt).toLocaleString('en-IN')}</small></span>
        {!notification.readAt && <button onClick={() => markNotificationRead(notification)}>Mark read</button>}
      </article>)}
    </section>}
    {selected && <div className="order-detail-panel">
      <button className="order-back-link" onClick={() => setParams({})}>← All orders</button>
      <div className="order-detail-heading"><div><span>Order ID</span><b>{selected.orderNumber}</b></div><span className={`order-status status-${selected.status}`}>{selected.status?.replaceAll('_', ' ')}</span></div>
      <p>Placed {new Date(selected.createdAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })} · {selected.paymentMethod?.toUpperCase()} · Payment {selected.paymentStatus?.toUpperCase()}</p>
      {selected.confirmedAt && <p>Confirmed {new Date(selected.confirmedAt).toLocaleDateString('en-IN', { day: '2-digit', month: 'long', year: 'numeric' })}</p>}
      {selected.rejectionReason && <p className="form-error">Rejection reason: {selected.rejectionReason}</p>}
      <h3>Delivery information</h3><p>{selected.customer?.name} · {selected.customer?.mobile}<br />{selected.customer?.address}, {selected.customer?.city}, {selected.customer?.state} {selected.customer?.pincode}</p>
      {selected.statusHistory?.length > 0 && <div className="order-status-history"><b>Order timeline</b>{selected.statusHistory.map((entry, index) => <p key={`${entry.status}-${index}`}><span>{entry.status?.replaceAll('_', ' ').toUpperCase()}</span><small>{entry.note} · {new Date(entry.changedAt).toLocaleString('en-IN')}</small></p>)}</div>}
      {selected.items?.map((item, index) => {
        const request = returns.find((entry) => entry.order?._id === selected._id && entry.orderItemIndex === index)
        const itemRow = <div className="order-detail-item" key={`${item.product}-${index}`}><img src={item.image} alt={item.name}/><span><b>{item.name}</b><small>Size {item.size} · {item.color} · Qty {item.quantity}</small>{selected.status === 'delivered' && (request ? <small>Return/exchange request: {request.status}</small> : <span className="customer-return-actions"><button onClick={() => requestReturn(selected, item, index, 'return')}>Request return</button><button onClick={() => requestReturn(selected, item, index, 'exchange')}>Request exchange</button></span>)}</span><b>₹{Number(item.price * item.quantity).toLocaleString('en-IN')}</b></div>
        return itemRow
      })}
      <div className="order-detail-totals"><span>Subtotal <b>₹{Number(selected.subtotal).toLocaleString('en-IN')}</b></span>{selected.discount > 0 && <span>Discount <b>−₹{Number(selected.discount).toLocaleString('en-IN')}</b></span>}<span>Delivery charges <b>₹{Number(selected.deliveryCharges || 0).toLocaleString('en-IN')}</b></span><span>Final total <b>₹{Number(selected.total).toLocaleString('en-IN')}</b></span></div>
      <button className="invoice-download-button" onClick={() => downloadInvoice(selected)}><Download size={15}/>Download invoice PDF</button>
    </div>}
    {loading ? <div className="orders-loading"><div/><div/><div/></div> : !orders.length ? <div className="account-empty"><div className="empty-icon"><Package size={28}/></div><h3>You haven't placed any orders yet.</h3><p>Your next favourite is waiting to be discovered.</p><Link className="button button-dark" to="/shop">Start Shopping <ArrowRight size={16}/></Link></div> : <div className="orders-page-list">{orders.map((order) => <article className="orders-page-card" key={order._id}>
      <div className="orders-page-card-top"><div><span>ORDER PLACED</span><b>{new Date(order.createdAt).toLocaleDateString('en-IN', { day:'2-digit', month:'short', year:'numeric' })}</b></div><div><span>ORDER ID</span><b>{order.orderNumber}</b></div><div><span>TOTAL · PAYMENT</span><b>₹{Number(order.total).toLocaleString('en-IN')} · {order.paymentMethod?.toUpperCase()}</b></div><span className={`order-status status-${order.status}`}>{order.status?.replaceAll('_',' ')}</span></div>
      <div className="orders-page-items">{order.items?.map((item,index)=><div className="order-detail-item" key={`${item.product}-${index}`}><img src={item.image} alt={item.name}/><span><b>{item.name}</b><small>Size {item.size} · {item.color} · Qty {item.quantity}</small><small>₹{Number(item.price * item.quantity).toLocaleString('en-IN')}</small></span></div>)}</div>
      <div className="orders-page-actions"><button onClick={()=>setParams({order:order._id})}>View details</button><Link to={`/order-confirmation/${order.orderNumber}`}>Track order</Link><button onClick={()=>buyAgain(order)}>Buy again</button><button onClick={()=>downloadInvoice(order)}>Invoice PDF</button>{['pending','confirmed','processing'].includes(order.status) && <button className="cancel-order-button" onClick={()=>cancelOrder(order)}>Cancel order</button>}</div>
    </article>)}</div>}
  </main>
}

const emptyAddress = { label:'Home', fullName:'', mobile:'', house:'', street:'', area:'', city:'', state:'', pincode:'', isDefault:false }

export function AddressesPage() {
  const [addresses, setAddresses] = useState([])
  const [form, setForm] = useState(emptyAddress)
  const [editingId, setEditingId] = useState('')
  const [loading, setLoading] = useState(true)
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState('')
  const [message, setMessage] = useState('')
  const load = () => api.get('/auth/addresses').then(({data})=>setAddresses(data.addresses || [])).catch((requestError)=>setError(requestError.response?.data?.message || 'Could not load your addresses.')).finally(()=>setLoading(false))
  useEffect(()=>{load()},[])
  const save = async (event) => {
    event.preventDefault(); setError(''); setMessage(''); setSaving(true)
    try {
      const {data} = editingId ? await api.patch(`/auth/addresses/${editingId}`,form) : await api.post('/auth/addresses',form)
      setAddresses(data.addresses || [])
      setForm(emptyAddress); setEditingId(''); setMessage(editingId ? 'Address updated.' : 'Address added.')
    } catch(requestError) { setError(requestError.response?.data?.message || 'Could not save this address.') }
    finally { setSaving(false) }
  }
  const edit = (address) => { setEditingId(address._id); setForm({label:address.label || 'Home',fullName:address.fullName,mobile:address.mobile,house:address.house,street:address.street || '',area:address.area || '',city:address.city,state:address.state,pincode:address.pincode,isDefault:address.isDefault}) }
  const remove = async (address) => {
    if(!window.confirm(`Delete the ${address.label || 'saved'} address?`)) return
    try { const {data}=await api.delete(`/auth/addresses/${address._id}`); setAddresses(data.addresses || []); setMessage('Address removed.') }
    catch(requestError) { setError(requestError.response?.data?.message || 'Could not delete this address.') }
  }
  const makeDefault = async (address) => {
    try { const {data}=await api.patch(`/auth/addresses/${address._id}`,{isDefault:true}); setAddresses(data.addresses || []); setMessage('Default address updated.') }
    catch(requestError) { setError(requestError.response?.data?.message || 'Could not update the default address.') }
  }
  return <main className="account-form-page"><div className="account-breadcrumb"><Link to="/account">My Account</Link><span>/</span><b>My Addresses</b></div><div className="account-form-heading"><span className="eyebrow">DELIVERY DETAILS</span><h1>My Addresses</h1></div>{error && <div className="dashboard-error" role="alert">{error}</div>}{message && <div className="dashboard-success" role="status">{message}</div>}<div className="addresses-layout"><section className="saved-addresses"><div className="dashboard-section-heading"><h2>Saved addresses</h2></div>{loading ? <div className="orders-loading"><div/></div> : addresses.length ? addresses.map((address)=><article className="saved-address-card" key={address._id}><div className="saved-address-heading"><b><MapPin size={17}/>{address.label || 'Address'}</b>{address.isDefault && <span>DEFAULT</span>}</div><strong>{address.fullName}</strong><p>{address.house}{address.street ? `, ${address.street}` : ''}{address.area ? `, ${address.area}` : ''}<br/>{address.city}, {address.state} {address.pincode}</p><small>Mobile: {address.mobile}</small><div className="saved-address-actions"><button onClick={()=>edit(address)}>Edit</button><button onClick={()=>remove(address)}>Delete</button>{!address.isDefault && <button onClick={()=>makeDefault(address)}>Set as default</button>}</div></article>) : <div className="account-empty compact-empty"><div className="empty-icon"><MapPin size={24}/></div><h3>No saved addresses yet</h3><p>Add an address for a faster checkout.</p></div>}</section><form className="profile-form-card address-form" onSubmit={save}><h2>{editingId ? 'Edit address' : 'Add a new address'}</h2><label>Address label<input value={form.label} onChange={(e)=>setForm({...form,label:e.target.value})} placeholder="Home, Work..." /></label><label>Full name<input required value={form.fullName} onChange={(e)=>setForm({...form,fullName:e.target.value})} /></label><label>Mobile number<input required pattern="[0-9+ ()-]{10,16}" value={form.mobile} onChange={(e)=>setForm({...form,mobile:e.target.value})} /></label><label>House / flat number<input required value={form.house} onChange={(e)=>setForm({...form,house:e.target.value})} /></label><label>Street<input value={form.street} onChange={(e)=>setForm({...form,street:e.target.value})} /></label><label>Area / locality<input value={form.area} onChange={(e)=>setForm({...form,area:e.target.value})} /></label><div className="address-form-row"><label>City<input required value={form.city} onChange={(e)=>setForm({...form,city:e.target.value})} /></label><label>State<input required value={form.state} onChange={(e)=>setForm({...form,state:e.target.value})} /></label></div><label>PIN code<input required pattern="[0-9]{6}" value={form.pincode} onChange={(e)=>setForm({...form,pincode:e.target.value})} /></label><label className="remember-option"><input type="checkbox" checked={form.isDefault} onChange={(e)=>setForm({...form,isDefault:e.target.checked})} />Set as default address</label><button className="button button-dark" disabled={saving}>{saving ? 'Saving…' : editingId ? 'Save address' : 'Add address'}</button>{editingId && <button type="button" className="button button-outline" onClick={()=>{setEditingId('');setForm(emptyAddress)}}>Cancel edit</button>}</form></div></main>
}
