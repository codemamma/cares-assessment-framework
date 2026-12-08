import { useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'

// Opened from the Unsubscribe link in report and commitment emails:
// /unsubscribe?id=<assessment id>&t=<signature>. Nothing happens until the
// reader presses the button, so email scanners that open links can't
// unsubscribe anyone.

type State = 'ready' | 'working' | 'done' | 'invalid' | 'error'

const UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i

export default function UnsubscribePage() {
  const [params] = useSearchParams()
  const id = params.get('id') ?? ''
  const token = params.get('t') ?? ''
  const [state, setState] = useState<State>(UUID.test(id) && token ? 'ready' : 'invalid')
  const [message, setMessage] = useState('')

  async function unsubscribe() {
    setState('working')
    try {
      const anonKey = import.meta.env.VITE_SUPABASE_ANON_KEY
      const res = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/unsubscribe`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${anonKey}`, Apikey: anonKey },
        body: JSON.stringify({ assessmentId: id, token }),
      })
      if (res.ok) return setState('done')
      if (res.status === 400) return setState('invalid')
      const body = await res.json().catch(() => null)
      setMessage(body?.error ?? '')
      setState('error')
    } catch {
      setState('error')
    }
  }

  return (
    <main className="min-h-screen bg-[#07111f] flex items-center justify-center px-6 py-16">
      <div className="w-full max-w-md bg-slate-900 border border-slate-700 rounded-2xl p-8 text-center">
        <p className="text-xs font-semibold text-purple-400 uppercase tracking-wider mb-2">CARES Leadership Assessment</p>

        {state === 'done' ? (
          <>
            <h1 className="text-xl font-bold text-white mb-3">You're unsubscribed</h1>
            <p className="text-slate-400 text-sm leading-relaxed">
              You won't receive any follow-up emails from us. Your report and its link still work.
            </p>
          </>
        ) : state === 'invalid' ? (
          <>
            <h1 className="text-xl font-bold text-white mb-3">This link doesn't work</h1>
            <p className="text-slate-400 text-sm leading-relaxed">
              Please use the Unsubscribe link from your most recent CARES email, or reply to that email and we'll take care of it.
            </p>
          </>
        ) : (
          <>
            <h1 className="text-xl font-bold text-white mb-3">Unsubscribe from CARES emails?</h1>
            <p className="text-slate-400 text-sm leading-relaxed mb-6">
              You'll stop receiving follow-up emails about the CARES Leadership Assessment. Your report and its link will keep working.
            </p>
            <button
              onClick={unsubscribe}
              disabled={state === 'working'}
              className="w-full bg-gradient-to-r from-purple-600 to-purple-500 hover:from-purple-500 hover:to-purple-400 text-white font-semibold px-6 py-3 rounded-xl transition-all duration-200 text-sm disabled:opacity-60"
            >
              {state === 'working' ? 'Unsubscribing…' : 'Unsubscribe'}
            </button>
            {state === 'error' && (
              <p className="text-red-400 text-xs mt-3">
                {message || "Something went wrong. Please try again in a few minutes."}
              </p>
            )}
          </>
        )}

        <Link to="/" className="inline-block text-slate-500 hover:text-slate-300 text-xs mt-6">
          Back to the assessment
        </Link>
      </div>
    </main>
  )
}
