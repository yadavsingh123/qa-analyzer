import { createContext, useContext, useState, useEffect } from 'react'
import { authApi } from '../services/api'

const AuthContext = createContext(null)

export function AuthProvider({ children }) {
  const [user,    setUser]    = useState(() => { try { return JSON.parse(localStorage.getItem('qa_user')) } catch { return null } })
  const [loading, setLoading] = useState(false)

  const login = async (username, password) => {
    setLoading(true)
    try {
      const { data } = await authApi.login(username, password)
      localStorage.setItem('qa_token', data.access_token)
      localStorage.setItem('qa_user',  JSON.stringify(data.user))
      setUser(data.user)
      return { ok: true }
    } catch (e) {
      return { ok: false, error: e.response?.data?.detail || 'Login failed' }
    } finally { setLoading(false) }
  }

  const logout = () => {
    localStorage.removeItem('qa_token')
    localStorage.removeItem('qa_user')
    setUser(null)
  }

  return <AuthContext.Provider value={{ user, loading, login, logout }}>{children}</AuthContext.Provider>
}

export const useAuth = () => useContext(AuthContext)
