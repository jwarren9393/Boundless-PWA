/**
 * Helpers for component tests (run under happy-dom, which has no layout engine).
 * Real pagination is verified in a real browser; these tests cover wiring and logic.
 */

/** Makes every element report a fixed size, and provides a ResizeObserver that never fires. */
export function stubLayout(width = 600, height = 800): () => void {
  const proto = HTMLElement.prototype
  const originalW = Object.getOwnPropertyDescriptor(proto, 'clientWidth')
  const originalH = Object.getOwnPropertyDescriptor(proto, 'clientHeight')
  Object.defineProperty(proto, 'clientWidth', { configurable: true, get: () => width })
  Object.defineProperty(proto, 'clientHeight', { configurable: true, get: () => height })
  const originalRO = globalThis.ResizeObserver
  globalThis.ResizeObserver = class {
    observe() {}
    unobserve() {}
    disconnect() {}
  } as unknown as typeof ResizeObserver
  return () => {
    if (originalW) Object.defineProperty(proto, 'clientWidth', originalW)
    if (originalH) Object.defineProperty(proto, 'clientHeight', originalH)
    globalThis.ResizeObserver = originalRO
  }
}
