import { ContactStatus } from "@/types/dashboard";

const STYLES: Record<ContactStatus, { label: string; className: string; title: string }> = {
  follow_up_ok: {
    label: "Follow-ups OK",
    className: "bg-green-900/40 text-green-300 border-green-800/50",
    title: "Agreed to follow-up emails on the email step",
  },
  report_only: {
    label: "Report only",
    className: "bg-slate-800 text-slate-400 border-slate-700",
    title: "Asked for the report only (signed up before the follow-up wording)",
  },
  unsubscribed: {
    label: "Unsubscribed",
    className: "bg-red-900/40 text-red-300 border-red-800/50",
    title: "Unsubscribed: do not contact",
  },
};

export function ContactStatusBadge({ status }: { status?: ContactStatus }) {
  if (!status) return <span className="text-slate-600">—</span>;
  const s = STYLES[status];
  return (
    <span title={s.title} className={`inline-flex whitespace-nowrap text-xs font-semibold px-2 py-0.5 rounded-full border ${s.className}`}>
      {s.label}
    </span>
  );
}
