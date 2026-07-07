import React, { useState, useEffect } from 'react'
import { analysisApi } from '../services/api'
import { Spinner, EmptyState, Alert } from '../components/UI'
import { downloadBlob } from '../utils/helpers'

const STATUS_STYLES = {
  'Passed':     { bg: '#dcfce7', color: '#15803d', border: '#86efac' },
  'Failed':     { bg: '#fee2e2', color: '#b91c1c', border: '#fca5a5' },
  'In Progress':{ bg: '#fef3c7', color: '#b45309', border: '#fcd34d' },
  'Not Run':    { bg: '#f1f5f9', color: '#64748b', border: '#cbd5e1' },
  'Blocked':    { bg: '#fce7f3', color: '#9d174d', border: '#f9a8d4' },
}

const RISK_COLORS = {
  Critical: '#b91c1c', High: '#d97706', Medium: '#2563eb', Low: '#059669',
}

function StatusBadge({ status }) {
  const s = STATUS_STYLES[status] || STATUS_STYLES['Not Run']
  return (
    <span style={{
      display: 'inline-block', padding: '3px 12px', borderRadius: 20, fontSize: 11,
      fontWeight: 600, background: s.bg, color: s.color,
      border: `1px solid ${s.border}`, whiteSpace: 'nowrap',
    }}>{status || 'Not Run'}</span>
  )
}

function parseTc(tc) {
  const m = tc.match(/^(TC-\d+)[:\s]+(.+)$/i)
  if (m) return { id: m[1], desc: m[2].trim() }
  return { id: '', desc: tc }
}

export default function TraceabilityPage() {
  const [sessions,    setSessions]    = useState([])
  const [sessionId,   setSessionId]   = useState(null)
  const [allRows,     setAllRows]     = useState([])   // all reqs in session
  const [selectedReq, setSelectedReq] = useState(null) // single selected req
  const [loading,     setLoading]     = useState(false)
  const [exporting,   setExporting]   = useState(false)
  const [error,       setError]       = useState(null)

  useEffect(() => { loadSessions() }, [])

  const loadSessions = async () => {
    try {
      const { data } = await analysisApi.getSessions()
      const done = data.filter(s => s.status === 'done')
      setSessions(done)
      if (done.length > 0) loadSession(done[0].id)
    } catch {}
  }

  const loadSession = async (id) => {
    setLoading(true); setError(null)
    setSessionId(Number(id)); setSelectedReq(null); setAllRows([])
    try {
      const { data } = await analysisApi.getSession(id)
      const rows = data.traceability || []
      setAllRows(rows)
      if (rows.length > 0) setSelectedReq(rows[0])
    } catch { setError('Failed to load traceability data') }
    finally { setLoading(false) }
  }

  const handleExport = async () => {
    if (!sessionId) return
    setExporting(true)
    try {
      const { data } = await analysisApi.exportTrace(sessionId)
      downloadBlob(data, `RTM_${sessionId}.xlsx`,
        'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    } finally { setExporting(false) }
  }

  const tcList = selectedReq?.test_cases || []
  const riskColor = RISK_COLORS[selectedReq?.risk_level] || '#6b7280'
  const cov = selectedReq?.coverage_pct ?? 0
  const covColor = cov >= 80 ? '#15803d' : cov >= 50 ? '#b45309' : '#b91c1c'

  const thin = '1px solid #e5e9ef'

  return (
    <div className="page">
      {/* ── Header ── */}
      <div className="page-header">
        <div>
          <h1 className="page-title">🔗 Requirement Traceability Matrix</h1>
          <p className="page-sub">Select a requirement to view its test coverage</p>
        </div>
        <div style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          {allRows.length > 0 && (
            <button className="btn-outline" onClick={handleExport} disabled={exporting}
              style={{ whiteSpace: 'nowrap' }}>
              {exporting ? '…' : '⬇ Export Excel'}
            </button>
          )}
        </div>
      </div>

      {error && <Alert message={error} onClose={() => setError(null)} />}

      {/* ── Selectors row ── */}
      <div style={{ display: 'flex', gap: 12, marginBottom: 20, flexWrap: 'wrap', alignItems: 'flex-end' }}>
        {/* Analysis session */}
        <div style={{ display: 'flex', flexDirection: 'column', gap: 4 }}>
          <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)',
            textTransform: 'uppercase', letterSpacing: '.05em' }}>Analysis Session</label>
          <select value={sessionId || ''}
            onChange={e => e.target.value && loadSession(e.target.value)}
            style={{ minWidth: 260, padding: '8px 12px', borderRadius: 7,
              border: '1px solid #d1d5db', fontSize: 13, background: '#fff' }}>
            <option value="">Select session…</option>
            {sessions.map(s => (
              <option key={s.id} value={s.id}>{s.name} ({s.total_issues} issues)</option>
            ))}
          </select>
        </div>

        {/* Requirement picker */}
        {allRows.length > 0 && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: 4, flex: 1, minWidth: 280 }}>
            <label style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-secondary)',
              textTransform: 'uppercase', letterSpacing: '.05em' }}>Select Requirement</label>
            <select value={selectedReq?.id ?? ''}
              onChange={e => {
                const r = allRows.find(r => String(r.id) === e.target.value)
                setSelectedReq(r || null)
              }}
              style={{ width: '100%', padding: '8px 12px', borderRadius: 7,
                border: '1px solid #2563eb', fontSize: 13, background: '#fff',
                color: '#1e3a8a', fontWeight: 500 }}>
              {allRows.map(r => (
                <option key={r.id} value={r.id}>
                  [{r.issue_type}] {r.issue_key} — {r.summary.length > 70 ? r.summary.slice(0, 70) + '…' : r.summary}
                </option>
              ))}
            </select>
          </div>
        )}
      </div>

      {loading ? (
        <div style={{ display: 'flex', justifyContent: 'center', padding: 60 }}><Spinner size={32} /></div>
      ) : !sessionId ? (
        <EmptyState icon="🔗" title="Select a session" desc="Choose a completed analysis session above to view the RTM." />
      ) : allRows.length === 0 ? (
        <EmptyState icon="🔗" title="No traceability data" desc="Run an AI analysis to generate the traceability matrix." />
      ) : !selectedReq ? null : (
        <>
          {/* ── Requirement detail card ── */}
          <div style={{ background: '#fff', border: '1px solid #e5e9ef', borderRadius: 10,
            boxShadow: '0 1px 4px rgba(0,0,0,.06)', marginBottom: 16, overflow: 'hidden' }}>
            <div style={{ background: '#1e3a5f', padding: '10px 20px', display: 'flex',
              alignItems: 'center', gap: 12, flexWrap: 'wrap' }}>
              <span style={{ fontFamily: 'monospace', fontSize: 13, fontWeight: 700,
                color: '#93c5fd', background: 'rgba(255,255,255,.1)',
                padding: '3px 10px', borderRadius: 5 }}>
                {selectedReq.issue_key}
              </span>
              <span style={{ fontSize: 13, color: '#e2e8f0', fontWeight: 500, flex: 1 }}>
                {selectedReq.summary}
              </span>
              <span style={{ fontSize: 11, padding: '2px 10px', borderRadius: 4,
                background: 'rgba(255,255,255,.15)', color: '#cbd5e1' }}>
                {selectedReq.issue_type}
              </span>
            </div>
            <div style={{ display: 'flex', gap: 0, borderTop: '1px solid #e5e9ef' }}>
              {[
                { label: 'Module',    value: selectedReq.module || '—' },
                { label: 'Risk',      value: selectedReq.risk_level || '—', color: riskColor },
                { label: 'Priority',  value: selectedReq.priority || '—' },
                { label: 'Coverage',  value: `${cov}%`, color: covColor },
                { label: 'Test Cases',value: tcList.length, color: '#185FA5' },
              ].map((item, i, arr) => (
                <div key={item.label} style={{
                  flex: 1, padding: '10px 16px', textAlign: 'center',
                  borderRight: i < arr.length - 1 ? thin : 'none',
                }}>
                  <div style={{ fontSize: 10, fontWeight: 700, color: '#9ca3af',
                    textTransform: 'uppercase', letterSpacing: '.06em', marginBottom: 2 }}>
                    {item.label}
                  </div>
                  <div style={{ fontSize: 15, fontWeight: 700, color: item.color || '#111827' }}>
                    {item.value}
                  </div>
                </div>
              ))}
            </div>
          </div>

          {/* ── RTM Table ── */}
          <div style={{ background: '#fff', border: '1px solid #e5e9ef', borderRadius: 10,
            boxShadow: '0 1px 4px rgba(0,0,0,.06)', overflow: 'hidden' }}>

            {/* Table title */}
            <div style={{ padding: '10px 16px', borderBottom: thin, background: '#f8fafc',
              display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: '#374151' }}>
                Test Cases ({tcList.length})
              </span>
              <div style={{ display: 'flex', gap: 12 }}>
                {Object.entries(STATUS_STYLES).map(([s, st]) => (
                  <span key={s} style={{ fontSize: 11, display: 'flex', alignItems: 'center', gap: 4 }}>
                    <span style={{ width: 7, height: 7, borderRadius: '50%',
                      background: st.color, display: 'inline-block' }} />
                    <span style={{ color: '#6b7280' }}>{s}</span>
                  </span>
                ))}
              </div>
            </div>

            {tcList.length === 0 ? (
              <div style={{ padding: 32, textAlign: 'center', color: '#9ca3af', fontSize: 13 }}>
                No test cases generated for this requirement.
              </div>
            ) : (
              <div style={{ overflowX: 'auto' }}>
                <table style={{ width: '100%', borderCollapse: 'collapse' }}>
                  <thead>
                    <tr style={{ background: '#1e3a5f' }}>
                      {[
                        { label: '#',            w: 42  },
                        { label: 'TC ID',        w: 80  },
                        { label: 'Test Case Description', w: null },
                        { label: 'Status',       w: 130 },
                        { label: 'Defect ID',    w: 110 },
                      ].map(h => (
                        <th key={h.label} style={{
                          padding: '10px 14px', textAlign: h.label === '#' ? 'center' : 'left',
                          fontSize: 11, fontWeight: 700, color: '#fff',
                          textTransform: 'uppercase', letterSpacing: '.05em',
                          ...(h.w ? { width: h.w, minWidth: h.w } : {}),
                        }}>{h.label}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {tcList.map((tc, i) => {
                      const { id, desc } = parseTc(tc)
                      const rowBg = i % 2 === 0 ? '#f8fafc' : '#ffffff'
                      return (
                        <tr key={i} style={{ background: rowBg, borderBottom: thin }}
                          onMouseEnter={e => e.currentTarget.style.background = '#eff6ff'}
                          onMouseLeave={e => e.currentTarget.style.background = rowBg}>
                          {/* # */}
                          <td style={{ padding: '10px 14px', textAlign: 'center',
                            fontSize: 12, color: '#9ca3af', fontWeight: 600 }}>{i + 1}</td>
                          {/* TC ID */}
                          <td style={{ padding: '10px 14px' }}>
                            {id ? (
                              <span style={{ fontFamily: 'monospace', fontSize: 11, fontWeight: 700,
                                color: '#2563eb', background: '#eff6ff', padding: '3px 8px',
                                borderRadius: 4, border: '1px solid #bfdbfe' }}>{id}</span>
                            ) : (
                              <span style={{ color: '#9ca3af', fontSize: 11 }}>—</span>
                            )}
                          </td>
                          {/* Description */}
                          <td style={{ padding: '10px 14px', fontSize: 13,
                            color: '#1f2937', lineHeight: 1.55 }}>{desc}</td>
                          {/* Status */}
                          <td style={{ padding: '10px 14px' }}>
                            <StatusBadge status="Not Run" />
                          </td>
                          {/* Defect ID */}
                          <td style={{ padding: '10px 14px', fontSize: 12, color: '#9ca3af' }}>N/A</td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Nav between requirements */}
          {allRows.length > 1 && (
            <div style={{ display: 'flex', justifyContent: 'space-between', marginTop: 12 }}>
              {(() => {
                const idx = allRows.findIndex(r => r.id === selectedReq.id)
                const prev = allRows[idx - 1]
                const next = allRows[idx + 1]
                return (
                  <>
                    <button className="btn-outline" disabled={!prev}
                      onClick={() => prev && setSelectedReq(prev)}
                      style={{ fontSize: 12, opacity: prev ? 1 : 0.4 }}>
                      ‹ {prev ? `${prev.issue_key}` : 'Previous'}
                    </button>
                    <span style={{ fontSize: 12, color: '#9ca3af', alignSelf: 'center' }}>
                      {idx + 1} / {allRows.length}
                    </span>
                    <button className="btn-outline" disabled={!next}
                      onClick={() => next && setSelectedReq(next)}
                      style={{ fontSize: 12, opacity: next ? 1 : 0.4 }}>
                      {next ? `${next.issue_key}` : 'Next'} ›
                    </button>
                  </>
                )
              })()}
            </div>
          )}
        </>
      )}
    </div>
  )
}
