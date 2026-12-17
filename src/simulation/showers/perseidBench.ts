// Same geometry and UTC origins for the flight and visibility benchmarks.
const chicago = { latitudeDeg: 41.8781, longitudeDeg: -87.6298, elevationM: 180 }
const morning = Date.UTC(2026, 7, 13, 8)
export const perseidMorning = { label: 'Chicago 08', site: chicago, start: morning }
export const perseidWindows = [
  { label: 'Chicago 02', site: chicago, start: Date.UTC(2026, 7, 13, 2) },
  perseidMorning,
  {
    label: 'Equator 08',
    site: { latitudeDeg: 0, longitudeDeg: -123, elevationM: 0 },
    start: morning,
  },
  {
    label: '40° S 08',
    site: { latitudeDeg: -40, longitudeDeg: -87.6298, elevationM: 0 },
    start: morning,
  },
]
