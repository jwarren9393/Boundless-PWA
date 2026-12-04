import { SegmentedControl } from '@/components/ui'
import ThemePicker from '@/components/ThemePicker'
import {
  FONT_SIZE_RANGE,
  LINE_HEIGHT_RANGE,
  READER_THEMES,
  type ReaderDefaults,
  type ReaderMargin,
  type ReaderTheme,
} from '@/models/settings'
import { READER_THEME_INFO } from '@/theme/themes'
import FontPicker from './FontPicker'
import { MARGIN_CHOICES } from './typography'
import Sheet from './Sheet'

const THEME_OPTIONS = READER_THEMES.map((id) => ({ id, label: READER_THEME_INFO[id].label }))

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
          <ThemePicker<ReaderTheme>
            label="Reader theme"
            scope="reader"
            options={THEME_OPTIONS}
            value={reader.theme}
            onChange={(theme) => onChange({ theme })}
            columns="grid-cols-3"
          />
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
              <FontPicker value={reader.fontFamily} onChange={(fontFamily) => onChange({ fontFamily })} />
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
