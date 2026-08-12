import { useState } from 'react'
import { useNavigate } from 'react-router-dom'

export const ARTICLE2_ANSWERS_KEY = 'article2_answers'

type Answers = {
  trust_score: number
  accountability_style: string
  innovation_score: number
  culture_state: string
}

function SliderQuestion({
  question,
  value,
  onChange,
  onNext,
  leftLabel,
  midLabel,
  rightLabel,
}: {
  question: string
  value: number
  onChange: (v: number) => void
  onNext: () => void
  leftLabel: string
  midLabel: string
  rightLabel: string
}) {
  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-8">
      <p className="text-white text-xl font-semibold mb-10 leading-relaxed">{question}</p>

      <div className="mb-8">
        <div className="flex justify-between mb-3">
          <span className="text-4xl font-black text-teal-400">{value}</span>
          <span className="text-slate-400 text-sm self-end">out of 5</span>
        </div>

        <input
          type="range"
          min={1}
          max={5}
          step={1}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
          className="w-full h-2 bg-slate-700 rounded-full appearance-none cursor-pointer accent-teal-500"
        />

        <div className="flex justify-between mt-3 text-xs text-slate-500">
          <span>1 — {leftLabel}</span>
          <span>3 — {midLabel}</span>
          <span>5 — {rightLabel}</span>
        </div>
      </div>

      <button
        onClick={onNext}
        className="w-full bg-gradient-to-r from-teal-600 to-teal-500 hover:from-teal-500 hover:to-teal-400 text-white font-bold py-3.5 rounded-xl text-base transition-all duration-200 hover:scale-[1.02]"
      >
        Continue →
      </button>
    </div>
  )
}

function CardQuestion({
  question,
  options,
  onSelect,
}: {
  question: string
  options: { value: string; label: string }[]
  onSelect: (v: string) => void
}) {
  const [selected, setSelected] = useState('')

  function handleSelect(v: string) {
    setSelected(v)
    setTimeout(() => onSelect(v), 200)
  }

  return (
    <div className="bg-slate-900/60 border border-slate-800 rounded-2xl p-8">
      <p className="text-white text-xl font-semibold mb-8 leading-relaxed">{question}</p>

      <div className="flex flex-col gap-3">
        {options.map((opt) => (
          <button
            key={opt.value}
            onClick={() => handleSelect(opt.value)}
            className={`text-left px-5 py-4 rounded-xl border transition-all duration-150 ${
              selected === opt.value
                ? 'border-teal-500 bg-teal-500/10 text-white'
                : 'border-slate-700 bg-slate-800/60 text-slate-300 hover:border-teal-600/50 hover:bg-slate-800'
            }`}
          >
            <span className="font-semibold text-teal-400 mr-2">{opt.value}.</span>
            {opt.label}
          </button>
        ))}
      </div>
    </div>
  )
}

export default function Article2Assessment() {
  const navigate = useNavigate()
  const [step, setStep] = useState(0)
  const [answers, setAnswers] = useState<Partial<Answers>>({
    trust_score: 3,
    innovation_score: 3,
  })

  function advance(update: Partial<Answers>) {
    const updated = { ...answers, ...update }
    setAnswers(updated)
    if (step === 3) {
      sessionStorage.setItem(ARTICLE2_ANSWERS_KEY, JSON.stringify(updated))
      navigate('/article2/email')
    } else {
      setStep(step + 1)
      window.scrollTo({ top: 0, behavior: 'smooth' })
    }
  }

  return (
    <main className="min-h-screen bg-[#07111f] text-white">
      <div className="max-w-xl mx-auto px-4 py-12">

        {/* Progress bar */}
        <div className="flex items-center gap-4 mb-10">
          <div className="flex gap-2 flex-1">
            {[0, 1, 2, 3].map((i) => (
              <div
                key={i}
                className={`h-1.5 rounded-full flex-1 transition-all duration-300 ${
                  i <= step ? 'bg-teal-400' : 'bg-slate-700'
                }`}
              />
            ))}
          </div>
          <span className="text-slate-500 text-sm whitespace-nowrap">
            {step + 1} of 4
          </span>
        </div>

        {step === 0 && (
          <SliderQuestion
            question="On a scale of 1–5, how consistently do you follow through on commitments to your team?"
            value={answers.trust_score ?? 3}
            onChange={(v) => setAnswers({ ...answers, trust_score: v })}
            onNext={() => advance({ trust_score: answers.trust_score ?? 3 })}
            leftLabel="Rarely"
            midLabel="Sometimes"
            rightLabel="Always"
          />
        )}

        {step === 1 && (
          <CardQuestion
            question="When something goes wrong on your team, what is your first response?"
            options={[
              { value: 'A', label: 'Identify who is responsible' },
              { value: 'B', label: 'Understand what happened and why' },
              { value: 'C', label: 'Focus on how to fix it and move forward' },
            ]}
            onSelect={(v) => advance({ accountability_style: v })}
          />
        )}

        {step === 2 && (
          <SliderQuestion
            question="How often do team members proactively bring you new ideas?"
            value={answers.innovation_score ?? 3}
            onChange={(v) => setAnswers({ ...answers, innovation_score: v })}
            onNext={() => advance({ innovation_score: answers.innovation_score ?? 3 })}
            leftLabel="Almost never"
            midLabel="Occasionally"
            rightLabel="Regularly"
          />
        )}

        {step === 3 && (
          <CardQuestion
            question="Which statement best describes your team right now?"
            options={[
              { value: 'A', label: 'We collaborate well and decisions are made clearly' },
              { value: 'B', label: 'We work well but communication could be stronger' },
              { value: 'C', label: 'We struggle with clarity and alignment' },
            ]}
            onSelect={(v) => advance({ culture_state: v })}
          />
        )}

        {step > 0 && (
          <button
            onClick={() => { setStep(step - 1); window.scrollTo({ top: 0 }) }}
            className="mt-6 text-slate-500 hover:text-slate-300 text-sm transition-colors"
          >
            ← Back
          </button>
        )}
      </div>
    </main>
  )
}
