import { useState } from 'react'
import { useNavigate, Link } from 'react-router-dom'
import { authApi } from '../services/api'
import { Alert, Spinner } from '../components/UI'

export default function RegisterPage() {
  const [form,    setForm]    = useState({ username:'', email:'', full_name:'', password:'', role:'qa_engineer' })
  const [error,   setError]   = useState(null)
  const [loading, setLoading] = useState(false)
  const navigate = useNavigate()

  const handleSubmit = async (e) => {
    e.preventDefault(); setError(null); setLoading(true)
    try {
      await authApi.register(form)
      navigate('/login')
    } catch (err) {
      setError(err.response?.data?.detail || 'Registration failed')
    } finally { setLoading(false) }
  }

  const F = (key) => ({ value: form[key], onChange: e => setForm(f => ({...f, [key]: e.target.value})) })

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div className="auth-logo">
          <span style={{ fontSize:36 }}>🧪</span>
          <h1>Create Account</h1>
          <p>QA Analyzer Platform</p>
        </div>
        {error && <Alert message={error} onClose={() => setError(null)} />}
        <form onSubmit={handleSubmit}>
          <div className="form-group"><label>Full Name</label><input {...F('full_name')} placeholder="John QA" required /></div>
          <div className="form-group"><label>Username</label><input {...F('username')} placeholder="john.qa" required /></div>
          <div className="form-group"><label>Email</label><input type="email" {...F('email')} placeholder="john@company.com" required /></div>
          <div className="form-group">
            <label>Role</label>
            <select {...F('role')}>
              <option value="qa_engineer">QA Engineer</option>
              <option value="qa_lead">QA Lead</option>
              <option value="admin">Admin</option>
            </select>
          </div>
          <div className="form-group"><label>Password</label><input type="password" {...F('password')} placeholder="••••••••" required /></div>
          <button type="submit" className="btn-primary" style={{ width:'100%' }} disabled={loading}>
            {loading ? <Spinner size={16} /> : 'Create Account →'}
          </button>
        </form>
        <p style={{ marginTop:16, fontSize:13, textAlign:'center', color:'var(--text-secondary)' }}>
          Have an account? <Link to="/login">Sign in</Link>
        </p>
      </div>
    </div>
  )
}
