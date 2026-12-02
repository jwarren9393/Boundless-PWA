import { useEffect, useRef, useState } from 'react'
import { dragHasFiles, entriesFromDataTransfer, candidatesFromEntries, candidatesFromFiles, type CollectedFiles } from './folderImport'

/**
 * Drag-and-drop of files and folders onto the page. Returns `dragging` (true while files are held
 * over the window, to show a drop zone). Also stops the browser from navigating to a file you miss.
 */
export function useFileDrop(onFiles: (collected: CollectedFiles) => void, enabled = true): boolean {
  const [dragging, setDragging] = useState(false)
  const handler = useRef(onFiles)
  useEffect(() => {
    handler.current = onFiles
  })

  useEffect(() => {
    if (!enabled) return
    let depth = 0
    const onEnter = (e: DragEvent) => {
      if (!dragHasFiles(e.dataTransfer)) return
      e.preventDefault()
      depth++
      setDragging(true)
    }
    const onOver = (e: DragEvent) => {
      if (!dragHasFiles(e.dataTransfer)) return
      e.preventDefault()
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy'
    }
    const onLeave = (e: DragEvent) => {
      if (!dragHasFiles(e.dataTransfer)) return
      depth = Math.max(0, depth - 1)
      if (depth === 0) setDragging(false)
    }
    const onDrop = (e: DragEvent) => {
      if (!dragHasFiles(e.dataTransfer)) return
      e.preventDefault()
      depth = 0
      setDragging(false)
      const dt = e.dataTransfer
      if (!dt) return
      // The browser empties the DataTransfer when this handler returns, so grab entries NOW.
      const { entries, fallbackFiles } = entriesFromDataTransfer(dt)
      void (entries.length > 0 ? candidatesFromEntries(entries) : Promise.resolve(candidatesFromFiles(fallbackFiles))).then((c) =>
        handler.current(c),
      )
    }
    window.addEventListener('dragenter', onEnter)
    window.addEventListener('dragover', onOver)
    window.addEventListener('dragleave', onLeave)
    window.addEventListener('drop', onDrop)
    return () => {
      window.removeEventListener('dragenter', onEnter)
      window.removeEventListener('dragover', onOver)
      window.removeEventListener('dragleave', onLeave)
      window.removeEventListener('drop', onDrop)
      setDragging(false)
    }
  }, [enabled])

  return dragging
}
