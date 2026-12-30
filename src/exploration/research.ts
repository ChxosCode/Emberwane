// The original instruments remain available to local investigators. Public
// entry points use Guided, even if a visitor adds a query string to a link.
export const research =
  import.meta.env.DEV &&
  typeof window !== 'undefined' &&
  new URLSearchParams(window.location.search).has('research')
