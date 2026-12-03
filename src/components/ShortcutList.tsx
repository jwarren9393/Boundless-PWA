import type { ShortcutGroup } from '@/shortcuts'

/** A readable table of keyboard shortcuts (used in Settings and in the reader's shortcuts sheet). */
export default function ShortcutList({ groups }: { groups: ShortcutGroup[] }) {
  return (
    <div className="space-y-4">
      {groups.map((group) => (
        <section key={group.title} aria-label={group.title}>
          <h3 className="mb-1.5 text-sm font-semibold text-muted">{group.title}</h3>
          <dl className="space-y-1.5 text-sm">
            {group.items.map((item) => (
              <div key={item.action} className="flex items-start justify-between gap-3">
                <dt className="flex flex-wrap justify-end gap-1 [order:2] sm:min-w-32">
                  {item.keys.map((k) => (
                    <kbd key={k} className="rounded border border-border bg-panel px-1.5 py-0.5 font-sans text-xs">
                      {k}
                    </kbd>
                  ))}
                </dt>
                <dd className="min-w-0 flex-1 [order:1]">{item.action}</dd>
              </div>
            ))}
          </dl>
        </section>
      ))}
    </div>
  )
}
