import axios from 'axios'

const api = axios.create({ baseURL: '/api', withCredentials: false })

api.interceptors.request.use(cfg => {
  const token = localStorage.getItem('qa_token')
  if (token) cfg.headers.Authorization = `Bearer ${token}`
  return cfg
})

api.interceptors.response.use(
  r => r,
  err => {
    if (err.response?.status === 401) {
      localStorage.removeItem('qa_token')
      localStorage.removeItem('qa_user')
      window.location.href = '/login'
    }
    return Promise.reject(err)
  }
)

export default api

// ── Auth ──────────────────────────────────────────────────────────────────
export const authApi = {
  login:    (username, password) => api.post('/auth/login', new URLSearchParams({ username, password })),
  register: (data)               => api.post('/auth/register', data),
  me:       ()                   => api.get('/auth/me'),
  logout:   ()                   => api.post('/auth/logout'),
}

// ── Jira ──────────────────────────────────────────────────────────────────
export const jiraApi = {
  getConfig:   ()              => api.get('/jira/config'),
  getSprints:  ()              => api.get('/jira/sprints'),
  sync:        (max, sprintId) => api.post('/jira/sync', null, { params: { max_each: max || 50, ...(sprintId ? { sprint_id: sprintId } : {}) } }),
  getIssues:   (params)        => api.get('/jira/issues', { params }),
  getStats:    (sprint)        => api.get('/jira/stats', { params: sprint ? { sprint } : {} }),
  exportExcel: (type)          => api.get('/jira/export/excel', { params: { issue_type: type }, responseType: 'blob' }),
  exportCsv:   ()              => api.get('/jira/export/csv', { responseType: 'blob' }),
}

// ── Upload ────────────────────────────────────────────────────────────────
export const uploadApi = {
  extract: (file) => {
    const form = new FormData()
    form.append('file', file)
    return api.post('/upload/extract', form, { headers: { 'Content-Type': 'multipart/form-data' } })
  },
  confirm: (filename, stories) => api.post('/upload/confirm', { filename, stories }),
}

// ── Analysis ──────────────────────────────────────────────────────────────
export const analysisApi = {
  run:            (data)       => api.post('/analysis/run', data),
  getSessions:    ()           => api.get('/analysis/sessions'),
  getSession:     (id)         => api.get(`/analysis/sessions/${id}`),
  exportTrace:    (id)         => api.get(`/analysis/sessions/${id}/export/traceability`, { responseType: 'blob' }),
  exportRisk:     (id)         => api.get(`/analysis/sessions/${id}/export/risk`, { responseType: 'blob' }),
}
