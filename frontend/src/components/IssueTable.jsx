import { useState, useEffect, useCallback } from 'react'
import { jiraApi } from '../services/api'
import { Badge, PriorityDot, Spinner, EmptyState, Alert } from './UI'
import { downloadBlob } from '../utils/helpers'

const COLUMNS = [
  { key: 'key',        label: 'Key',      field: 'key' },
  { key: 'summary',    label: 'Summary',  field: 'summary' },
  { key: 'issue_type', label: 'Type',     field: 'issue_type' },
  { key: 'status',     label: 'Status',   field: 'status' },
  { key: 'priority',   label: 'Priority', field: 'priority' },
  { key: 'assignee',   label: 'Assignee', field: 'assignee' },
  { key: 'sprint',     label: 'Sprint',   field: 'sprint' },
  { key: 'updated_at', label: 'Updated',  field: 'updated_at' },
]

function SortIcon({ col, sortCol, sortDir }) {
  if (sortCol !== col) return <span style={{ opacity: 0.3, fontSize: 10, marginLeft: 4 }}>⇅</span>
  return <span style={{ fontSize: 10, marginLeft: 4, color: 'var(--primary)' }}>{sortDir === 'asc' ? '↑' : '↓'}</span>
}

export default function IssueTable({ issueType, sprintName, onAnalyze }) {
  const [issues,    setIssues]    = useState([])
  const [total,     setTotal]     = useState(0)
  const [page,      setPage]      = useState(1)
  const [loading,   setLoading]   = useState(false)
  const [error,     setError]     = useState(null)
  const [search,    setSearch]    = useState('')
  const [priority,  setPriority]  = useState('')
  const [status,    setStatus]    = useState('')
  const [selected,  setSelected]  = useState(new Set())
  const [exporting, setExporting] = useState(false)
  const [sortCol,   setSortCol]   = useState('updated_at')
  const [sortDir,   setSortDir]   = useState('desc')

  const handleSort = (col) => {
    if (sortCol === col) {
      setSortDir(d => d === 'asc' ? 'desc' : 'asc')
    } else {
      setSortCol(col)
      setSortDir('asc')
    }
    setPage(1)
  }

  const load = useCallback(async () => {
    setLoading(true); setError(null)
    try {
      const { data } = await jiraApi.getIssues({
        issue_type: issueType,
        sprint:     sprintName  || undefined,
        search:     search      || undefined,
        priority:   priority    || undefined,
        status:     status      || undefined,
        sort_by:    sortCol,
        sort_dir:   sortDir,
        page,
        page_size:  50,
      })
      setIssues(data.issues); setTotal(data.total)
    } catch (e) { setError(e.response?.data?.detail || 'Failed to load issues') }
    finally { setLoading(false) }
  }, [issueType, sprintName, search, priority, status, sortCol, sortDir, page])

  useEffect(() => { load() }, [load])

  const toggleSelect = (key) => {
    setSelected(prev => { const s = new Set(prev); s.has(key) ? s.delete(key) : s.add(key); return s })
  }
  const selectAll = () => setSelected(issues.length === selected.size ? new Set() : new Set(issues.map(i => i.key)))

  const handleExcel = async () => {
    setExporting(true)
    try {
      const { data } = await jiraApi.exportExcel(issueType)
      downloadBlob(data, `${issueType||'issues'}.xlsx`, 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet')
    } finally { setExporting(false) }
  }

  const handleAnalyze = () => {
    const keys = selected.size > 0 ? [...selected] : issues.map(i => i.key)
    onAnalyze?.(keys)
  }

  const pages = Math.ceil(total / 50)

  const thStyle = (col) => ({
    cursor: 'pointer',
    userSelect: 'none',
    whiteSpace: 'nowrap',
    background: sortCol === col ? 'var(--bg-hover)' : undefined,
  })

  return (
    <div className="issue-table-wrap">
      {error && <Alert message={error} onClose={() => setError(null)} />}
      <div className="table-toolbar">
        <input className="search-input" placeholder="Search issues…" value={search}
          onChange={e => { setSearch(e.target.value); setPage(1) }} />
        <select value={priority} onChange={e => { setPriority(e.target.value); setPage(1) }}>
          <option value="">Priority</option>
          {['Critical','High','Medium','Low'].map(p => <option key={p} value={p}>{p}</option>)}
        </select>
        <select value={status} onChange={e => { setStatus(e.target.value); setPage(1) }}>
          <option value="">Status</option>
          {['Open','Dev-Assigned','Dev-In-Progress','QA-Open','QA-InProgress','QA-Completed','Completed'].map(s => <option key={s} value={s}>{s}</option>)}
        </select>
        <div style={{ flex:1 }} />
        {selected.size > 0 && <span style={{ fontSize:12, color:'var(--text-secondary)' }}>{selected.size} selected</span>}
        <button className="btn-outline" onClick={handleAnalyze} disabled={issues.length===0}>
          🧠 Analyze{selected.size > 0 ? ` (${selected.size})` : ' All'}
        </button>
        <button className="btn-outline" onClick={handleExcel} disabled={exporting || issues.length===0}>
          {exporting ? '…' : '⬇ Excel'}
        </button>
      </div>

      {loading ? (
        <div style={{ display:'flex', justifyContent:'center', padding:40 }}><Spinner size={28} /></div>
      ) : issues.length === 0 ? (
        <EmptyState icon="📭" title="No issues found" desc="Sync from Jira or adjust your filters." />
      ) : (
        <>
          <div style={{ overflowX:'auto' }}>
            <table className="data-table">
              <thead>
                <tr>
                  <th><input type="checkbox" onChange={selectAll} checked={selected.size === issues.length && issues.length > 0} /></th>
                  {COLUMNS.map(col => (
                    <th key={col.key} style={thStyle(col.key)} onClick={() => handleSort(col.key)}>
                      {col.label}
                      <SortIcon col={col.key} sortCol={sortCol} sortDir={sortDir} />
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {issues.map(i => (
                  <tr key={i.key} className={selected.has(i.key) ? 'selected' : ''}>
                    <td><input type="checkbox" checked={selected.has(i.key)} onChange={() => toggleSelect(i.key)} /></td>
                    <td><span className="issue-key">{i.key}</span></td>
                    <td className="summary-cell" title={i.summary}>{i.summary}</td>
                    <td><Badge label={i.issue_type} /></td>
                    <td><Badge label={i.status} /></td>
                    <td><PriorityDot priority={i.priority} /></td>
                    <td style={{ fontSize:12, color:'var(--text-secondary)' }}>{i.assignee || '—'}</td>
                    <td style={{ fontSize:12, color:'var(--text-secondary)' }}>{i.sprint || '—'}</td>
                    <td style={{ fontSize:12, color:'var(--text-tertiary)', whiteSpace:'nowrap' }}>
                      {i.updated_at ? new Date(i.updated_at).toLocaleDateString() : '—'}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          {pages > 1 && (
            <div className="pagination">
              <button disabled={page===1} onClick={()=>setPage(p=>p-1)}>‹ Prev</button>
              <span>Page {page} of {pages} · {total} total</span>
              <button disabled={page===pages} onClick={()=>setPage(p=>p+1)}>Next ›</button>
            </div>
          )}
        </>
      )}
    </div>
  )
}
