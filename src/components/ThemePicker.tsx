interface Option<T extends string> {
  id: T
  label: string
}

/**
 * A grid of colour swatches for choosing a theme. Each swatch carries the real theme attribute
 * (`data-theme` for the app, `data-reader-theme` for the reader), so the stylesheet paints it with that
 * theme's actual colours — there is no second copy of the palettes here.
 * The app picker's "system" option is a light/dark split (it follows the device).
 */
export default function ThemePicker<T extends string>({
  label,
  scope,
  options,
  value,
  onChange,
  columns = 'grid-cols-2 sm:grid-cols-3',
}: {
  label: string
  scope: 'app' | 'reader'
  options: readonly Option<T>[]
  value: T
  onChange(id: T): void
  /** Tailwind grid-columns classes. */
  columns?: string
}) {
  const attr = scope === 'app' ? 'data-theme' : 'data-reader-theme'
  return (
    <div role="radiogroup" aria-label={label} className={`grid gap-2 ${columns}`}>
      {options.map((o) => {
        const selected = value === o.id
        const isSystem = scope === 'app' && o.id === 'system'
        const swatch = isSystem ? {} : { [attr]: o.id }
        return (
          <button
            key={o.id}
            type="button"
            role="radio"
            aria-checked={selected}
            aria-label={o.label}
            data-testid={`theme-${scope}-${o.id}`}
            onClick={() => onChange(o.id)}
            {...swatch}
            className={`rounded-lg border-2 bg-bg px-2.5 py-2 text-left text-text ${selected ? 'border-accent' : 'border-border'}`}
          >
            <span className="flex items-center gap-1.5 text-sm font-medium">
              {isSystem ? (
                <span className="flex size-3 overflow-hidden rounded-full border border-border" aria-hidden>
                  <span data-theme="light" className="h-full w-1/2 bg-bg" />
                  <span data-theme="dark" className="h-full w-1/2 bg-bg" />
                </span>
              ) : (
                <span className="size-2.5 rounded-full bg-accent" aria-hidden />
              )}
              <span className="truncate">{o.label}</span>
              {selected && (
                <span className="ml-auto text-accent" aria-hidden>
                  ✓
                </span>
              )}
            </span>
            <span className="mt-1 block text-xs text-muted" aria-hidden>
              {isSystem ? 'Follows your device' : 'Aa Bb Cc'}
            </span>
          </button>
        )
      })}
    </div>
  )
}
