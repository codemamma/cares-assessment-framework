import { DashboardData } from "@/types/dashboard";
import { formatDate } from "@/lib/dashboard";
import { ContactStatusBadge } from "./ContactStatusBadge";

interface Props {
  reminders: NonNullable<DashboardData["followUpReminders"]>;
  contact: DashboardData["contact"];
}

// Readers who showed interest (clicked Book Free Session, saved a
// commitment, asked about a team assessment) for Saby to follow up on
// personally. Unsubscribed readers never appear. Whether a session was
// actually booked is visible in Calendly, not here.
export function FollowUpReminders({ reminders, contact }: Props) {
  return (
    <div className="bg-slate-900 border border-slate-700 rounded-2xl p-6">
      <div className="flex flex-wrap items-start justify-between gap-4 mb-4">
        <div>
          <p className="text-xs font-semibold text-violet-400 uppercase tracking-wider mb-1">Follow-ups</p>
          <h2 className="text-lg font-bold text-white">Follow-up reminders</h2>
          <p className="text-slate-500 text-xs mt-1 max-w-xl">
            Readers who showed interest, newest first. Email only those marked Follow-ups OK; check Calendly for
            sessions already booked.
          </p>
        </div>
        {contact && (
          <div className="flex gap-2 text-xs">
            <span className="bg-green-900/30 border border-green-800/40 text-green-300 rounded-lg px-3 py-1.5">
              <span className="font-bold tabular-nums">{contact.followUpOk}</span> follow-ups OK
            </span>
            <span className="bg-slate-800 border border-slate-700 text-slate-400 rounded-lg px-3 py-1.5">
              <span className="font-bold tabular-nums">{contact.reportOnly}</span> report only
            </span>
            <span className="bg-red-900/30 border border-red-800/40 text-red-300 rounded-lg px-3 py-1.5">
              <span className="font-bold tabular-nums">{contact.unsubscribed}</span> unsubscribed
            </span>
          </div>
        )}
      </div>

      {reminders.length === 0 ? (
        <p className="text-slate-500 text-sm">No readers to follow up with yet.</p>
      ) : (
        <div className="flex flex-col gap-2">
          {reminders.map((r) => (
            <div key={r.id} className="flex flex-wrap items-center justify-between gap-3 bg-slate-800/50 rounded-xl px-4 py-3">
              <div className="min-w-0">
                <p className="text-sm text-slate-200 font-medium truncate max-w-[320px]">
                  {r.name ? <>{r.name} <span className="text-slate-500 font-normal">({r.email})</span></> : r.email}
                </p>
                <p className="text-xs text-slate-400 mt-0.5">
                  {r.reasons.join(" · ")} <span className="text-slate-600">· {formatDate(r.last_signal_at)}</span>
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <span className="text-xs text-slate-500 tabular-nums">Score {r.overall_score}</span>
                <ContactStatusBadge status={r.contact_status} />
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
