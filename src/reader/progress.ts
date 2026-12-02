import { clampProgress } from '@/models/book'

/**
 * Overall book progress (0..1) from a chapter + character position.
 *
 * `lengths[i]` is the text length of chapter `i`, or `undefined` if that chapter
 * has not been looked at yet; unknown chapters are estimated with the average of
 * the known ones. As the background indexer fills in real lengths the numbers
 * settle — positions themselves (chapter + offset) never change.
 */
export function computeProgress(
  lengths: readonly (number | undefined)[],
  chapterIndex: number,
  charOffset: number,
): number {
  const n = lengths.length
  if (n === 0) return 0
  const weights = estimateWeights(lengths)
  const total = weights.reduce((a, b) => a + b, 0)
  if (total <= 0) return clampProgress(chapterIndex / n)
  const ci = Math.min(Math.max(chapterIndex, 0), n - 1)
  let before = 0
  for (let i = 0; i < ci; i++) before += weights[i]
  const known = lengths[ci]
  const within = known ? Math.min(Math.max(charOffset, 0), known) : 0
  return clampProgress((before + within) / total)
}

/** Inverse of `computeProgress`: the chapter + offset at overall progress `p`. */
export function positionForProgress(
  lengths: readonly (number | undefined)[],
  p: number,
): { chapterIndex: number; charOffset: number } {
  const n = lengths.length
  if (n === 0) return { chapterIndex: 0, charOffset: 0 }
  const weights = estimateWeights(lengths)
  const total = weights.reduce((a, b) => a + b, 0)
  let target = clampProgress(p) * total
  for (let i = 0; i < n; i++) {
    if (target <= weights[i] || i === n - 1) {
      const known = lengths[i] ?? 0
      return { chapterIndex: i, charOffset: known > 0 ? Math.floor(Math.min(target, known)) : 0 }
    }
    target -= weights[i]
  }
  return { chapterIndex: n - 1, charOffset: 0 }
}

function estimateWeights(lengths: readonly (number | undefined)[]): number[] {
  const known = lengths.filter((l): l is number => typeof l === 'number')
  const average = known.length > 0 ? known.reduce((a, b) => a + b, 0) / known.length : 1
  return lengths.map((l) => (typeof l === 'number' ? Math.max(l, 1) : Math.max(average, 1)))
}
