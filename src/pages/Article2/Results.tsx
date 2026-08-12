import { useEffect, useState } from 'react'
import { useSearchParams, Link } from 'react-router-dom'

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL as string
const SUPABASE_ANON_KEY = import.meta.env.VITE_SUPABASE_ANON_KEY as string

const CARES_URL = 'https://cares-assessment-framework.vercel.app'

type TrustResult = {
  id: string
  name: string | null
  email: string
  primary_gap: string
  trust_score: number
  accountability_style: string
  innovation_score: number
  culture_state: string
  cares_cta_clicked: boolean
}

const GAP_CONTENT: Record<string, { heading: string; insight: string }> = {
  Trust: {
    heading: 'Your Foundation: Trust-Building',
    insight:
      'Your team may be holding back. Trust is built through consistency — small, repeated actions over time that show people you mean what you say. When follow-through is inconsistent, even small gaps create hesitation. In the CARES framework, this connects to Communicate and Relationships.',
  },
  Accountability: {
    heading: 'Your Focus: Accountability Without Fear',
    insight:
      'High-performing teams focus on learning, not blame. When the first response to a problem is identifying who is responsible, people begin to protect themselves rather than contribute. Accountability works best when it feels like support, not judgment. In CARES, this connects to Adapt and Empower.',
  },
  Innovation: {
    heading: 'Your Focus: Creating Space for Ideas',
    insight:
      'When ideas stop flowing, it is usually a safety issue, not an idea issue. People are watching what happens when someone speaks up. If the environment does not consistently signal that voices matter, contributions slow down. In CARES, this connects to Communicate and Empower.',
  },
  Culture: {
    heading: 'Your Focus: Building a High-Performing Culture',
    insight:
      'Clarity and alignment are leadership responsibilities. When teams struggle with both, it is usually a signal that communication structures and decision-making need attention. Culture is built through daily leadership behaviors, not one-time initiatives. In CARES, this connects to Relationships and Stay Calm.',
  },
}

async function fetchTrustResult(id: string): Promise<TrustResult | null> {
  try {
    const res = await fetch(`${SUPABASE_URL}/functions/v1/generate-trust-insight`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        'Apikey': SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ action: 'fetch', id }),
    })
    if (!res.ok) return null
    return await res.json()
  } catch {
    return null
  }
}

async function trackCaresClick(id: string): Promise<void> {
  try {
    await fetch(`${SUPABASE_URL}/functions/v1/generate-trust-insight`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${SUPABASE_ANON_KEY}`,
        'Apikey': SUPABASE_ANON_KEY,
      },
      body: JSON.stringify({ action: 'track_cares_cta', id }),
    })
  } catch {
    // non-critical
  }
}

export default function Article2Results() {
  const [searchParams] = useSearchParams()
  const [result, setResult] = useState<TrustResult | null>(null)
  const [loading, setLoading] = useState(true)
  const [ctaClicked, setCtaClicked] = useState(false)

  const id = searchParams.get('id')

  useEffect(() => {
    if (!id) {
      setLoading(false)
      return
    }

    const cached = sessionStorage.getItem(`article2_result_${id}`)
    if (cached) {
      try {
        setResult(JSON.parse(cached))
        setLoading(false)
        return
      } catch {
        // fall through to fetch
      }
    }

    fetchTrustResult(id).then((data) => {
      setResult(data)
      setLoading(false)
    })
  }, [id])

  async function handleCaresClick() {
    setCtaClicked(true)
    if (id) {
      await trackCaresClick(id)
    }
    window.open(CARES_URL, '_blank', 'noopener')
  }

  if (loading) {
    return (
      <div className="min-h-screen bg-[#07111f] flex items-center justify-center">
        <div className="text-slate-400 text-lg">Loading your insight...</div>
      </div>
    )
  }

  if (!result) {
    return (
      <div className="min-h-screen bg-[#07111f] flex flex-col items-center justify-center px-4 text-center">
        <p className="text-slate-400 mb-4">This link is invalid or has expired.</p>
        <Link to="/article2" className="text-teal-400 hover:text-teal-300 text-sm">
          ← Start the check-in
        </Link>
      </div>
    )
  }

  const gap = result.primary_gap
  const content = GAP_CONTENT[gap] ?? GAP_CONTENT['Trust']

  return (
    <main className="min-h-screen bg-[#07111f] text-white">
      <div className="max-w-2xl mx-auto px-4 py-16">

        {/* Header */}
        <div className="text-center mb-10">
          <p className="text-xs font-semibold text-teal-400 uppercase tracking-wider mb-3">
            Your Primary Leadership Focus
          </p>
          <div className="inline-flex items-center gap-2 bg-teal-500/10 border border-teal-500/30 rounded-full px-5 py-2 text-teal-300 font-bold text-lg mb-6">
            {gap}
          </div>
          <h1 className="text-3xl md:text-4xl font-black leading-tight">
            {content.heading}
          </h1>
        </div>

        {/* Insight */}
        <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-8 mb-10">
          <p className="text-slate-300 text-base leading-relaxed">
            {content.insight}
          </p>
        </div>

        {/* Divider */}
        <div className="border-t border-slate-800 mb-10" />

        {/* CARES Bridge CTA */}
        <div className="bg-gradient-to-br from-slate-900/80 to-teal-950/40 border border-teal-800/40 rounded-2xl p-8 text-center">
          <h2 className="text-xl font-bold text-white mb-3">
            Want your complete leadership profile?
          </h2>
          <p className="text-slate-400 text-sm leading-relaxed mb-6 max-w-sm mx-auto">
            This check-in surfaces one area of your leadership practice.
            The CARES Leadership Diagnostic gives you a full picture across
            all five dimensions — with a personalized report.
          </p>
          <button
            onClick={handleCaresClick}
            className={`inline-flex items-center gap-2 font-bold px-8 py-3.5 rounded-xl text-base transition-all duration-200 hover:scale-105 ${
              ctaClicked
                ? 'bg-teal-700 text-teal-200'
                : 'bg-gradient-to-r from-teal-600 to-teal-500 hover:from-teal-500 hover:to-teal-400 text-white'
            }`}
          >
            Take the CARES Diagnostic →
          </button>
        </div>

        {/* Back link */}
        <div className="text-center mt-10">
          <Link
            to="/article2"
            className="text-slate-600 hover:text-slate-400 text-sm transition-colors"
          >
            ← Start a new check-in
          </Link>
        </div>
      </div>
    </main>
  )
}
