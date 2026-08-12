import { Routes, Route } from 'react-router-dom'
import LandingPage from '@/pages/LandingPage'
import AssessmentPage from '@/pages/AssessmentPage'
import ResultsPage from '@/pages/ResultsPage'
import DashboardPage from '@/pages/DashboardPage'
import { Footer } from '@/components/shared/Footer'
import Article2Welcome from '@/pages/Article2/index'
import Article2Assessment from '@/pages/Article2/Assessment'
import Article2EmailGate from '@/pages/Article2/EmailGate'
import Article2Results from '@/pages/Article2/Results'

export default function App() {
  return (
    <>
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route path="/assessment" element={<AssessmentPage />} />
        <Route path="/results" element={<ResultsPage />} />
        <Route path="/dashboard" element={<DashboardPage />} />
        <Route path="/article2" element={<Article2Welcome />} />
        <Route path="/article2/assessment" element={<Article2Assessment />} />
        <Route path="/article2/email" element={<Article2EmailGate />} />
        <Route path="/article2/results" element={<Article2Results />} />
      </Routes>
      <Footer />
    </>
  )
}
