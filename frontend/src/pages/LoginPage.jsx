import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'
import { Alert, Spinner } from '../components/UI'

export default function LoginPage() {
  const [form,    setForm]    = useState({ username:'', password:'' })
  const [error,   setError]   = useState(null)
  const [loading, setLoading] = useState(false)
  const { login } = useAuth()
  const navigate  = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault(); setError(null); setLoading(true)
    const r = await login(form.username, form.password)
    setLoading(false)
    if (r.ok) navigate('/')
    else setError(r.error)
  }

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">
          <span style={{ fontSize:36 }}>🧪</span>
          <h1>QA Analyzer</h1>
          <p>Requirement Intelligence Platform</p>
        </div>
        {error && <Alert message={error} onClose={() => setError(null)} />}
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label>Username</label>
            <input value={form.username} onChange={e => setForm(f=>({...f,username:e.target.value}))} placeholder="your.username" required autoFocus />
          </div>
          <div className="form-group">
            <label>Password</label>
            <input type="password" value={form.password} onChange={e => setForm(f=>({...f,password:e.target.value}))} placeholder="••••••••" required />
          </div>
          <button type="submit" className="btn-primary" style={{ width:'100%' }} disabled={loading}>
            {loading ? <Spinner size={16} /> : 'Sign In →'}
          </button>
        </form>
        <p style={{ marginTop:16, fontSize:13, textAlign:'center', color:'var(--text-secondary)' }}>
          No account? <Link to="/register">Create one</Link>
        </p>
      </div>
    </div>
  )
}
