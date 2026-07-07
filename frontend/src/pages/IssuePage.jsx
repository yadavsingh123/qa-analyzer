import { useNavigate } from 'react-router-dom'
import IssueTable from '../components/IssueTable'

export function StoriesPage({ sprintName }) {
  const navigate = useNavigate()
  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">📖 User Stories</h1>
          <p className="page-sub">{sprintName ? `Sprint: ${sprintName}` : 'Functional requirements from Jira'}</p>
        </div>
      </div>
      <IssueTable issueType="Story" sprintName={sprintName} onAnalyze={(keys) => navigate(`/analysis?keys=${keys.join(',')}`)} />
    </div>
  )
}

export function BugsPage({ sprintName }) {
  const navigate = useNavigate()
  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">🐛 Bugs</h1>
          <p className="page-sub">{sprintName ? `Sprint: ${sprintName}` : 'Defects and issues tracked in Jira'}</p>
        </div>
      </div>
      <IssueTable issueType="Bug" sprintName={sprintName} onAnalyze={(keys) => navigate(`/analysis?keys=${keys.join(',')}`)} />
    </div>
  )
}

export function TechDebtPage({ sprintName }) {
  const navigate = useNavigate()
  return (
    <div className="page">
      <div className="page-header">
        <div>
          <h1 className="page-title">⚙️ Technical Debt</h1>
          <p className="page-sub">{sprintName ? `Sprint: ${sprintName}` : 'Technical improvements and debt items'}</p>
        </div>
      </div>
      <IssueTable issueType="Technical Debt" sprintName={sprintName} onAnalyze={(keys) => navigate(`/analysis?keys=${keys.join(',')}`)} />
    </div>
  )
}
