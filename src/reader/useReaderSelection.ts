import { useEffect, useState } from 'react'

const MAX_SELECTION_CHARS = 80

/**
 * The text currently selected **inside `root`** (the reading area), trimmed — or `''`.
 * Selections elsewhere (menus, sheets) and very long selections don't count.
 * `root` must be a stable function (declare it at module level).
 */
export function useReaderSelection(root: () => Element | null): string {
  const [text, setText] = useState('')
  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined
    const read = () => {
      const sel = window.getSelection()
      const container = root()
      if (!sel || sel.isCollapsed || !container || !sel.anchorNode || !container.contains(sel.anchorNode)) return setText('')
      const value = sel.toString().replace(/\s+/g, ' ').trim()
      setText(value && value.length <= MAX_SELECTION_CHARS ? value : '')
    }
    // Selection handles are dragged continuously on phones; wait for the selection to settle.
    const onChange = () => {
      clearTimeout(timer)
      timer = setTimeout(read, 150)
    }
    document.addEventListener('selectionchange', onChange)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('selectionchange', onChange)
    }
  }, [root])
  return text
}
