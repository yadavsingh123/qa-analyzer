import { useState } from 'react'
import { BrowserRouter, Routes, Route, Navigate, useLocation } from 'react-router-dom'
import { AuthProvider, useAuth } from './context/AuthContext'
import Sidebar from './components/Sidebar'
import DashboardPage from './pages/DashboardPage'
import { StoriesPage, BugsPage, TechDebtPage } from './pages/IssuePage'
import AnalysisPage from './pages/AnalysisPage'
import TraceabilityPage from './pages/TraceabilityPage'
import RiskPage from './pages/RiskPage'
import LoginPage from './pages/LoginPage'
import RegisterPage from './pages/RegisterPage'

function ProtectedLayout() {
  const { user } = useAuth()
  const location = useLocation()
  const [stats, setStats] = useState(null)
  const [selectedSprint, setSelectedSprint] = useState(null) // {id, name} | null — shared across all pages
  if (!user) return <Navigate to="/login" state={{ from: location }} replace />
  return (
    <div className="app-layout">
      <Sidebar stats={stats} selectedSprint={selectedSprint} />
      <main className="main-content">
        <Routes>
          <Route path="/"             element={<DashboardPage onStatsLoad={setStats} selectedSprint={selectedSprint} setSelectedSprint={setSelectedSprint} />} />
          <Route path="/stories"      element={<StoriesPage   sprintName={selectedSprint?.name} />} />
          <Route path="/bugs"         element={<BugsPage      sprintName={selectedSprint?.name} />} />
          <Route path="/tech-debt"    element={<TechDebtPage  sprintName={selectedSprint?.name} />} />
          <Route path="/analysis"     element={<AnalysisPage />} />
          <Route path="/traceability" element={<TraceabilityPage />} />
          <Route path="/risk"         element={<RiskPage />} />
        </Routes>
      </main>
    </div>
  )
}

export default function App() {
  return (
    <AuthProvider>
      <BrowserRouter>
        <Routes>
          <Route path="/login"    element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/*"        element={<ProtectedLayout />} />
        </Routes>
      </BrowserRouter>
    </AuthProvider>
  )
}
