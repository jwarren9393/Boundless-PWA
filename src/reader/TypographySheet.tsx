import { SegmentedControl } from '@/components/ui'
import {
  FONT_SIZE_RANGE,
  LINE_HEIGHT_RANGE,
  type ReaderDefaults,
  type ReaderFont,
  type ReaderMargin,
  type ReaderTheme,
} from '@/models/settings'
import { FONT_CHOICES, MARGIN_CHOICES } from './typography'
import Sheet from './Sheet'

const THEMES: { id: ReaderTheme; label: string; swatch: string; ink: string }[] = [
  { id: 'light', label: 'Light', swatch: '#ffffff', ink: '#1d1c1a' },
  { id: 'sepia', label: 'Sepia', swatch: '#f4ecd8', ink: '#3b2f1e' },
  { id: 'dark', label: 'Dark', swatch: '#121110', ink: '#d9d4c7' },
]

interface Props {
  reader: ReaderDefaults
  /** PDFs have fixed pages, so only the theme applies. */
  themeOnly?: boolean
  onChange(patch: Partial<ReaderDefaults>): void
  onClose(): void
}

export default function TypographySheet({ reader, themeOnly = false, onChange, onClose }: Props) {
  const stepFont = (delta: number) =>
    onChange({ fontSize: Math.min(FONT_SIZE_RANGE.max, Math.max(FONT_SIZE_RANGE.min, reader.fontSize + delta)) })

  return (
    <Sheet title="Appearance" onClose={onClose}>
      <div className="space-y-5 p-4">
        <div>
          <div className="mb-2 text-sm font-medium">Theme</div>
          <div className="grid grid-cols-3 gap-2" role="radiogroup" aria-label="Reader theme">
            {THEMES.map((t) => (
              <button
                key={t.id}
                type="button"
                role="radio"
                aria-checked={reader.theme === t.id}
                onClick={() => onChange({ theme: t.id })}
                className={`rounded-lg border-2 px-3 py-2.5 text-sm font-medium ${
                  reader.theme === t.id ? 'border-accent' : 'border-border'
                }`}
                style={{ background: t.swatch, color: t.ink }}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>

        {!themeOnly && (
          <>
            <div>
              <div className="mb-1 flex items-center justify-between text-sm font-medium">
                <span>Text size</span>
                <span className="text-muted">{reader.fontSize}px</span>
              </div>
              <div className="flex items-center gap-3">
                <button
                  type="button"
                  aria-label="Smaller text"
                  onClick={() => stepFont(-1)}
                  disabled={reader.fontSize <= FONT_SIZE_RANGE.min}
                  className="rounded-lg border border-border bg-panel px-3 py-1 text-sm disabled:opacity-40"
                >
                  A−
                </button>
                <input
                  type="range"
                  aria-label="Text size"
                  className="flex-1 accent-accent"
                  min={FONT_SIZE_RANGE.min}
                  max={FONT_SIZE_RANGE.max}
                  step={FONT_SIZE_RANGE.step}
                  value={reader.fontSize}
                  onChange={(e) => onChange({ fontSize: Number(e.target.value) })}
                />
                <button
                  type="button"
                  aria-label="Larger text"
                  onClick={() => stepFont(1)}
                  disabled={reader.fontSize >= FONT_SIZE_RANGE.max}
                  className="rounded-lg border border-border bg-panel px-3 py-1 text-lg disabled:opacity-40"
                >
                  A+
                </button>
              </div>
            </div>

            <div>
              <div className="mb-1 flex items-center justify-between text-sm font-medium">
                <span>Line spacing</span>
                <span className="text-muted">{reader.lineHeight.toFixed(1)}</span>
              </div>
              <input
                type="range"
                aria-label="Line spacing"
                className="w-full accent-accent"
                min={LINE_HEIGHT_RANGE.min}
                max={LINE_HEIGHT_RANGE.max}
                step={LINE_HEIGHT_RANGE.step}
                value={reader.lineHeight}
                onChange={(e) => onChange({ lineHeight: Math.round(Number(e.target.value) * 10) / 10 })}
              />
            </div>

            <div>
              <div className="mb-2 text-sm font-medium">Font</div>
              <div className="grid grid-cols-2 gap-2" role="radiogroup" aria-label="Font">
                {FONT_CHOICES.map((f) => (
                  <button
                    key={f.id}
                    type="button"
                    role="radio"
                    aria-checked={reader.fontFamily === f.id}
                    onClick={() => onChange({ fontFamily: f.id as ReaderFont })}
                    className={`rounded-lg border px-3 py-2 text-base ${
                      reader.fontFamily === f.id ? 'border-accent bg-panel font-semibold text-accent' : 'border-border'
                    }`}
                    style={{ fontFamily: f.stack }}
                  >
                    {f.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex items-center justify-between gap-3">
              <span className="text-sm font-medium">Margins</span>
              <SegmentedControl<ReaderMargin>
                label="Margins"
                value={reader.margin}
                options={MARGIN_CHOICES.map((m) => ({ value: m.id, label: m.label }))}
                onChange={(margin) => onChange({ margin })}
              />
            </div>
          </>
        )}
      </div>
    </Sheet>
  )
}
