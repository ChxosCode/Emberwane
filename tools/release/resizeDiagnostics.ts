export interface ResizeDiagnostic {
  message: string
  route: string
  elapsedMs: number
  viewport: [number, number]
  workspace: string | null
  editor: string | null
  focus: string | null
  status: string | null
  deckHeight: number | null
  editorHeight: number | null
}

// Playwright serializes this function and runs it before the app in every
// document. Keep it self-contained and leave native error delivery untouched.
export function listenForResizeErrors() {
  const host = window as typeof window & { reportResizeError(issue: ResizeDiagnostic): void }
  window.addEventListener(
    'error',
    (event) => {
      if (
        !/^ResizeObserver loop (completed with undelivered notifications|limit exceeded)\.?$/.test(
          event.message,
        )
      )
        return
      const panel = document.querySelector<HTMLElement>(
        '.workspace .ui-drawer, .ui-study .ui-drawer',
      )
      const status =
        document.querySelector('.calculation-panel, .recovery-update, .sky-status') ??
        panel?.querySelector('.experiment-status')
      const focus = document.activeElement
      host.reportResizeError({
        message: event.message,
        route: location.pathname + location.search,
        elapsedMs: Math.round(performance.now()),
        viewport: [innerWidth, innerHeight],
        workspace: document.querySelector('.hud > header')?.getAttribute('aria-label') ?? null,
        editor:
          panel?.getAttribute('aria-label') ??
          panel?.querySelector('#flight-drawer-title')?.textContent ??
          null,
        focus: focus?.getAttribute('aria-label') ?? focus?.tagName ?? null,
        status: status?.textContent?.trim().slice(0, 160) ?? null,
        deckHeight: document.querySelector<HTMLElement>('.ui-deck')?.offsetHeight ?? null,
        editorHeight: panel?.offsetHeight ?? null,
      })
    },
    true,
  )
}
