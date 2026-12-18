import type { Page } from '../tools/release/browser'

// Apply all four WCAG 1.4.12 overrides together, as in a user stylesheet.
export async function applyTextSpacing(page: Page) {
  await page.addStyleTag({
    content: `
      * {
        line-height: 1.5 !important;
        letter-spacing: 0.12em !important;
        word-spacing: 0.16em !important;
      }
      p { margin-bottom: 2em !important; }
    `,
  })
}
