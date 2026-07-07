import { useState, useEffect } from 'react'
import { useSearchParams, useNavigate } from 'react-router-dom'
import { analysisApi } from '../services/api'
import { Card, Alert, Spinner, EmptyState } from '../components/UI'

const SECTIONS = [
  { key:'summary',         icon:'📋', label:'Executive Summary',        single:true },
  { key:'ambiguities',     icon:'⚠️',  label:'Ambiguities Detected',      warn:true },
  { key:'functional',      icon:'✅', label:'Functional Testing Needs' },
  { key:'nonfunctional',   icon:'📊', label:'Non-Functional Testing' },
  { key:'risks',           icon:'🔥', label:'Risk Assessment',            warn:true },
  { key:'test_scenarios',  icon:'📝', label:'Test Scenarios Generated' },
  { key:'gap_analysis',    icon:'🔍', label:'Gap Analysis' },
  { key:'cross_module',    icon:'🔗', label:'Cross-Module Impact' },
  { key:'recommendations', icon:'💡', label:'QA Recommendations' },
]

export default function AnalysisPage() {
  const [searchParams] = useSearchParams()
  const navigate       = useNavigate()
  const [sessions,  setSessions]  = useState([])
  const [activeSession, setActive] = useState(null)
  const [result,    setResult]    = useState(null)
  const [loading,   setLoading]   = useState(false)
  const [running,   setRunning]   = useState(false)
  const [error,     setError]     = useState(null)
  const [sessionName, setName]    = useState('')

  const preKeys    = searchParams.get('keys')
  const preSession = searchParams.get('session')

  useEffect(() => {
    loadSessions()
    if (preSession) loadSession(parseInt(preSession))
  }, [])

  const loadSessions = async () => {
    try { const { data } = await analysisApi.getSessions(); setSessions(data) }
    catch {}
  }

  const loadSession = async (id) => {
    setLoading(true); setError(null)
    try {
      const { data } = await analysisApi.getSession(id)
      setActive(data.session)
      setResult(data.result)
    } catch (e) { setError('Failed to load session') }
    finally { setLoading(false) }
  }

  const handleRun = async () => {
    setRunning(true); setError(null)
    try {
      const keys = preKeys ? preKeys.split(',').filter(Boolean) : null
      const { data } = await analysisApi.run({ issue_keys: keys, name: sessionName || undefined })
      setActive(data)
      setResult(data.result)
      loadSessions()
      navigate('/analysis')
    } catch (e) { setError(e.response?.data?.detail || 'Analysis failed') }
    finally { setRunning(false) }
  }

  return (
    <div className="page">
      <div className="page-header">
        <div><h1 className="page-title">🧠 AI Analysis</h1><p className="page-sub">Gemini-powered QA intelligence</p></div>
        <div style={{ display:'flex', gap:8 }}>
          <input placeholder="Session name (optional)" value={sessionName} onChange={e=>setName(e.target.value)} style={{ width:220 }} />
          <button className="btn-primary" onClick={handleRun} disabled={running}>
            {running ? <><Spinner size={14} /> Analyzing…</> : `🧠 Run Analysis${preKeys ? ` (${preKeys.split(',').length} issues)` : ''}`}
          </button>
        </div>
      </div>

      {error && <Alert message={error} onClose={() => setError(null)} />}

      <div className="analysis-layout">
        {/* Session list */}
        <div className="session-list">
          <h3 style={{ fontSize:13, fontWeight:600, marginBottom:10, color:'var(--text-secondary)' }}>Past Sessions</h3>
          {sessions.length === 0 ? <div style={{ fontSize:12, color:'var(--text-tertiary)' }}>No sessions yet</div>
          : sessions.map(s => (
            <div key={s.id} className={`session-item ${activeSession?.id===s.id?'active':''}`} onClick={() => loadSession(s.id)}>
              <div style={{ fontSize:12, fontWeight:500, marginBottom:2 }}>{s.name}</div>
              <div style={{ fontSize:11, color:'var(--text-tertiary)' }}>{s.total_issues} issues · {new Date(s.created_at).toLocaleDateString()}</div>
              <span className={`status-dot ${s.status}`} style={{ marginTop:4, display:'inline-block' }}>{s.status}</span>
            </div>
          ))}
        </div>

        {/* Result panel */}
        <div className="analysis-main">
          {loading ? <div style={{ display:'flex', justifyContent:'center', padding:60 }}><Spinner size={32} /></div>
          : running ? (
            <div style={{ display:'flex', flexDirection:'column', alignItems:'center', gap:12, padding:60 }}>
              <Spinner size={36} />
              <p style={{ color:'var(--text-secondary)', fontSize:14 }}>Gemini is analyzing your Jira issues…</p>
              <p style={{ color:'var(--text-tertiary)', fontSize:12 }}>This usually takes 15–30 seconds.</p>
            </div>
          ) : !result ? (
            <EmptyState icon="🧠" title="No analysis loaded" desc='Click "Run Analysis" to generate QA insights or select a past session.' />
          ) : (
            <div style={{ display:'flex', flexDirection:'column', gap:14 }}>
              {activeSession && (
                <div className="session-meta-bar">
                  <span>📋 {activeSession.name}</span>
                  <span>· {activeSession.total_issues} issues</span>
                  <span>· {activeSession.model_used}</span>
                  <span>· {activeSession.status}</span>
                </div>
              )}
              {SECTIONS.map(sec => {
                const content = result[sec.key]
                if (!content) return null
                const items = Array.isArray(content) ? content : [content]
                return (
                  <Card key={sec.key}>
                    <h3 className="card-title" style={{ marginBottom:12 }}>{sec.icon} {sec.label}</h3>
                    {sec.single ? (
                      <p style={{ fontSize:13, lineHeight:1.7, color:'var(--text-primary)', margin:0 }}>{items[0]}</p>
                    ) : (
                      <ul style={{ margin:0, padding:0, listStyle:'none', display:'flex', flexDirection:'column', gap:6 }}>
                        {items.map((item, i) => (
                          <li key={i} style={{ fontSize:13, lineHeight:1.6, padding:'7px 12px', borderRadius:6,
                            background:'var(--bg-secondary)',
                            borderLeft:`3px solid ${sec.warn ? '#EF9F27' : '#378ADD'}` }}>{item}</li>
                        ))}
                      </ul>
                    )}
                  </Card>
                )
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  )
}
