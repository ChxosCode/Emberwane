const observers = new Set<(time: number) => void>()
export function onTime(update: (utcMs: number) => void) {
  observers.add(update)
  return () => observers.delete(update)
}
export function presented(utcMs: number) {
  for (const update of observers) update(utcMs)
}
