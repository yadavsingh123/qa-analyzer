import { useState, useEffect } from 'react'
import { analysisApi } from '../services/api'
import { Card, RiskBadge, Badge, Spinner, EmptyState, Alert } from '../components/UI'
import { RISK_COLOR, downloadBlob } from '../utils/helpers'

const LEVELS = ['Low','Medium','High','Critical']

function cellBg(impact, prob) {
  const score = (LEVELS.indexOf(impact)+1) * (LEVELS.indexOf(prob)+1)
  if (score >= 9) return '#FCEBEB'
  if (score >= 4) return '#FAEEDA'
  return '#EAF3DE'
}

export default function RiskPage() {
  const [sessions,  setSessions]  = useState([])
  const [sessionId, setSessionId] = useState(null)
  const [items,     setItems]     = useState([])
  const [loading,   setLoading]   = useState(false)
  const [exporting, setExporting] = useState(false)
  const [error,     setError]     = useState(null)
  const [filter,    setFilter]    = useState('All')

  useEffect(() => { loadSessions() }, [])

  const loadSessions = async () => {
    try { const { data } = await analysisApi.getSessions(); setSessions(data.filter(s=>s.status==='done')) }
    catch {}
  }

  const loadSession = async (id) => {
    setLoading(true); setError(null); setSessionId(id)
    try {
      const { data } = await analysisApi.getSession(id)
      setItems(data.risk_items || [])
    } catch { setError('Failed to load risk data') }
    finally { setLoading(false) }
  }

  const handleExport = async () => {
    if (!sessionId) return; setExporting(true)
    try {
      const { data } = await analysisApi.exportRisk(sessionId)
      downloadBlob(data, `risk_matrix_${sessionId}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    } finally { setExporting(false) }
  }

  const getCell = (impact, prob) => items.filter(i => i.impact===impact && i.probability===prob)
  const filtered = filter === 'All' ? items : items.filter(i => i.risk_level===filter)

  return (
    <div className="page">
      <div className="page-header">
        <div><h1 className="page-title">⚠️ Risk Matrix</h1><p className="page-sub">Probability × Impact analysis</p></div>
        <div style={{ display:'flex', gap:8 }}>
          <select value={sessionId||''} onChange={e => e.target.value && loadSession(parseInt(e.target.value))} style={{ minWidth:220 }}>
            <option value="">Select analysis session…</option>
            {sessions.map(s => <option key={s.id} value={s.id}>{s.name}</option>)}
          </select>
          {items.length > 0 && <button className="btn-outline" onClick={handleExport} disabled={exporting}>{exporting?'…':'⬇ Export Excel'}</button>}
        </div>
      </div>

      {error && <Alert message={error} onClose={()=>setError(null)} />}

      {loading ? <div style={{ display:'flex', justifyContent:'center', padding:60 }}><Spinner size={32}/></div>
      : !sessionId ? <EmptyState icon="⚠️" title="Select a session" desc="Choose a completed analysis session to view the risk matrix." />
      : items.length === 0 ? <EmptyState icon="⚠️" title="No risk data" desc="Run an AI analysis to generate the risk matrix." />
      : (
        <>
          {/* Stats row */}
          <div className="stat-grid" style={{ gridTemplateColumns:'repeat(4,1fr)', marginBottom:20 }}>
            {['Critical','High','Medium','Low'].map(lvl => (
              <div key={lvl} className="stat-card" style={{ borderLeft:`3px solid ${RISK_COLOR[lvl]}` }}>
                <span className="stat-label">{lvl} Risk</span>
                <span className="stat-value" style={{ color:RISK_COLOR[lvl] }}>{items.filter(i=>i.risk_level===lvl).length}</span>
              </div>
            ))}
          </div>

          {/* Grid */}
          <Card style={{ marginBottom:20 }}>
            <h3 className="card-title" style={{ marginBottom:16 }}>Probability × Impact Grid</h3>
            <div style={{ overflowX:'auto' }}>
              <table style={{ borderCollapse:'collapse', minWidth:380 }}>
                <thead>
                  <tr>
                    <th style={{ padding:'8px 12px', fontSize:11, color:'var(--text-secondary)', textAlign:'left', minWidth:80 }}>Impact ↓ / Prob →</th>
                    {LEVELS.map(l => <th key={l} style={{ padding:'8px 16px', fontSize:12, fontWeight:500, textAlign:'center', minWidth:80 }}>{l}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {[...LEVELS].reverse().map(impact => (
                    <tr key={impact}>
                      <td style={{ padding:'8px 12px', fontSize:12, fontWeight:500 }}>{impact}</td>
                      {LEVELS.map(prob => {
                        const cell = getCell(impact, prob)
                        return (
                          <td key={prob} style={{ padding:'10px 16px', textAlign:'center', background:cellBg(impact,prob), border:'0.5px solid var(--border-tertiary)', minWidth:80 }}>
                            {cell.length > 0 ? (
                              <div>
                                <div style={{ fontSize:18, fontWeight:600, color:'#A32D2D' }}>{cell.length}</div>
                                <div style={{ fontSize:10, color:'var(--text-tertiary)' }}>items</div>
                              </div>
                            ) : <span style={{ color:'var(--border-secondary)' }}>—</span>}
                          </td>
                        )
                      })}
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Card>

          {/* Risk items */}
          <Card>
            <div style={{ display:'flex', justifyContent:'space-between', alignItems:'center', marginBottom:14 }}>
              <h3 className="card-title">Risk Items</h3>
              <div style={{ display:'flex', gap:6 }}>
                {['All','Critical','High','Medium','Low'].map(f => (
                  <button key={f} onClick={()=>setFilter(f)} style={{
                    fontSize:11, padding:'3px 10px', borderRadius:12, cursor:'pointer', border:'0.5px solid',
                    borderColor: filter===f ? (RISK_COLOR[f]||'#378ADD') : 'var(--border-tertiary)',
                    background:  filter===f ? (RISK_COLOR[f]||'#378ADD')+'18' : 'transparent',
                    color:       filter===f ? (RISK_COLOR[f]||'#378ADD') : 'var(--text-secondary)',
                    fontWeight:  filter===f ? 600 : 400,
                  }}>{f}</button>
                ))}
              </div>
            </div>
            <div style={{ display:'flex', flexDirection:'column', gap:10 }}>
              {filtered.map(item => (
                <div key={item.id} style={{ padding:'12px 16px', borderRadius:8, background:'var(--bg-secondary)',
                  borderLeft:`3px solid ${RISK_COLOR[item.risk_level]||'#888'}`, display:'flex', gap:14 }}>
                  <div style={{ flex:1 }}>
                    <div style={{ display:'flex', gap:8, alignItems:'center', marginBottom:4 }}>
                      <span className="issue-key">{item.issue_key}</span>
                      <Badge label={item.issue_type} />
                    </div>
                    <div style={{ fontSize:13, fontWeight:500, marginBottom:4 }}>{item.summary}</div>
                    <div style={{ fontSize:12, color:'var(--text-secondary)', marginBottom:4 }}>{item.risk_description}</div>
                    {item.mitigation && (
                      <div style={{ fontSize:12, color:'#185FA5', background:'#E6F1FB', borderRadius:4, padding:'4px 8px', marginTop:4 }}>
                        💡 Mitigation: {item.mitigation}
                      </div>
                    )}
                  </div>
                  <div style={{ display:'flex', flexDirection:'column', gap:6, alignItems:'flex-end', minWidth:100 }}>
                    <RiskBadge level={item.risk_level} />
                    <span style={{ fontSize:11, color:'var(--text-tertiary)' }}>Impact: {item.impact}</span>
                    <span style={{ fontSize:11, color:'var(--text-tertiary)' }}>Prob: {item.probability}</span>
                  </div>
                </div>
              ))}
            </div>
          </Card>
        </>
      )}
    </div>
  )
}
