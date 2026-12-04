import { CarFront } from 'lucide-react'

export default function AuthLayout({ children }: { children: React.ReactNode }) {
  return (
    <div className="relative grid min-h-dvh lg:grid-cols-[1.1fr_1fr]">
      <aside className="relative hidden overflow-hidden bg-[oklch(0.19_0.012_260)] text-white lg:flex lg:flex-col lg:justify-between lg:p-12">
        <div
          aria-hidden
          className="pointer-events-none absolute inset-0 opacity-60"
          style={{
            background:
              'radial-gradient(60% 50% at 80% 10%, oklch(0.72 0.165 58 / 0.25), transparent 70%), radial-gradient(50% 40% at 10% 90%, oklch(0.55 0.16 265 / 0.25), transparent 70%)',
          }}
        />
        <div className="relative flex items-center gap-2.5 text-sm font-medium">
          <span className="grid size-9 place-items-center rounded-lg bg-white/10 ring-1 ring-white/15">
            <CarFront className="size-5 text-[oklch(0.77_0.155_62)]" />
          </span>
          Auto Business Dashboard
        </div>
        <div className="relative max-w-md space-y-4">
          <h2 className="text-3xl font-semibold tracking-tight text-balance">
            Every vehicle, every yen and every shilling — in one place.
          </h2>
          <p className="text-sm leading-relaxed text-white/65">
            Track containers, landed cost, investment and currency exchange, sales, payments and profit — with the
            same rules as your workbook, without the spreadsheet.
          </p>
        </div>
        <p className="relative text-xs text-white/40">Private workspace · Owner access only</p>
      </aside>
      <main className="flex items-center justify-center p-6 sm:p-10">
        <div className="page-in w-full max-w-sm">
          <div className="mb-8 flex items-center gap-2.5 text-sm font-medium lg:hidden">
            <span className="grid size-9 place-items-center rounded-lg bg-primary text-primary-foreground shadow-sm dark:bg-brand dark:text-brand-foreground">
              <CarFront className="size-5" />
            </span>
            Auto Business Dashboard
          </div>
          {children}
        </div>
      </main>
    </div>
  )
}
