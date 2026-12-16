import type { ReactNode } from 'react'
import { usePersistentState } from '../usePersistentState'
import { LINE_COLORS } from '../config'

export function Card({
  title,
  eyebrow,
  right,
  children,
  className = '',
  toggleKey,
}: {
  title: string
  /** Liten etikett over tittelen, f.eks. «Oppsett» */
  eyebrow?: string
  right?: ReactNode
  children: ReactNode
  className?: string
  /** Gir kortet en Vis/Skjul-knapp; valget lagres i nettleseren under denne nøkkelen */
  toggleKey?: string
}) {
  const [open, setOpen] = usePersistentState(`stange-stats:open:${toggleKey ?? 'none'}`, false, (v) => (typeof v === 'boolean' ? v : undefined))
  const shown = !toggleKey || open
  return (
    <section className={`rounded-2xl border border-line bg-surface p-4 sm:p-5 shadow-[0_1px_2px_rgb(0_0_0/0.04),0_4px_16px_-8px_rgb(0_0_0/0.08)] ${className}`}>
      <div className={`${shown ? 'mb-4' : ''} flex flex-wrap items-end justify-between gap-x-4 gap-y-2`}>
        <div>
          {eyebrow && <p className="text-[11px] font-semibold tracking-[0.08em] text-ink-3 uppercase">{eyebrow}</p>}
          <h2 className="text-[17px] font-semibold tracking-tight text-ink">{title}</h2>
        </div>
        {(right || toggleKey) && (
          <div className="flex w-full flex-wrap items-center gap-3 text-xs text-ink-2 sm:w-auto sm:justify-end">
            {shown && right}
            {toggleKey && (
              <button
                onClick={() => setOpen(!open)}
                className={`rounded-lg px-3 py-1.5 text-xs font-medium ${open ? 'border border-line-strong bg-surface text-ink hover:bg-canvas' : 'bg-ink text-canvas hover:bg-ink/85'}`}
              >
                {open ? 'Skjul' : 'Vis'}
              </button>
            )}
          </div>
        )}
      </div>
      {shown && children}
    </section>
  )
}

export function LineDot({ id, className = 'size-2.5' }: { id: number; className?: string }) {
  return <span className={`inline-block shrink-0 rounded-full ${className}`} style={{ background: LINE_COLORS[id] }} aria-hidden />
}

export function Segmented<T extends string>({ value, options, onChange }: { value: T; options: { value: T; label: string; title?: string }[]; onChange: (v: T) => void }) {
  return (
    <div className="inline-flex flex-wrap rounded-lg border border-line bg-surface p-0.5">
      {options.map((o) => (
        <button
          key={o.value}
          title={o.title}
          onClick={() => onChange(o.value)}
          className={`rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap ${value === o.value ? 'bg-ink text-canvas' : 'text-ink-2 hover:text-ink'}`}
        >
          {o.label}
        </button>
      ))}
    </div>
  )
}

export function rankOf(values: number[], v: number) {
  return values.filter((o) => o > v + 1e-9).length + 1
}

/** Plass-skala grønn (best) → rød (dårligst). */
export const PLACE_SCALE = ['#15803d', '#65a30d', '#ca8a04', '#ea580c', '#dc2626']
/** Farge for trinn i av n forskjellige verdier (0 = best). Bare én verdi gir grått. */
export const placeColor = (i: number, n: number) => (n < 2 ? '#a1a1aa' : PLACE_SCALE[Math.round((i / (n - 1)) * (PLACE_SCALE.length - 1))])
