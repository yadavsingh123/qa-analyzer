import { NavLink, useNavigate } from 'react-router-dom'
import { useAuth } from '../context/AuthContext'

const NAV = [
  { to:'/',            icon:'📊', label:'Dashboard' },
  { to:'/stories',     icon:'📖', label:'Stories' },
  { to:'/bugs',        icon:'🐛', label:'Bugs' },
  { to:'/tech-debt',   icon:'⚙️',  label:'Tech Debt' },
  { to:'/analysis',    icon:'🧠', label:'AI Analysis' },
  { to:'/traceability',icon:'🔗', label:'Traceability' },
  { to:'/risk',        icon:'⚠️',  label:'Risk Matrix' },
]

export default function Sidebar({ stats }) {
  const { user, logout } = useAuth()
  const navigate = useNavigate()

  const handleLogout = () => { logout(); navigate('/login') }

  return (
    <aside className="sidebar">
      <div className="sidebar-logo">
        <span style={{ fontSize:22 }}>🧪</span>
        <div>
          <div style={{ fontSize:14, fontWeight:600, lineHeight:1.2 }}>QA Analyzer</div>
          <div style={{ fontSize:11, opacity:.6 }}>Requirement Intelligence</div>
        </div>
      </div>

      <nav className="sidebar-nav">
        {NAV.map(n => (
          <NavLink key={n.to} to={n.to} end={n.to==='/'} className={({ isActive }) => `nav-item ${isActive ? 'active' : ''}`}>
            <span className="nav-icon">{n.icon}</span>
            <span className="nav-label">{n.label}</span>
            {n.to === '/stories'      && stats?.by_type?.Story          ? <span className="nav-count">{stats.by_type.Story}</span>          : null}
            {n.to === '/bugs'         && stats?.by_type?.Bug             ? <span className="nav-count red">{stats.by_type.Bug}</span>         : null}
            {n.to === '/tech-debt'    && stats?.by_type?.['Technical Debt'] ? <span className="nav-count amber">{stats.by_type['Technical Debt']}</span> : null}
          </NavLink>
        ))}
      </nav>

      <div className="sidebar-footer">
        <div className="user-chip">
          <div className="user-avatar">{(user?.full_name || user?.username || 'U')[0].toUpperCase()}</div>
          <div style={{ flex:1, overflow:'hidden' }}>
            <div style={{ fontSize:13, fontWeight:500, overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap' }}>{user?.full_name || user?.username}</div>
            <div style={{ fontSize:11, opacity:.6 }}>{user?.role}</div>
          </div>
        </div>
        <button className="btn-ghost" onClick={handleLogout} style={{ width:'100%', marginTop:8, fontSize:12 }}>Sign out</button>
      </div>
    </aside>
  )
}
