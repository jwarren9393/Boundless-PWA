import { useEffect } from 'react'
import type { ReaderFont } from '@/models/settings'
import { preloadAllFonts } from './fonts'
import { FONT_CHOICES, FONT_GROUP_LABELS, fontChoice, type FontGroup } from './typography'

const GROUP_ORDER: readonly FontGroup[] = ['serif', 'sans', 'mono', 'easy']

/**
 * Pick a reading font. Every name is drawn in its own font, grouped (serif, sans, mono, easy reading).
 * Used by the reader's Appearance sheet and by Settings → Reading defaults.
 */
export default function FontPicker({ value, onChange }: { value: ReaderFont; onChange(font: ReaderFont): void }) {
  // The names are shown in their own fonts, so make sure they are all loaded (they are cached, so this is quick).
  useEffect(() => {
    preloadAllFonts(FONT_CHOICES.map((f) => f.id))
  }, [])

  const note = fontChoice(value).note

  return (
    <div className="space-y-3" role="radiogroup" aria-label="Font">
      {GROUP_ORDER.map((group) => (
        <div key={group}>
          <div className="mb-1 text-xs font-medium uppercase tracking-wide text-muted">{FONT_GROUP_LABELS[group]}</div>
          <div className="grid grid-cols-2 gap-2">
            {FONT_CHOICES.filter((f) => f.group === group).map((f) => (
              <button
                key={f.id}
                type="button"
                role="radio"
                aria-checked={value === f.id}
                onClick={() => onChange(f.id)}
                className={`truncate rounded-lg border px-3 py-2 text-left text-base ${
                  value === f.id ? 'border-accent bg-panel font-semibold text-accent' : 'border-border'
                }`}
                style={{ fontFamily: f.stack }}
              >
                {f.label}
              </button>
            ))}
          </div>
        </div>
      ))}
      {note && <p className="text-xs text-muted">{note}.</p>}
    </div>
  )
}
