import { useNavigate } from 'react-router-dom'

export default function Article2Welcome() {
  const navigate = useNavigate()

  return (
    <main className="min-h-screen bg-[#07111f] text-white flex flex-col items-center justify-center px-4 py-16">
      <div className="max-w-lg w-full text-center">
        <div className="inline-flex items-center gap-2 bg-teal-500/10 border border-teal-500/30 rounded-full px-4 py-1.5 text-xs font-semibold text-teal-300 uppercase tracking-wider mb-8">
          Leadership Check-In
        </div>

        <h1 className="text-4xl md:text-5xl font-black mb-4 leading-tight tracking-tight">
          Trust-to-Results Check-In
        </h1>

        <p className="text-teal-300 font-semibold text-lg mb-8">
          Psychological Safety Is Only the Beginning
        </p>

        <p className="text-slate-400 mb-12 leading-relaxed text-base max-w-md mx-auto">
          Based on Saby Waraich's article on trust-based leadership.
          This 4-question check-in helps you identify which area of your
          leadership practice needs the most attention right now.
        </p>

        <button
          onClick={() => navigate('/article2/assessment')}
          className="inline-flex items-center gap-2 bg-gradient-to-r from-teal-600 to-teal-500 hover:from-teal-500 hover:to-teal-400 text-white font-bold px-12 py-4 rounded-2xl text-lg transition-all duration-200 shadow-xl shadow-teal-900/40 hover:scale-105 mb-4"
        >
          Start
          <span className="text-teal-200">→</span>
        </button>

        <p className="text-slate-500 text-sm">Takes under 2 minutes</p>
      </div>
    </main>
  )
}
