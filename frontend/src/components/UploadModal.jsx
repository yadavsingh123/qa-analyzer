import { useState, useRef, useCallback } from 'react'
import { createPortal } from 'react-dom'
import { uploadApi, analysisApi } from '../services/api'
import { Spinner } from './UI'

const ACCEPT = '.pdf,.doc,.docx,.xls,.xlsx,.csv,.txt'
const TYPE_COLORS = { Story: '#2563eb', Bug: '#dc2626', 'Technical Debt': '#d97706' }
const PRI_COLORS  = { Highest: '#dc2626', High: '#d97706', Medium: '#2563eb', Low: '#16a34a', Lowest: '#6b7280' }

const STEPS = { idle: 0, uploading: 1, preview: 2, saving: 3, analyzing: 4, done: 5 }

export default function UploadModal({ onClose, onAnalysisDone }) {
  const [step,      setStep]      = useState(STEPS.idle)
  const [dragOver,  setDragOver]  = useState(false)
  const [filename,  setFilename]  = useState('')
  const [charCount, setCharCount] = useState(0)
  const [stories,   setStories]   = useState([])
  const [error,     setError]     = useState(null)
  const [sessionId, setSessionId] = useState(null)
  const fileRef = useRef()

  // ── helpers ──────────────────────────────────────────────────────────────

  const processFile = useCallback(async (file) => {
    setError(null)
    setStep(STEPS.uploading)
    setFilename(file.name)
    try {
      const { data } = await uploadApi.extract(file)
      setCharCount(data.char_count)
      // Normalise stories: ensure all fields present
      const normalised = (data.stories || []).map((s, i) => ({
        _id:         i,
        issue_type:  s.issue_type  || 'Story',
        summary:     s.summary     || '',
        description: s.description || '',
        priority:    s.priority    || 'Medium',
        components:  Array.isArray(s.components) ? s.components : [],
        labels:      Array.isArray(s.labels)     ? s.labels     : ['uploaded'],
      }))
      setStories(normalised)
      setStep(STEPS.preview)
    } catch (e) {
      setError(e.response?.data?.detail || e.message || 'Extraction failed')
      setStep(STEPS.idle)
    }
  }, [])

  const handleFilePick = (e) => {
    const file = e.target.files?.[0]
    if (file) processFile(file)
  }

  const handleDrop = (e) => {
    e.preventDefault(); setDragOver(false)
    const file = e.dataTransfer.files?.[0]
    if (file) processFile(file)
  }

  const removeStory = (id) => setStories(s => s.filter(x => x._id !== id))

  const updateStory = (id, field, value) =>
    setStories(s => s.map(x => x._id === id ? { ...x, [field]: value } : x))

  const handleConfirm = async () => {
    setError(null)
    setStep(STEPS.saving)
    try {
      const payload = stories.map(({ _id, ...s }) => s)  // strip internal _id
      const { data } = await uploadApi.confirm(filename, payload)
      setStep(STEPS.analyzing)
      // Trigger existing analysis pipeline on the saved issue keys
      const sessionName = `Upload: ${filename}`
      const res = await analysisApi.run({ issue_keys: data.issue_keys, name: sessionName })
      setSessionId(res.data.session_id)
      setStep(STEPS.done)
      onAnalysisDone?.(res.data.session_id)
    } catch (e) {
      setError(e.response?.data?.detail || e.message || 'Failed')
      setStep(STEPS.preview)
    }
  }

  // ── render ────────────────────────────────────────────────────────────────

  const thin = '1px solid #e5e9ef'

  const modal = (
    <>
      {/* Backdrop */}
      <div onClick={onClose} style={{
        position: 'fixed', inset: 0, zIndex: 10000,
        background: 'rgba(0,0,0,0.55)', backdropFilter: 'blur(3px)',
      }} />

      {/* Panel */}
      <div style={{
        position: 'fixed', top: '50%', left: '50%', zIndex: 10001,
        transform: 'translate(-50%,-50%)',
        width: 'min(900px, 96vw)',
        maxHeight: '90vh',
        background: '#fff', borderRadius: 14,
        boxShadow: '0 24px 64px rgba(0,0,0,0.28)',
        display: 'flex', flexDirection: 'column',
        overflow: 'hidden',
      }}>

        {/* Header */}
        <div style={{
          background: '#1e3a5f', padding: '14px 20px',
          display: 'flex', alignItems: 'center', gap: 10,
          flexShrink: 0,
        }}>
          <span style={{ fontSize: 20 }}>📄</span>
          <div style={{ flex: 1 }}>
            <div style={{ color: '#fff', fontWeight: 700, fontSize: 15 }}>
              Upload Requirements File
            </div>
            <div style={{ color: '#93c5fd', fontSize: 12 }}>
              PDF · Word · Excel · CSV · TXT → AI extracts User Stories
            </div>
          </div>
          <button onClick={onClose} style={{
            background: 'rgba(255,255,255,.15)', border: 'none', color: '#fff',
            borderRadius: 6, padding: '4px 10px', cursor: 'pointer', fontSize: 16,
          }}>✕</button>
        </div>

        {/* Body */}
        <div style={{ flex: 1, overflowY: 'auto', padding: 20 }}>

          {/* Error */}
          {error && (
            <div style={{
              background: '#fef2f2', border: '1px solid #fca5a5', borderRadius: 8,
              padding: '10px 14px', marginBottom: 14, color: '#b91c1c', fontSize: 13,
            }}>
              ⚠ {error}
            </div>
          )}

          {/* ── IDLE: drop zone ── */}
          {step === STEPS.idle && (
            <div
              onDragOver={e => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={handleDrop}
              onClick={() => fileRef.current?.click()}
              style={{
                border: `2px dashed ${dragOver ? '#2563eb' : '#cbd5e1'}`,
                borderRadius: 12, padding: '52px 24px', textAlign: 'center',
                cursor: 'pointer', transition: 'all .2s',
                background: dragOver ? '#eff6ff' : '#f8fafc',
              }}
            >
              <div style={{ fontSize: 48, marginBottom: 12 }}>📂</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: '#1e3a5f', marginBottom: 6 }}>
                Drop your requirements file here
              </div>
              <div style={{ fontSize: 13, color: '#6b7280', marginBottom: 18 }}>
                or click to browse
              </div>
              <div style={{ display: 'flex', gap: 8, justifyContent: 'center', flexWrap: 'wrap' }}>
                {['PDF', 'Word (.docx)', 'Excel (.xlsx)', 'CSV', 'TXT'].map(t => (
                  <span key={t} style={{
                    background: '#e0f2fe', color: '#0369a1', fontSize: 11, fontWeight: 600,
                    padding: '3px 10px', borderRadius: 20, border: '1px solid #bae6fd',
                  }}>{t}</span>
                ))}
              </div>
              <input ref={fileRef} type="file" accept={ACCEPT}
                style={{ display: 'none' }} onChange={handleFilePick} />
            </div>
          )}

          {/* ── UPLOADING: spinner ── */}
          {step === STEPS.uploading && (
            <div style={{ textAlign: 'center', padding: '60px 0' }}>
              <Spinner size={40} />
              <div style={{ marginTop: 16, fontSize: 14, color: '#374151', fontWeight: 600 }}>
                Extracting text & generating User Stories…
              </div>
              <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 6 }}>
                AI is reading <strong>{filename}</strong>
              </div>
            </div>
          )}

          {/* ── SAVING / ANALYZING ── */}
          {(step === STEPS.saving || step === STEPS.analyzing) && (
            <div style={{ textAlign: 'center', padding: '60px 0' }}>
              <Spinner size={40} />
              <div style={{ marginTop: 16, fontSize: 14, color: '#374151', fontWeight: 600 }}>
                {step === STEPS.saving ? 'Saving stories to database…' : 'Running AI Analysis…'}
              </div>
              <div style={{ fontSize: 12, color: '#9ca3af', marginTop: 6 }}>
                {step === STEPS.analyzing
                  ? 'Generating traceability matrix, risk assessment and test cases'
                  : 'Please wait…'}
              </div>
            </div>
          )}

          {/* ── DONE ── */}
          {step === STEPS.done && (
            <div style={{ textAlign: 'center', padding: '52px 0' }}>
              <div style={{ fontSize: 52, marginBottom: 12 }}>🎉</div>
              <div style={{ fontSize: 16, fontWeight: 700, color: '#15803d', marginBottom: 6 }}>
                Analysis Complete!
              </div>
              <div style={{ fontSize: 13, color: '#6b7280', marginBottom: 24 }}>
                {stories.length} stories processed · Session #{sessionId}
              </div>
              <div style={{ display: 'flex', gap: 10, justifyContent: 'center' }}>
                <button onClick={onClose} className="btn-outline" style={{ fontSize: 13 }}>
                  Close
                </button>
                <button
                  onClick={() => { window.location.href = `/analysis?session=${sessionId}` }}
                  className="btn-primary" style={{ fontSize: 13 }}>
                  View Analysis →
                </button>
              </div>
            </div>
          )}

          {/* ── PREVIEW: story table ── */}
          {step === STEPS.preview && (
            <>
              {/* Summary bar */}
              <div style={{
                display: 'flex', gap: 16, marginBottom: 14, flexWrap: 'wrap',
                background: '#f0fdf4', border: '1px solid #bbf7d0',
                borderRadius: 8, padding: '10px 14px', alignItems: 'center',
              }}>
                <span style={{ fontSize: 13, color: '#15803d', fontWeight: 700 }}>
                  ✅ AI extracted {stories.length} User Stories from <em>{filename}</em>
                </span>
                <span style={{ fontSize: 12, color: '#6b7280' }}>
                  ({(charCount / 1000).toFixed(1)}k chars read)
                </span>
                <button
                  onClick={() => { setStep(STEPS.idle); setStories([]); setError(null) }}
                  style={{ marginLeft: 'auto', fontSize: 11, color: '#6b7280',
                    background: 'none', border: 'none', cursor: 'pointer', textDecoration: 'underline' }}>
                  Upload different file
                </button>
              </div>

              {stories.length === 0 ? (
                <div style={{ textAlign: 'center', padding: 24, color: '#9ca3af', fontSize: 13 }}>
                  No stories extracted. Try a different file.
                </div>
              ) : (
                <div style={{ overflowX: 'auto' }}>
                  <table style={{ width: '100%', borderCollapse: 'collapse', fontSize: 12 }}>
                    <thead>
                      <tr style={{ background: '#1e3a5f' }}>
                        {['#', 'Type', 'Summary', 'Priority', 'Module', ''].map(h => (
                          <th key={h} style={{
                            padding: '9px 12px', color: '#fff', fontWeight: 700,
                            fontSize: 11, textTransform: 'uppercase', letterSpacing: '.04em',
                            textAlign: h === '#' ? 'center' : 'left',
                          }}>{h}</th>
                        ))}
                      </tr>
                    </thead>
                    <tbody>
                      {stories.map((s, i) => {
                        const rowBg = i % 2 === 0 ? '#f8fafc' : '#fff'
                        return (
                          <tr key={s._id} style={{ background: rowBg, borderBottom: thin }}>
                            {/* # */}
                            <td style={{ padding: '8px 12px', textAlign: 'center', color: '#9ca3af', fontWeight: 700 }}>
                              {i + 1}
                            </td>
                            {/* Type */}
                            <td style={{ padding: '8px 12px' }}>
                              <select value={s.issue_type}
                                onChange={e => updateStory(s._id, 'issue_type', e.target.value)}
                                style={{
                                  border: '1px solid #d1d5db', borderRadius: 4, padding: '2px 6px',
                                  fontSize: 11, fontWeight: 700,
                                  color: TYPE_COLORS[s.issue_type] || '#374151',
                                  background: '#fff',
                                }}>
                                <option>Story</option>
                                <option>Bug</option>
                                <option>Technical Debt</option>
                              </select>
                            </td>
                            {/* Summary */}
                            <td style={{ padding: '8px 12px' }}>
                              <input
                                value={s.summary}
                                onChange={e => updateStory(s._id, 'summary', e.target.value)}
                                style={{
                                  width: '100%', border: '1px solid transparent',
                                  borderRadius: 4, padding: '3px 6px', fontSize: 12,
                                  background: 'transparent', color: '#111827',
                                }}
                                onFocus={e => e.target.style.borderColor = '#3b82f6'}
                                onBlur={e => e.target.style.borderColor = 'transparent'}
                              />
                            </td>
                            {/* Priority */}
                            <td style={{ padding: '8px 12px' }}>
                              <select value={s.priority}
                                onChange={e => updateStory(s._id, 'priority', e.target.value)}
                                style={{
                                  border: '1px solid #d1d5db', borderRadius: 4, padding: '2px 6px',
                                  fontSize: 11, fontWeight: 600,
                                  color: PRI_COLORS[s.priority] || '#374151',
                                  background: '#fff',
                                }}>
                                {['Highest','High','Medium','Low','Lowest'].map(p =>
                                  <option key={p}>{p}</option>
                                )}
                              </select>
                            </td>
                            {/* Module */}
                            <td style={{ padding: '8px 12px' }}>
                              <span style={{ fontSize: 11, color: '#6b7280' }}>
                                {s.components[0] || '—'}
                              </span>
                            </td>
                            {/* Delete */}
                            <td style={{ padding: '8px 10px', textAlign: 'center' }}>
                              <button onClick={() => removeStory(s._id)}
                                title="Remove this story"
                                style={{
                                  background: 'none', border: 'none', cursor: 'pointer',
                                  color: '#f87171', fontSize: 16, lineHeight: 1, padding: 2,
                                }}>✕</button>
                            </td>
                          </tr>
                        )
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </>
          )}
        </div>

        {/* Footer */}
        {step === STEPS.preview && (
          <div style={{
            padding: '12px 20px', borderTop: thin,
            display: 'flex', justifyContent: 'space-between', alignItems: 'center',
            background: '#f8fafc', flexShrink: 0,
          }}>
            <span style={{ fontSize: 12, color: '#6b7280' }}>
              {stories.length} {stories.length === 1 ? 'story' : 'stories'} · Edit inline before confirming
            </span>
            <div style={{ display: 'flex', gap: 8 }}>
              <button onClick={onClose} className="btn-outline" style={{ fontSize: 13 }}>
                Cancel
              </button>
              <button
                onClick={handleConfirm}
                disabled={stories.length === 0}
                className="btn-primary"
                style={{ fontSize: 13, opacity: stories.length === 0 ? 0.5 : 1 }}>
                ✅ Confirm & Run Analysis ({stories.length})
              </button>
            </div>
          </div>
        )}
      </div>
    </>
  )

  return createPortal(modal, document.body)
}
