import { useState, useEffect } from 'react'
import { useNavigate } from 'react-router-dom'
import { ARTICLE2_ANSWERS_KEY } from './Assessment'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string

type Answers = {
  trust_score: number
  accountability_style: string
  innovation_score: number
  culture_state: string
}

function calculatePrimaryGap(answers: Answers): string {
  if (answers.trust_score <= 3) return 'Trust'
  if (answers.accountability_style === 'A') return 'Accountability'
  if (answers.innovation_score <= 3) return 'Innovation'
  if (answers.culture_state === 'C') return 'Culture'
  return 'Trust'
}

export default function Article2EmailGate() {
  const navigate = useNavigate()
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [emailError, setEmailError] = useState('')
  const [isSubmitting, setIsSubmitting] = useState(false)
  const [answers, setAnswers] = useState<Answers | null>(null)

  useEffect(() => {
    const raw = sessionStorage.getItem(ARTICLE2_ANSWERS_KEY)
    if (!raw) {
      navigate('/article2/assessment')
      return
    }
    try {
      setAnswers(JSON.parse(raw))
    } catch {
      navigate('/article2/assessment')
    }
  }, [navigate])

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault()
    if (isSubmitting) return

    if (!email || !email.includes('@')) {
      setEmailError('Please enter a valid email address.')
      return
    }
    setEmailError('')

    if (!answers) return
    setIsSubmitting(true)

    const primary_gap = calculatePrimaryGap(answers)

    try {
      const res = await fetch(`${SUPABASE_URL}/functions/v1/generate-trust-insight`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
          'Apikey': SUPABASE_ANON_KEY,
        },
        body: JSON.stringify({
          name: name.trim() || null,
          email: email.trim(),
          trust_score: answers.trust_score,
          accountability_style: answers.accountability_style,
          innovation_score: answers.innovation_score,
          culture_state: answers.culture_state,
          primary_gap,
        }),
      })

      if (!res.ok) {
        throw new Error('Submission failed')
      }

      const data = await res.json()
      const assessment_id = data.assessment_id

      sessionStorage.setItem(`article2_result_${assessment_id}`, JSON.stringify({
        primary_gap,
        name: name.trim() || null,
        email: email.trim(),
        trust_score: answers.trust_score,
        accountability_style: answers.accountability_style,
        innovation_score: answers.innovation_score,
        culture_state: answers.culture_state,
        id: assessment_id,
      }))

      sessionStorage.removeItem(ARTICLE2_ANSWERS_KEY)
      navigate(`/article2/results?id=${assessment_id}`)
    } catch (err) {
      console.error('Submit error:', err)
      setIsSubmitting(false)
      setEmailError('Something went wrong. Please try again.')
    }
  }

  return (
    <main className="min-h-screen bg-[#07111f] text-white flex flex-col items-center justify-center px-4 py-16">
      <div className="max-w-md w-full">
        <div className="text-center mb-8">
          <p className="text-xs font-semibold text-teal-400 uppercase tracking-wider mb-2">
            Almost there
          </p>
          <h2 className="text-2xl font-bold text-white mb-2">
            Where should we send your leadership insight?
          </h2>
        </div>

        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-8">
          <form onSubmit={handleSubmit} className="flex flex-col gap-4">
            <div>
              <input
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Your name (optional)"
                className="w-full bg-slate-800 border border-slate-600 text-white placeholder-slate-500 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                autoComplete="given-name"
                disabled={isSubmitting}
              />
            </div>

            <div>
              <input
                type="email"
                value={email}
                onChange={(e) => { setEmail(e.target.value); setEmailError('') }}
                placeholder="your@email.com"
                className="w-full bg-slate-800 border border-slate-600 text-white placeholder-slate-500 rounded-xl px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-teal-500 focus:border-teal-500"
                autoComplete="email"
                required
                disabled={isSubmitting}
              />
              {emailError && (
                <p className="text-red-400 text-xs mt-1.5">{emailError}</p>
              )}
            </div>

            <button
              type="submit"
              disabled={isSubmitting}
              className="bg-gradient-to-r from-teal-600 to-teal-500 hover:from-teal-500 hover:to-teal-400 disabled:opacity-60 disabled:cursor-not-allowed text-white font-bold py-3.5 rounded-xl text-base transition-all duration-200 hover:scale-[1.02] disabled:hover:scale-100"
            >
              {isSubmitting ? 'Sending your insight...' : 'Send My Insight →'}
            </button>
          </form>

          <p className="text-slate-600 text-xs mt-4 text-center leading-relaxed">
            Your email is used only to send your insight.
            You won't be subscribed to any mailing list.
          </p>
        </div>
      </div>
    </main>
  )
}
