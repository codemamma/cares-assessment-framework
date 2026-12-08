import { lazy, Suspense } from 'react'
import { Routes, Route } from 'react-router-dom'
import LandingPage from '@/pages/LandingPage'
import AssessmentPage from '@/pages/AssessmentPage'
import ResultsPage from '@/pages/ResultsPage'
import { Footer } from '@/components/shared/Footer'

// Dashboard and auth screens load on demand, so readers taking the
// assessment don't download the Supabase auth client.
const DashboardRoute = lazy(() => import('@/pages/DashboardRoute'))
const LoginPage = lazy(() => import('@/pages/LoginPage'))
const MfaPage = lazy(() => import('@/pages/MfaPage'))
const SetPasswordPage = lazy(() => import('@/pages/SetPasswordPage'))
const UnsubscribePage = lazy(() => import('@/pages/UnsubscribePage'))

const loading = <div className="min-h-screen bg-[#07111f]" />

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/assessment" element={<AssessmentPage />} />
        <Route path="/results" element={<ResultsPage />} />
        <Route path="/dashboard" element={<Suspense fallback={loading}><DashboardRoute /></Suspense>} />
        <Route path="/login" element={<Suspense fallback={loading}><LoginPage /></Suspense>} />
        <Route path="/login/mfa" element={<Suspense fallback={loading}><MfaPage /></Suspense>} />
        <Route path="/auth/set-password" element={<Suspense fallback={loading}><SetPasswordPage /></Suspense>} />
        <Route path="/unsubscribe" element={<Suspense fallback={loading}><UnsubscribePage /></Suspense>} />
      </Routes>
      <Footer />
    </>
  )
}
