export function downloadBlob(data, filename, mime) {
  const url  = window.URL.createObjectURL(new Blob([data], { type: mime }))
  const link = document.createElement('a')
  link.href  = url
  link.setAttribute('download', filename)
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.URL.revokeObjectURL(url)
}

export const PRIORITY_COLOR = {
  Highest: '#E24B4A', High: '#EF9F27', Medium: '#378ADD', Low: '#639922', Lowest: '#888780',
}
export const RISK_COLOR = { Critical: '#E24B4A', High: '#EF9F27', Medium: '#378ADD', Low: '#639922' }
export const STATUS_STYLE = {
  'To Do':      { bg:'#E6F1FB', color:'#185FA5', border:'#378ADD' },
  'In Progress':{ bg:'#FAEEDA', color:'#854F0B', border:'#EF9F27' },
  'Done':       { bg:'#EAF3DE', color:'#3B6D11', border:'#639922' },
  'Closed':     { bg:'#EAF3DE', color:'#3B6D11', border:'#639922' },
  'Open':       { bg:'#FCEBEB', color:'#A32D2D', border:'#E24B4A' },
  'Resolved':   { bg:'#E1F5EE', color:'#0F6E56', border:'#1D9E75' },
}
export const TYPE_STYLE = {
  'Story':          { bg:'#E6F1FB', color:'#185FA5', border:'#378ADD' },
  'Bug':            { bg:'#FCEBEB', color:'#A32D2D', border:'#E24B4A' },
  'Technical Debt': { bg:'#FAEEDA', color:'#854F0B', border:'#EF9F27' },
}
