import { useState, useEffect, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { useNavigate } from 'react-router-dom'
import { BarChart, Bar, XAxis, YAxis, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts'
import { jiraApi, analysisApi } from '../services/api'
import { StatCard, Card, Alert, Spinner, Badge } from '../components/UI'
import { PRIORITY_COLOR } from '../utils/helpers'
import UploadModal from '../components/UploadModal'

const PIE_COLORS = ['#378ADD','#E24B4A','#EF9F27','#639922']

export default function DashboardPage({ onStatsLoad, selectedSprint, setSelectedSprint }) {
  const [stats,          setStats]          = useState(null)
  const [sessions,       setSessions]       = useState([])
  const [syncing,        setSyncing]        = useState(false)
  const [error,          setError]          = useState(null)
  const [showUpload,     setShowUpload]     = useState(false)
  const [syncMsg,        setSyncMsg]        = useState(null)
  const [sprints,        setSprints]        = useState([])
  const [sprintOpen,     setSprintOpen]     = useState(false)
  const [loadingSprints, setLoadingSprints] = useState(false)
  const [dropdownPos,    setDropdownPos]    = useState({ top:0, left:0 })
  const sprintBtnRef = useRef(null)
  const navigate = useNavigate()

  useEffect(() => { loadData(null) }, [])

  // Reload stats whenever sprint selection changes
  useEffect(() => { loadData(selectedSprint) }, [selectedSprint])

  const loadData = async (sprint) => {
    try {
      const [sRes, sessRes] = await Promise.all([
        jiraApi.getStats(sprint?.name || null),
        analysisApi.getSessions(),
      ])
      setStats(sRes.data)
      onStatsLoad?.(sRes.data)
      setSessions(sessRes.data.slice(0, 5))
    } catch (e) { setError('Failed to load dashboard data') }
  }

  const calcPos = useCallback(() => {
    if (sprintBtnRef.current) {
      const rect = sprintBtnRef.current.getBoundingClientRect()
      setDropdownPos({ top: rect.bottom + 6, left: Math.max(0, rect.right - 300) })
    }
  }, [])

  const loadSprints = async () => {
    calcPos()
    if (sprints.length > 0) { setSprintOpen(o => !o); return }
    setLoadingSprints(true)
    try {
      const { data } = await jiraApi.getSprints()
      setSprints(data)
      setSprintOpen(true)
    } catch (e) {
      setError(`Failed to load sprints: ${e.response?.data?.detail || e.message}`)
    }
    finally { setLoadingSprints(false) }
  }

  const handleSync = async () => {
    setSyncing(true); setError(null); setSyncMsg(null)
    try {
      const { data } = await jiraApi.sync(50, selectedSprint?.id || null)
      const sprintLabel = selectedSprint ? ` [${selectedSprint.name}]` : ''
      setSyncMsg(`Synced ${data.synced} issues${sprintLabel} — ${data.stories} stories · ${data.bugs} bugs · ${data.tech_debt} tech debt`)
      loadData(selectedSprint)
    } catch (e) {
      const detail = e.response?.data?.detail || e.response?.data?.message
      setError(detail ? String(detail) : `Sync failed (${e.response?.status || e.message})`)
    }
    finally { setSyncing(false) }
  }

  const typeData  = stats ? Object.entries(stats.by_type||{}).map(([n,v])=>({name:n,value:v})) : []
  const priData   = stats ? Object.entries(stats.by_priority||{}).map(([n,v])=>({name:n,value:v,fill:PRIORITY_COLOR[n]||'#888'})) : []
  const statusData = stats ? Object.entries(stats.by_status||{}).map(([n,v])=>({name:n,value:v})) : []

  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">Dashboard</h1>
          <p className="page-sub">Real-time overview of your Jira project quality</p>
        </div>
        <div style={{ display:'flex', alignItems:'center', gap:8, flexWrap:'wrap', justifyContent:'flex-end' }}>
          {/* Sprint picker */}
          <div className="sprint-picker">
            <button ref={sprintBtnRef} className="btn-outline" onClick={loadSprints} disabled={loadingSprints}
              style={{ minWidth:180, display:'flex', alignItems:'center', gap:8, justifyContent:'space-between', padding:'7px 12px' }}>
              <span style={{ overflow:'hidden', textOverflow:'ellipsis', whiteSpace:'nowrap', maxWidth:150, fontSize:13 }}>
                {selectedSprint ? `Sprint: ${selectedSprint.name}` : 'All Sprints'}
              </span>
              {loadingSprints ? <Spinner size={12} /> : <span style={{ fontSize:9, opacity:0.6 }}>▼</span>}
            </button>
          </div>
          {/* Sprint dropdown rendered via portal → escapes overflow:hidden on .main-content */}
          {sprintOpen && createPortal(
            <>
              {/* Backdrop */}
              <div onClick={() => setSprintOpen(false)}
                style={{ position:'fixed', inset:0, zIndex:9998, background:'rgba(0,0,0,0.35)' }} />
              {/* Dropdown panel */}
              <div style={{
                position:'fixed', top: dropdownPos.top, left: dropdownPos.left, zIndex:9999,
                backgroundColor:'#ffffff', border:'1px solid #d0d5dd',
                borderRadius:10, boxShadow:'0 16px 40px rgba(0,0,0,0.25)',
                width:300, maxHeight:400, overflowY:'auto',
              }}>
                <div style={{ padding:'11px 16px 9px', borderBottom:'1px solid #e5e9ef',
                  fontSize:11, fontWeight:700, color:'#6b7280', textTransform:'uppercase', letterSpacing:1,
                  backgroundColor:'#f8fafc' }}>
                  Select Sprint
                </div>
                <div onClick={() => { setSelectedSprint(null); setSprintOpen(false) }}
                  style={{
                    padding:'10px 16px', cursor:'pointer', fontSize:13, display:'flex', alignItems:'center', gap:10,
                    fontWeight: !selectedSprint ? 600 : 400,
                    backgroundColor: !selectedSprint ? '#eff6ff' : '#ffffff',
                    borderBottom:'1px solid #e5e9ef', color:'#111827',
                  }}>
                  <span style={{ width:8, height:8, borderRadius:'50%', background:'#378ADD', flexShrink:0 }} />
                  All Sprints
                  {!selectedSprint && <span style={{ marginLeft:'auto', fontSize:11, color:'#378ADD' }}>✓</span>}
                </div>
                {sprints.length === 0 ? (
                  <div style={{ padding:'16px', fontSize:13, color:'#6b7280', textAlign:'center' }}>No sprints found</div>
                ) : ['active','future','closed'].map(state => {
                  const group = sprints.filter(s => s.state === state)
                  if (!group.length) return null
                  const label = state === 'active' ? 'Active' : state === 'future' ? 'Upcoming' : 'Closed'
                  const dotColor = state === 'active' ? '#16a34a' : state === 'future' ? '#2563eb' : '#9ca3af'
                  const headerBg = state === 'active' ? '#f0fdf4' : state === 'future' ? '#eff6ff' : '#f8fafc'
                  const headerColor = state === 'active' ? '#15803d' : state === 'future' ? '#1d4ed8' : '#6b7280'
                  return (
                    <div key={state}>
                      <div style={{ padding:'7px 16px 5px', fontSize:10, fontWeight:700,
                        textTransform:'uppercase', letterSpacing:1.2,
                        color: headerColor, backgroundColor: headerBg,
                        borderTop:'1px solid #e5e9ef', borderBottom:'1px solid #e5e9ef' }}>
                        {label}
                      </div>
                      {group.map(s => (
                        <div key={s.id}
                          onClick={() => { setSelectedSprint({ id: s.id, name: s.name }); setSprintOpen(false) }}
                          style={{
                            padding:'10px 16px', cursor:'pointer', fontSize:13,
                            display:'flex', alignItems:'center', gap:10,
                            backgroundColor: selectedSprint?.id === s.id ? '#eff6ff' : '#ffffff',
                            fontWeight: selectedSprint?.id === s.id ? 600 : 400,
                            borderBottom:'1px solid #f0f0f0', color:'#111827',
                          }}
                          onMouseEnter={e => e.currentTarget.style.backgroundColor = selectedSprint?.id === s.id ? '#eff6ff' : '#f8fafc'}
                          onMouseLeave={e => e.currentTarget.style.backgroundColor = selectedSprint?.id === s.id ? '#eff6ff' : '#ffffff'}
                        >
                          <span style={{ width:8, height:8, borderRadius:'50%', flexShrink:0, background: dotColor }} />
                          <span style={{ flex:1 }}>{s.name}</span>
                          {selectedSprint?.id === s.id && <span style={{ fontSize:12, color:'#2563eb' }}>✓</span>}
                        </div>
                      ))}
                    </div>
                  )
                })}
              </div>
            </>,
            document.body
          )}
          <button className="btn-outline" onClick={() => setShowUpload(true)}
            style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            📄 Upload Requirements
          </button>
          <button className="btn-primary" onClick={handleSync} disabled={syncing}>
            {syncing ? <><Spinner size={14} /> Syncing…</> : '🔄 Sync Jira'}
          </button>
        </div>
      </div>

      {showUpload && (
        <UploadModal
          onClose={() => setShowUpload(false)}
          onAnalysisDone={(sid) => { setShowUpload(false); loadData(selectedSprint) }}
        />
      )}

      {error   && <Alert message={error}   onClose={() => setError(null)} />}
      {syncMsg && <Alert type="success" message={syncMsg} onClose={() => setSyncMsg(null)} />}

      {!stats ? (
        <div style={{ display:'flex', justifyContent:'center', padding:60 }}><Spinner size={32} /></div>
      ) : (
        <>
          {selectedSprint && (
            <div style={{ marginBottom:12, padding:'6px 12px', background:'var(--bg-hover)',
              borderRadius:6, fontSize:12, color:'var(--text-secondary)', display:'inline-flex', alignItems:'center', gap:6 }}>
              <span style={{ width:7, height:7, borderRadius:'50%', background:'#639922', display:'inline-block' }} />
              Showing data for sprint: <strong>{selectedSprint.name}</strong>
              <span style={{ cursor:'pointer', marginLeft:4, color:'var(--text-tertiary)' }}
                onClick={() => setSelectedSprint(null)}>✕ Clear</span>
            </div>
          )}
          <div className="stat-grid">
            <StatCard label="Total Issues"  value={stats.total || 0}                               icon="📋" />
            <StatCard label="Stories"       value={stats.by_type?.Story || 0}          color="#185FA5" icon="📖" />
            <StatCard label="Bugs"          value={stats.by_type?.Bug || 0}             color="#E24B4A" icon="🐛" />
            <StatCard label="Tech Debt"     value={stats.by_type?.['Technical Debt']||0} color="#EF9F27" icon="⚙️" />
            <StatCard label="Open"          value={Object.entries(stats.by_status||{}).filter(([k])=>!['Done','Closed','Resolved'].includes(k)).reduce((a,[,v])=>a+v,0)} color="#EF9F27" icon="🔓" />
            <StatCard label="AI Analyses"   value={sessions.length}                    color="#639922" icon="🧠" />
          </div>

          <div className="chart-grid">
            <Card>
              <h3 className="card-title">Issues by Priority</h3>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={priData} margin={{ top:4, right:8, bottom:4, left:-20 }}>
                  <XAxis dataKey="name" tick={{ fontSize:11 }} />
                  <YAxis tick={{ fontSize:11 }} />
                  <Tooltip />
                  <Bar dataKey="value" radius={[4,4,0,0]}>
                    {priData.map((entry, i) => <Cell key={i} fill={entry.fill} />)}
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </Card>
            <Card>
              <h3 className="card-title">Issues by Type</h3>
              <ResponsiveContainer width="100%" height={200}>
                <PieChart>
                  <Pie data={typeData} dataKey="value" nameKey="name" cx="50%" cy="50%" outerRadius={70} label={({name,value})=>`${name}: ${value}`} labelLine={false}>
                    {typeData.map((_, i) => <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />)}
                  </Pie>
                  <Tooltip />
                </PieChart>
              </ResponsiveContainer>
            </Card>
            <Card>
              <h3 className="card-title">Issues by Status</h3>
              <ResponsiveContainer width="100%" height={200}>
                <BarChart data={statusData} layout="vertical" margin={{ top:4, right:8, bottom:4, left:60 }}>
                  <XAxis type="number" tick={{ fontSize:11 }} />
                  <YAxis type="category" dataKey="name" tick={{ fontSize:10 }} width={60} />
                  <Tooltip />
                  <Bar dataKey="value" fill="#378ADD" radius={[0,4,4,0]} />
                </BarChart>
              </ResponsiveContainer>
            </Card>
            <Card>
              <h3 className="card-title">Recent AI Sessions</h3>
              {sessions.length === 0 ? (
                <div style={{ textAlign:'center', padding:'20px 0', color:'var(--text-tertiary)', fontSize:13 }}>No sessions yet. Run an analysis.</div>
              ) : sessions.map(s => (
                <div key={s.id} className="session-row" onClick={() => navigate(`/analysis?session=${s.id}`)}>
                  <div style={{ flex:1 }}>
                    <div style={{ fontSize:13, fontWeight:500 }}>{s.name}</div>
                    <div style={{ fontSize:11, color:'var(--text-tertiary)' }}>{s.total_issues} issues · {new Date(s.created_at).toLocaleDateString()}</div>
                  </div>
                  <span className={`status-dot ${s.status}`}>{s.status}</span>
                </div>
              ))}
            </Card>
          </div>
        </>
      )}
    </div>
  )
}
