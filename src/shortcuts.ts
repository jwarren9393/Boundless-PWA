/** Every keyboard shortcut, in one list — shown in Settings and in the reader's "Keyboard shortcuts" sheet. */
export interface ShortcutGroup {
  title: string
  items: { keys: string[]; action: string }[]
}

export const READER_SHORTCUTS: ShortcutGroup[] = [
  {
    title: 'Turning pages',
    items: [
      { keys: ['→', 'Page Down', 'Space'], action: 'Next page' },
      { keys: ['←', 'Page Up', 'Shift+Space'], action: 'Previous page' },
      { keys: [']'], action: 'Next chapter' },
      { keys: ['['], action: 'Previous chapter (or start of this one)' },
      { keys: ['Home'], action: 'Start of the book' },
    ],
  },
  {
    title: 'Menus and tools',
    items: [
      { keys: ['M'], action: 'Show / hide the menu bars' },
      { keys: ['Esc'], action: 'Hide the menu bars (or close an open panel)' },
      { keys: ['T'], action: 'Contents and bookmarks' },
      { keys: ['B'], action: 'Bookmark this page (again to remove)' },
      { keys: ['/', 'Ctrl+F'], action: 'Search in the book' },
      { keys: ['D'], action: 'Look up the selected word (or open the dictionary)' },
    ],
  },
  {
    title: 'Appearance',
    items: [
      { keys: ['+', '='], action: 'Bigger text' },
      { keys: ['-'], action: 'Smaller text' },
      { keys: ['F'], action: 'Full screen on / off' },
      { keys: ['?'], action: 'Show this list' },
    ],
  },
]

export const LIBRARY_SHORTCUTS: ShortcutGroup[] = [
  {
    title: 'Library',
    items: [
      { keys: ['/'], action: 'Jump to the search box' },
      { keys: ['Esc'], action: 'Clear the search (while typing in it)' },
    ],
  },
]

export const ALL_SHORTCUTS: ShortcutGroup[] = [...LIBRARY_SHORTCUTS, ...READER_SHORTCUTS]
