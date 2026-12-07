import { ReactNode } from "react";
import { PreviewBadge } from "@/components/auth/PreviewBadge";

interface AuthLayoutProps {
  title: string;
  subtitle?: string;
  children: ReactNode;
}

export function AuthLayout({ title, subtitle, children }: AuthLayoutProps) {
  return (
    <div className="min-h-screen bg-[#07111f] text-white flex items-center justify-center px-4 py-16">
      <div className="w-full max-w-md">
        <div className="mb-4 empty:hidden">
          <PreviewBadge />
        </div>
        <p className="text-xs font-semibold text-violet-400 uppercase tracking-wider mb-1">
          CARES Assessment
        </p>
        <h1 className="text-2xl font-black text-white">{title}</h1>
        {subtitle && <p className="text-slate-400 mt-1 text-sm">{subtitle}</p>}
        <div className="mt-8 bg-slate-900/60 border border-slate-800 rounded-2xl p-6">
          {children}
        </div>
      </div>
    </div>
  );
}

export const inputClass =
  "w-full bg-slate-950 border border-slate-700 rounded-xl px-4 py-3 text-white placeholder-slate-500 focus:outline-none focus:ring-2 focus:ring-violet-500 focus:border-transparent";

export const labelClass = "block text-sm font-medium text-slate-300 mb-1.5";

export function FormError({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="alert"
      className="bg-red-950/40 border border-red-800/40 rounded-xl px-4 py-3 text-red-300 text-sm"
    >
      {message}
    </div>
  );
}

export function FormNotice({ message }: { message: string | null }) {
  if (!message) return null;
  return (
    <div
      role="status"
      className="bg-emerald-950/40 border border-emerald-800/40 rounded-xl px-4 py-3 text-emerald-300 text-sm"
    >
      {message}
    </div>
  );
}
