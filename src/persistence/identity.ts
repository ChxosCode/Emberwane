// IDs and write tokens must be independent of the simulation seeds and time.
// getRandomValues also works on a development machine served over local HTTP.
export function token() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), (n) =>
    n.toString(16).padStart(2, '0'),
  ).join('')
}
