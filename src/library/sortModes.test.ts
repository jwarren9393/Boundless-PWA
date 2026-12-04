import { describe, expect, it } from 'vitest'
import { LIBRARY_SORT_MODES } from '@/models/settings'
import { SORT_GROUPS, SORT_LABELS } from './sortModes'

describe('sort menu', () => {
  it('names every sort mode, with a distinct label', () => {
    expect(Object.keys(SORT_LABELS).sort()).toEqual([...LIBRARY_SORT_MODES].sort())
    const labels = Object.values(SORT_LABELS)
    expect(new Set(labels).size).toBe(labels.length)
  })

  it('shows every sort mode in exactly one section', () => {
    const listed = SORT_GROUPS.flatMap((g) => g.modes)
    expect([...listed].sort()).toEqual([...LIBRARY_SORT_MODES].sort())
  })
})
