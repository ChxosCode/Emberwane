import {
  development,
  formatTrial,
  sensitivityCases,
  summarizeTrials,
  thermalTrial,
} from './sensitivity'

console.log(
  'Thermal sensitivity · 22c13 development only · medians over',
  development.length,
  'events',
)
console.log('Model minus observed, FWHM model/observed, emitted energy and frame coverage')
const rows = sensitivityCases().map((trial) => {
  const events = development.map((event) => thermalTrial(event, trial))
  return { scenario: trial.name, ...formatTrial(summarizeTrials(events)) }
})
console.table(rows)
