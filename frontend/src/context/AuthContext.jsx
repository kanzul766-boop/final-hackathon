import { useEffect, useMemo, useState } from 'react'
import { io } from 'socket.io-client'
import { api } from '../services/api.js'
import { AuthContext } from './auth-context.js'

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [loading, setLoading] = useState(() => Boolean(localStorage.getItem('sahulat-token')))
  const [socket, setSocket] = useState(null)

  useEffect(() => {
    let active = true
    const token = localStorage.getItem('sahulat-token')
    if (!token) return () => { active = false }
    api.get('/auth/me')
      .then(({ data }) => { if (active) setUser(data.user) })
      .catch(() => {
        localStorage.removeItem('sahulat-token')
        if (active) setUser(null)
      })
      .finally(() => { if (active) setLoading(false) })
    return () => { active = false }
  }, [])

  useEffect(() => {
    const token = localStorage.getItem('sahulat-token')
    if (!user || !token) {
      return undefined
    }
    const connection = io(import.meta.env.VITE_SOCKET_URL || window.location.origin, {
      auth: { token },
      transports: ['websocket', 'polling'],
    })
    let active = true
    connection.on('connect', () => { if (active) setSocket(connection) })
    connection.on('connect_error', (error) => console.error('Realtime connection failed:', error.message))
    const refreshProviderStatus = () => {
      api.get('/auth/me')
        .then(({ data }) => { if (active) setUser(data.user) })
        .catch((error) => {
          if (active) console.error('Could not refresh provider status:', error.message)
        })
    }
    connection.on('provider:status-updated', refreshProviderStatus)
    return () => {
      active = false
      connection.off('provider:status-updated', refreshProviderStatus)
      connection.disconnect()
    }
  }, [user])

  const value = useMemo(() => ({
    user,
    loading,
    socket,
    async signIn(credentials) {
      const { data } = await api.post('/auth/login', credentials)
      localStorage.setItem('sahulat-token', data.token)
      setUser(data.user)
      return data.user
    },
    async signUp(details) {
      const endpoint = details.role === 'Admin' ? '/auth/register-admin' : '/auth/register'
      const { data } = await api.post(endpoint, details)
      localStorage.setItem('sahulat-token', data.token)
      setUser(data.user)
      return data.user
    },
    async updateUser(details) {
      const { data } = await api.patch('/auth/profile', details)
      setUser(data.user)
      return data.user
    },
    async refreshUser() {
      const { data } = await api.get('/auth/me')
      setUser(data.user)
      return data.user
    },
    signOut() {
      localStorage.removeItem('sahulat-token')
      setUser(null)
      setSocket(null)
    },
  }), [user, loading, socket])

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

