import { STATUS_STYLE, TYPE_STYLE, PRIORITY_COLOR, RISK_COLOR } from '../utils/helpers'

export function Card({ children, style, className }) {
  return (
    <div className={`card ${className||''}`} style={style}>{children}</div>
  )
}

export function Badge({ label, type = 'default' }) {
  const st = STATUS_STYLE[label] || TYPE_STYLE[label]
  if (st) return <span className="badge" style={{ background: st.bg, color: st.color, border: `0.5px solid ${st.border}` }}>{label}</span>
  return <span className="badge">{label}</span>
}

export function PriorityDot({ priority }) {
  const color = PRIORITY_COLOR[priority] || '#888'
  return <span style={{ display:'inline-flex', alignItems:'center', gap:5, fontSize:13 }}>
    <span style={{ width:8, height:8, borderRadius:'50%', background:color, display:'inline-block' }} />
    <span style={{ color }}>{priority || '—'}</span>
  </span>
}

export function RiskBadge({ level }) {
  const color = RISK_COLOR[level] || '#888'
  return <span style={{ fontSize:11, fontWeight:600, color, padding:'2px 8px', borderRadius:12,
    background: color+'18', border:`0.5px solid ${color}` }}>{level || '—'}</span>
}

export function Spinner({ size = 20 }) {
  return <div className="spinner" style={{ width:size, height:size }} aria-label="Loading" />
}

export function ProgressBar({ pct, color }) {
  const c = pct >= 80 ? '#639922' : pct >= 50 ? '#EF9F27' : '#E24B4A'
  return <div style={{ display:'flex', alignItems:'center', gap:8 }}>
    <div style={{ flex:1, height:6, background:'var(--bg-secondary)', borderRadius:3, overflow:'hidden' }}>
      <div style={{ width:`${pct||0}%`, height:'100%', background: color||c, borderRadius:3, transition:'width .4s' }} />
    </div>
    <span style={{ fontSize:11, color:'var(--text-tertiary)', minWidth:30 }}>{pct||0}%</span>
  </div>
}

export function StatCard({ label, value, sub, color, icon }) {
  return <div className="stat-card">
    <div style={{ display:'flex', justifyContent:'space-between', alignItems:'flex-start' }}>
      <span className="stat-label">{label}</span>
      {icon && <span style={{ fontSize:20, opacity:.5 }}>{icon}</span>}
    </div>
    <span className="stat-value" style={{ color }}>{value}</span>
    {sub && <span className="stat-sub">{sub}</span>}
  </div>
}

export function EmptyState({ icon, title, desc, action }) {
  return <div className="empty-state">
    <div style={{ fontSize:40, marginBottom:12, opacity:.4 }}>{icon || '📭'}</div>
    <h3 style={{ margin:'0 0 6px', fontSize:15, fontWeight:500 }}>{title}</h3>
    {desc && <p style={{ margin:'0 0 16px', fontSize:13, color:'var(--text-secondary)' }}>{desc}</p>}
    {action}
  </div>
}

export function Alert({ type = 'error', message, onClose }) {
  const styles = {
    error:   { bg:'#FCEBEB', border:'#E24B4A', color:'#A32D2D' },
    success: { bg:'#EAF3DE', border:'#639922', color:'#3B6D11' },
    info:    { bg:'#E6F1FB', border:'#378ADD', color:'#185FA5' },
    warn:    { bg:'#FAEEDA', border:'#EF9F27', color:'#854F0B' },
  }
  const s = styles[type] || styles.error
  return <div style={{ padding:'10px 14px', borderRadius:8, background:s.bg,
    border:`0.5px solid ${s.border}`, color:s.color, fontSize:13,
    display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:12 }}>
    <span>{message}</span>
    {onClose && <button onClick={onClose} style={{ background:'none', border:'none', cursor:'pointer', color:s.color, fontSize:16, padding:0 }}>✕</button>}
  </div>
}
