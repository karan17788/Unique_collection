import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react'
import api from './api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    api.get('/auth/me')
      .then(({ data }) => setUser(data.user))
      .catch(() => {
        setUser(null)
        localStorage.removeItem('uc-token')
        localStorage.removeItem('uc-user')
      })
      .finally(() => setLoading(false))
  }, [])

  const login = useCallback(async ({ email, password, rememberMe, requiredRole }) => {
    const { data } = await api.post('/auth/login', { email: email.trim().toLowerCase(), password, rememberMe })
    if (requiredRole && data.user.role !== requiredRole) {
      await api.post('/auth/logout')
      throw new Error('Administrator access is required. Customer accounts cannot sign in here.')
    }
    setUser(data.user)
    return data.user
  }, [])

  const register = useCallback(async (values) => {
    const { data } = await api.post('/auth/register', {
      name: values.name.trim(),
      mobile: values.mobile.trim(),
      email: values.email.trim().toLowerCase(),
      password: values.password,
      confirmPassword: values.confirmPassword,
      rememberMe: values.rememberMe,
      referralCode: values.referralCode?.trim() || '',
    })
    setUser(data.user)
    return data.user
  }, [])

  const logout = useCallback(async () => {
    try {
      await api.post('/auth/logout')
    } finally {
      localStorage.removeItem('uc-token')
      localStorage.removeItem('uc-user')
      setUser(null)
    }
  }, [])

  const refreshUser = useCallback(async () => {
    const { data } = await api.get('/auth/me')
    setUser(data.user)
    return data.user
  }, [])

  const value = useMemo(() => ({ user, loading, login, register, logout, refreshUser }), [user, loading, login, register, logout, refreshUser])
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth() {
  const context = useContext(AuthContext)
  if (!context) throw new Error('useAuth must be used inside AuthProvider')
  return context
}
