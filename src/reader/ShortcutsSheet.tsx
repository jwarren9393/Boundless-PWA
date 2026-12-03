import ShortcutList from '@/components/ShortcutList'
import { READER_SHORTCUTS } from '@/shortcuts'
import Sheet from './Sheet'

export default function ShortcutsSheet({ onClose }: { onClose(): void }) {
  return (
    <Sheet title="Keyboard shortcuts" onClose={onClose}>
      <div className="space-y-3 p-4">
        <ShortcutList groups={READER_SHORTCUTS} />
        <p className="text-xs text-muted">On a touch screen: tap the right or left side to turn the page, the middle to show the menus, or swipe.</p>
      </div>
    </Sheet>
  )
}
