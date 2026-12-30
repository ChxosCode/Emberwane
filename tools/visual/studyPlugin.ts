// Limit study hooks to the separate review build. Refuse an ambiguous match
// when the observer changes rather than quietly measuring a different frame.
export function inject(code: string, match: string, next: string) {
  if (!code.includes(match) || code.indexOf(match) !== code.lastIndexOf(match))
    throw Error('Unexpected study integration point: ' + match)
  return code.replace(match, () => next)
}

export function observeStudy(source: string) {
  const draw = 'let time = clock.seconds(now)'
  const sample = '      renderer.setSceneTime('
  let code = inject(
    source,
    'const clock = new Playback(performance.now())',
    `const clock = new Playback(performance.now())
        let studyStop: number | null = null`,
  )
  code = inject(
    code,
    draw,
    draw +
      `
        if (studyStop !== null && skyTime && skyTime.utc(time) >= studyStop) {
          time = skyTime.seek(studyStop, now)
          // The stopped clock can otherwise reuse a slightly earlier frame.
          dirty = true
          studyStop = null
          clock.setTransport(false, rate.value, now)
          playing.value = false
        }`,
  )
  code = inject(code, sample, '      presented(skyTime.utc(time))\n' + sample)
  code = inject(
    code,
    'return {\n    travel,',
    `return {
        invalidateStudy: invalidateView,
        holdStudyAt(utcMs:number|null){ studyStop = utcMs },
        travel,`,
  )
  return `import {presented} from '../../tools/visual/studyTime'\n` + code
}
