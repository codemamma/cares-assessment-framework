import { Routes, Route } from 'react-router-dom'
import LandingPage from '@/pages/LandingPage'
import AssessmentPage from '@/pages/AssessmentPage'
import ResultsPage from '@/pages/ResultsPage'
import DashboardPage from '@/pages/DashboardPage'
import LoginPage from '@/pages/LoginPage'
import MfaPage from '@/pages/MfaPage'
import SetPasswordPage from '@/pages/SetPasswordPage'
import { RequireDashboardAuth } from '@/components/auth/RequireDashboardAuth'
import { Footer } from '@/components/shared/Footer'

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/assessment" element={<AssessmentPage />} />
        <Route path="/results" element={<ResultsPage />} />
        <Route
          path="/dashboard"
          element={
            <RequireDashboardAuth>
              <DashboardPage />
            </RequireDashboardAuth>
          }
        />
        <Route path="/login" element={<LoginPage />} />
        <Route path="/login/mfa" element={<MfaPage />} />
        <Route path="/auth/set-password" element={<SetPasswordPage />} />
      </Routes>
      <Footer />
    </>
  )
}
