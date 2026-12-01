import Link from "next/link";
import type { ReactNode } from "react";
import { Logo } from "./logo";

export function AuthCard({ title, subtitle, children, dark = false, wide = false }: { title: string; subtitle?: ReactNode; children: ReactNode; dark?: boolean; wide?: boolean }) {
  return (
    <div className={`flex min-h-screen items-center justify-center px-4 py-10 ${dark ? "bg-navy-950" : "bg-slate-50"}`}>
      <div className={`w-full ${wide ? "max-w-3xl" : "max-w-md"}`}>
        <div className="mb-6 flex justify-center">
          <Link href="/"><Logo dark={dark} size="lg" /></Link>
        </div>
        <div className="card p-6 shadow-sm sm:p-8">
          <h1 className="text-xl font-bold">{title}</h1>
          {subtitle && <p className="mt-1 text-sm text-slate-500">{subtitle}</p>}
          <div className="mt-6">{children}</div>
        </div>
      </div>
    </div>
  );
}
