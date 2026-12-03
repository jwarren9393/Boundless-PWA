// @vitest-environment happy-dom
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import ShortcutList from '@/components/ShortcutList'
import Sheet from '@/reader/Sheet'
import ShortcutsSheet from '@/reader/ShortcutsSheet'
import { ALL_SHORTCUTS, LIBRARY_SHORTCUTS, READER_SHORTCUTS } from './shortcuts'

afterEach(cleanup)

describe('shortcut list data', () => {
  it('every entry has keys and a description, and no key is listed twice in the reader', () => {
    for (const group of ALL_SHORTCUTS) {
      expect(group.title).toBeTruthy()
      expect(group.items.length).toBeGreaterThan(0)
      for (const item of group.items) {
        expect(item.keys.length).toBeGreaterThan(0)
        expect(item.action.length).toBeGreaterThan(3)
      }
    }
    const readerKeys = READER_SHORTCUTS.flatMap((g) => g.items.flatMap((i) => i.keys))
    expect(new Set(readerKeys).size).toBe(readerKeys.length)
  })

  it('documents the keys the reader and library actually handle', () => {
    const readerKeys = READER_SHORTCUTS.flatMap((g) => g.items.flatMap((i) => i.keys))
    for (const key of ['→', '←', ']', '[', 'M', 'T', 'B', 'D', 'F', '?', 'Esc']) expect(readerKeys).toContain(key)
    expect(LIBRARY_SHORTCUTS.flatMap((g) => g.items.flatMap((i) => i.keys))).toContain('/')
  })
})

describe('ShortcutList', () => {
  it('renders each group with a heading and each key as <kbd>', () => {
    render(<ShortcutList groups={ALL_SHORTCUTS} />)
    for (const group of ALL_SHORTCUTS) expect(screen.getByRole('heading', { name: group.title })).toBeTruthy()
    expect(document.querySelectorAll('kbd').length).toBeGreaterThan(10)
    expect(screen.getByText('Next page')).toBeTruthy()
  })
})

describe('ShortcutsSheet', () => {
  it('is a labelled dialog that closes with Esc, and takes the keyboard focus', () => {
    const onClose = vi.fn()
    render(<ShortcutsSheet onClose={onClose} />)
    const dialog = screen.getByRole('dialog', { name: 'Keyboard shortcuts' })
    expect(dialog.contains(document.activeElement)).toBe(true)
    fireEvent.keyDown(window, { key: 'Escape' })
    expect(onClose).toHaveBeenCalled()
  })
})

describe('Sheet focus', () => {
  it('moves focus into the sheet, but leaves it alone when a field inside already has it', () => {
    const { unmount } = render(
      <Sheet title="Plain" onClose={() => undefined}>
        <p>hello</p>
      </Sheet>,
    )
    expect(screen.getByRole('dialog', { name: 'Plain' }).contains(document.activeElement)).toBe(true)
    unmount()

    render(
      <Sheet title="With field" onClose={() => undefined}>
        {/* eslint-disable-next-line jsx-a11y/no-autofocus */}
        <input aria-label="word" autoFocus />
      </Sheet>,
    )
    expect(document.activeElement).toBe(screen.getByLabelText('word'))
  })
})
