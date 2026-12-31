import {
  resolveScenario,
  scenarioFormatVersion,
  authoredScenarioVersion,
  auroraScenarioVersion,
  atmosphereScenarioVersion,
  cloudScenarioVersion,
  explorationScenarioVersion,
  meteorScenarioVersion,
  eclipseScenarioVersion,
  type Scenario,
  type ScenarioIssue,
} from './index'

const fileType = 'emberwane-scenario'
const plainLimit = 64 * 1024
const fileLimit = 128 * 1024
export const maxTitleLength = 120

export interface ScenarioFile {
  readonly type: typeof fileType
  readonly fileVersion: Scenario['formatVersion']
  readonly title: string
  readonly scenario: Scenario
}

type Failure = { ok: false; message: string }
type Review = { ok: true; value: ScenarioFile } | Failure
type Download = { ok: true; filename: string; blob: Blob } | Failure

const failure = (message: string): Failure => ({ ok: false, message })
const tooLarge = 'Scenario files must be 128 KiB or smaller. Version 1 files are limited to 64 KiB.'
const unexpected = 'This file contains unexpected fields outside the scenario format.'
const unsupported = 'Unsupported scenario format. Try a compatible version of Emberwane.'
const unsafe = /[\p{Cc}\p{Cs}\p{Zl}\p{Zp}\p{Bidi_Control}\uFEFF]/gu

export function scenarioTitleError(title: string): string {
  if (typeof title !== 'string' || !/[^\s\p{Default_Ignorable_Code_Point}]/u.test(title))
    return 'Enter a scenario title.'
  if (title.length > maxTitleLength)
    return 'Use a title of ' + maxTitleLength + ' characters or fewer.'
  if (title.search(unsafe) !== -1) return 'Use a single-line title without control characters.'
  return ''
}

// Local library names predate the file limits. Only change the initial suggestion
// for review, never silently shorten an edited title or one inside a file.
export function suggestedFileTitle(name: string): string {
  const suggestion = name.trim().slice(0, maxTitleLength).replace(unsafe, ' ').trim()
  return scenarioTitleError(suggestion) ? 'Emberwane sky' : suggestion
}

function filename(title: string): string {
  // Bound by code points so even a four-byte character fits the filename budget.
  const slug = title.normalize('NFKC').replace(/[^\p{L}\p{N}\p{M}]+/gu, '-')
  const stem = Array.from(slug).slice(0, 56).join('').replace(/^-|-$/g, '') || 'Emberwane'
  const reserved = /^(con|prn|aux|nul|com[0-9]|lpt[0-9])$/i.test(stem)
  return (reserved ? 'Emberwane-' : '') + stem + '.emberwane.json'
}

/** Pin the immutable definition returned by the library for the whole review. */
export function reviewSavedSky(name: string, scenario: Scenario): ScenarioFile {
  return Object.freeze({
    type: fileType,
    fileVersion: scenario.formatVersion,
    title: suggestedFileTitle(name),
    scenario,
  })
}

// Neither raw field paths (which can include private keys) nor revision strings
// supplied by a file should reach the dialog.
function explain(issue: ScenarioIssue): string {
  if (issue.path === 'sky.lunarEclipses' && issue.code === 'incompatible-revision')
    return 'This scenario requires a different lunar eclipse model revision.'
  if (issue.path === 'sky.atmosphere' && issue.code === 'incompatible-revision')
    return 'This scenario requires a different atmosphere model revision.'
  if (issue.path === 'clouds.revision' && issue.code === 'incompatible-revision')
    return 'This scenario requires a different cloud model revision.'
  if (issue.path === 'clouds' || issue.path.startsWith('clouds.'))
    return 'The cloud configuration is missing or invalid.'
  if (issue.path === 'aurora.revision' && issue.code === 'incompatible-revision')
    return 'This scenario requires a different aurora model revision.'
  if (issue.path === 'aurora' && issue.code !== 'unexpected')
    return 'The aurora configuration is missing or invalid.'
  const index = /^meteors\[(\d{1,2})\]/.exec(issue.path)
  if (index) {
    const event = 'Meteor ' + (Number(index[1]) + 1)
    if (issue.code === 'incompatible-revision' || issue.code === 'unsupported-format')
      return event + ' requires another version of Emberwane.'
    if (issue.code === 'unknown-resource' || issue.path.endsWith('.source'))
      return event + ' needs an unavailable original crossing or source shower.'
    if (
      issue.message === 'Duplicate authored meteor ID.' ||
      issue.message === 'This generated meteor already has a replacement.'
    )
      return event + ' conflicts with an earlier event identity or replacement.'
    if (issue.code === 'unexpected') return event + ' contains unexpected fields.'
    return event + ' has missing or invalid settings.'
  }
  if (issue.path === 'meteors') return 'An authored scenario requires between 1 and 32 meteors.'
  switch (issue.code) {
    case 'unsupported-format':
      return unsupported
    case 'unknown-resource':
      if (issue.path === 'sky.exploration.zone')
        return 'The saved time zone is unavailable in this browser.'
      return issue.path === 'sky.landscapeId'
        ? 'This landscape is unavailable in this version of Emberwane.'
        : 'This meteor shower is unavailable in this version of Emberwane.'
    case 'unsupported-choice':
      return 'This meteor shower does not support the selected model or settings.'
    case 'incompatible-revision':
      if (issue.path === 'compatibility.generator')
        return 'This scenario requires a different meteor generation revision.'
      if (issue.path === 'compatibility.obstructionRevision')
        return 'This scenario requires a different landscape horizon revision.'
      if (issue.path === 'compatibility.flightModel')
        return 'This scenario requires a different flight model revision.'
      if (issue.path === 'sky.shower.version' || issue.path === 'compatibility.calibrationVersion')
        return 'This scenario requires a different meteor shower revision.'
      return 'This scenario requires a different scientific revision. This version of Emberwane cannot reproduce it.'
    case 'unexpected':
      return unexpected
    case 'missing':
      return 'Required scenario settings are missing.'
    case 'invalid':
      return 'A scenario setting is invalid or outside its permitted range.'
  }
}

// A fresh scenario constructor would substitute current scientific revisions.
// Resolve both directions against the recorded revisions before sharing any data.
function review(title: string, scenario: unknown): Review {
  const message = scenarioTitleError(title)
  if (message) return failure(message)
  const result = resolveScenario(scenario)
  if (!result.ok) return failure(explain(result.issues[0]!))
  return { ok: true, value: reviewSavedSky(title, result.scenario) }
}

export function encodeScenarioFile(title: string, scenario: Scenario): Download {
  const result = review(title, scenario)
  if (!result.ok) return result
  const blob = new Blob([JSON.stringify(result.value, null, 2) + '\n'], {
    type: 'application/json',
  })
  if (blob.size > (result.value.fileVersion === 1 ? plainLimit : fileLimit))
    return failure(tooLarge)
  return { ok: true, filename: filename(result.value.title), blob }
}

// Native JSON parsing keeps only the last occurrence of each key. After syntax
// validation, visit complete string tokens so quotes and braces inside a title
// have no effect. Decode keys before comparing them, including Unicode escapes.
function checkKeys(text: string, maxDepth: number): string {
  const stack: Set<string>[] = []
  for (const [token] of text.matchAll(/"(?:[^"\\]|\\.)*"\s*:?|[{}[\]]/g)) {
    if (token === '{' || token === '[') {
      // Count arrays too. The deepest v2/v3 path ends in composition fractions.
      if (stack.length >= maxDepth) return unexpected
      stack.push(new Set())
    } else if (token === '}' || token === ']') stack.pop()
    else if (token.endsWith(':')) {
      const fields = stack.at(-1)!
      const key: string = JSON.parse(token.slice(0, -1))
      if (fields.has(key)) return 'This file contains duplicate fields.'
      fields.add(key)
    }
  }
  return ''
}

export async function readScenarioFile(file: Blob): Promise<Review> {
  if (file.size > fileLimit) return failure(tooLarge)
  let bytes: ArrayBuffer
  try {
    bytes = await file.arrayBuffer()
  } catch {
    return failure('Could not read this file. Select it again or choose another file.')
  }
  if (bytes.byteLength > fileLimit) return failure(tooLarge)
  let text: string
  try {
    text = new TextDecoder('utf-8', { fatal: true }).decode(bytes)
  } catch {
    return failure('Use a UTF-8 scenario file.')
  }
  let input: unknown
  try {
    input = JSON.parse(text)
  } catch {
    return failure('This file does not contain valid JSON.')
  }
  if (!input || typeof input !== 'object' || !('type' in input) || input.type !== fileType)
    return failure('Choose an Emberwane scenario file.')
  if (
    !('fileVersion' in input) ||
    (input.fileVersion !== scenarioFormatVersion &&
      input.fileVersion !== authoredScenarioVersion &&
      input.fileVersion !== auroraScenarioVersion &&
      input.fileVersion !== atmosphereScenarioVersion &&
      input.fileVersion !== cloudScenarioVersion &&
      input.fileVersion !== explorationScenarioVersion &&
      input.fileVersion !== meteorScenarioVersion &&
      input.fileVersion !== eclipseScenarioVersion)
  )
    return failure('Unsupported file version. Try a compatible version of Emberwane.')
  const plain = input.fileVersion === 1
  if (plain && bytes.byteLength > plainLimit) return failure(tooLarge)
  if (!('title' in input) || typeof input.title !== 'string')
    return failure('Missing or invalid scenario title.')
  if (!('scenario' in input)) return failure('The scenario definition is missing.')
  const fields = ['type', 'fileVersion', 'title', 'scenario']
  if (
    Object.keys(input).length !== fields.length ||
    fields.some((key) => !Object.hasOwn(input, key))
  )
    return failure(unexpected)
  // A newer scenario may have new fields or deeper nesting. Name the actual
  // incompatibility before applying the structural limits for this format.
  const scenario = input.scenario
  if (
    scenario &&
    typeof scenario === 'object' &&
    'formatVersion' in scenario &&
    scenario.formatVersion !== input.fileVersion
  )
    return failure(unsupported)
  const problem = checkKeys(text, plain ? 4 : 7)
  return problem ? failure(problem) : review(input.title, scenario)
}
