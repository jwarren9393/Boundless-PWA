import type { ButtonHTMLAttributes, ReactNode } from 'react'

/** Tiny shared building blocks so screens stay readable. */

export function Card({ title, children, className = '' }: { title?: string; children: ReactNode; className?: string }) {
  return (
    <section className={`rounded-xl border border-border bg-surface p-4 ${className}`}>
      {title && <h2 className="mb-3 font-serif text-lg font-semibold">{title}</h2>}
      {children}
    </section>
  )
}

type ButtonProps = ButtonHTMLAttributes<HTMLButtonElement> & { variant?: 'primary' | 'secondary' | 'danger' }

export function Button({ variant = 'secondary', className = '', ...props }: ButtonProps) {
  const styles = {
    primary: 'bg-accent text-accent-contrast hover:opacity-90',
    secondary: 'border border-border bg-panel text-text hover:opacity-80',
    danger: 'bg-danger text-white hover:opacity-90',
  }[variant]
  return (
    <button
      {...props}
      className={`rounded-lg px-4 py-2 text-sm font-medium disabled:opacity-50 ${styles} ${className}`}
    />
  )
}

export function SegmentedControl<T extends string>({
  value,
  options,
  onChange,
  label,
}: {
  value: T
  options: readonly { value: T; label: string }[]
  onChange: (value: T) => void
  label: string
}) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex overflow-hidden rounded-lg border border-border">
      {options.map((opt) => (
        <button
          key={opt.value}
          type="button"
          role="radio"
          aria-checked={opt.value === value}
          onClick={() => onChange(opt.value)}
          className={`px-3 py-1.5 text-sm ${
            opt.value === value ? 'bg-accent font-semibold text-accent-contrast' : 'bg-panel text-text hover:opacity-80'
          }`}
        >
          {opt.label}
        </button>
      ))}
    </div>
  )
}

export function EmptyState({ icon, title, children }: { icon: string; title: string; children?: ReactNode }) {
  return (
    <div className="flex flex-col items-center gap-2 rounded-xl border border-dashed border-border px-6 py-14 text-center">
      <div aria-hidden className="text-4xl">
        {icon}
      </div>
      <h2 className="font-serif text-xl font-semibold">{title}</h2>
      {children && <div className="max-w-md text-sm text-muted">{children}</div>}
    </div>
  )
}

export function Notice({ tone, children }: { tone: 'info' | 'success' | 'error'; children: ReactNode }) {
  const styles = {
    info: 'border-border bg-panel text-text',
    success: 'border-accent bg-panel text-text',
    error: 'border-danger bg-panel text-danger',
  }[tone]
  return (
    <div role={tone === 'error' ? 'alert' : 'status'} className={`rounded-lg border px-3 py-2 text-sm ${styles}`}>
      {children}
    </div>
  )
}
