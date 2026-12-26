import { clipControls, clipPlayer } from './morphologyClips.ts'

export interface Capture {
  id: string
  name: string
  seed: number
  utcMs: number
  notes: string
  images: { label: string; file: string; difference: number | null; summary?: string }[]
  reference?: { file: string }
  clip?: {
    fps: number
    durationMs?: number
    key: number
    markers?: { label: string; index: number }[]
    frames: {
      atMs?: number
      utcMs: number
      azimuth: number
      files: string[]
      used?: boolean[]
      status?: string[]
    }[]
  }
}

// Keep the comparison usable from a local folder, including when file:// fetches are blocked.
export function gallery(
  cases: Capture[],
  dimensions?: {
    width: number
    height: number
    edition?:
      | 'C.5.3'
      | 'C.5.4.1'
      | 'C.5.4.2'
      | 'C.5.4.3'
      | 'C.5.4.4a'
      | 'C.5.4.4b'
      | 'C.5.4.5'
      | 'C.5.5'
      | 'D.1'
      | 'D.1.5'
      | 'D.2'
      | 'D.2.5'
  },
): string {
  if (!cases.length) throw Error('No cloud captures')
  const motion = !!cases[0]?.clip
  const edition = dimensions?.edition ?? (dimensions ? 'C.5.2' : 'C.5.1')
  const sampling = edition === 'C.5.4.2'
  const spatial = edition === 'C.5.4.4a'
  const temporal = edition === 'C.5.4.4b'
  const direct = edition === 'D.1'
  const interaction = edition === 'D.2' || edition === 'D.2.5'
  const art = edition === 'D.1.5' || interaction
  const qualification = direct || edition === 'C.5.5'
  const integrated = edition === 'C.5.4.5' || qualification
  const optimization = art || integrated || edition === 'C.5.4.3' || spatial || temporal
  const reconstruction = edition === 'C.5.4.1' || sampling || optimization
  const lighting = edition === 'C.5.3' || reconstruction
  const title = motion ? 'Cloud motion' : 'Cloud comparisons'
  const path =
    motion && !reconstruction
      ? /^(?:[\w-]+\/)*[\w.-]+\.jpg$/i
      : /^(?:\.\/)?(?:[\w-]+\/)*[\w.-]+\.png$/i
  const defaultGuidance = direct
    ? 'D.1 traces separate light paths for celestial sources. C.5.5 estimates bright points after drawing. Choose Clear to remove the clouds. Both sides follow the same camera and exact clock.'
    : qualification
      ? 'Normal follows the recorded timeline, including labeled time lapses. Quarter speed slows the recording. Use the peak buttons to inspect instants between regular samples. Both images advance together. Playback here does not measure GPU speed.'
      : integrated
        ? 'Compare the same weather, time and framing. The dense Luminous image uses more frequent lighting and density samples. Motion clips are synchronized for inspection. Use live timings to compare rendering cost.'
        : temporal
          ? 'Each method starts fresh and advances through the same ordered poses. History eligibility is per draw. Individual pixels can still reject it. Looping the recording restarts at the first captured frame. Playback speed does not measure GPU cost.'
          : spatial
            ? motion
              ? 'Each side uses the same camera and UTC. Aligned change measures motion after reprojection across all pixel phases. Look for bands and lost detail as well as noise. Replay speed is independent of GPU cost.'
              : 'Configuration B is the control. All error metrics compare against the dense view in display codes. Row change measures the variation in mean signed error between neighboring rows. Luminous and Radiant change only the control’s solar glow.'
            : reconstruction
              ? motion
                ? 'Both frames use the same UTC. Pan residual measures brightness changes after aligning the sky. Check the matching stills for detail. Playback here does not measure GPU speed.'
                : optimization
                  ? 'Named trials change one setting from Control unless indicated. Candidate combines optimized light, contrast air and source handling. White counts use all three channels at 255 in the top 640 rows. Display values do not predict visibility.'
                  : sampling
                    ? 'Compare samplers with the same lighting and Linear reconstruction. Errors use a common dense reference. Fixed variants isolate sample placement at the same budget. Values are display brightness codes out of 255.'
                    : 'Compare Existing and Linear in the same format. Reference increases sampling. Where available, errors compare each Standard image with its own Reference. Values are display brightness codes out of 255.'
              : ''
  const guidance = interaction
    ? 'Integrated and Direct use the same cloud field. Clear removes weather. All three share the same camera and UTC. Motion playback is independent of live rendering cost.'
    : art
      ? 'Each image is an independent render at the same camera and UTC. Original B uses the native Phase A air and weather, without modern edits. The seed shown above belongs to the modern candidates. Motion playback does not measure live performance.'
      : defaultGuidance
  for (const item of cases) {
    if (item.images.length < 2) throw Error('Missing comparison for ' + item.id)
    for (const image of item.images) {
      if (!path.test(image.file)) throw Error('Expected a local image')
    }
    if (
      (temporal || qualification) &&
      (!motion || !item.reference || !path.test(item.reference.file))
    )
      throw Error(
        qualification ? 'Expected a local Detail reference' : 'Expected a local dense reference',
      )
    if (motion) {
      if (!item.clip?.frames[item.clip.key] || item.clip.fps <= 0)
        throw Error('Missing motion clip')
      for (const marker of item.clip.markers ?? [])
        if (!item.clip.frames[marker.index]) throw Error('Missing motion marker')
      for (const frame of item.clip.frames) {
        if (
          frame.files.length !== item.images.length ||
          (temporal &&
            (frame.used?.length !== item.images.length ||
              frame.status?.length !== item.images.length)) ||
          frame.files.some((file) => !path.test(file))
        )
          throw Error('Incomplete motion clip')
      }
    }
  }
  const data = JSON.stringify(cases).replaceAll('<', '\\u003c')
  return `<!doctype html>
<html lang="en">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${title} · Emberwane ${edition}</title>
<style>
  * {box-sizing:border-box}
  :root {color-scheme:dark; background:#101113; color:#f3f4f5; font:15px/1.45 system-ui,sans-serif}
  body {max-width:1630px; margin:auto; padding:clamp(12px,2vw,30px)}
  header,.controls,.meta,.links {display:flex; align-items:center; justify-content:space-between; flex-wrap:wrap; gap:8px}
  h1,p {margin:0}
  h1 {font-size:clamp(19px,2vw,24px); font-weight:550; letter-spacing:-.025em}
  small,.links,.meta {color:#bfc3ca; font-size:13px; font-variant-numeric:tabular-nums}
  .tag {font:12px ui-monospace,monospace; letter-spacing:.1em}
  main {display:grid; grid-template-columns:minmax(0,1fr) 250px; gap:24px; margin-top:18px}
  button,select {background:#25272b; color:inherit; font:inherit; border:none; border-radius:4px; min-height:40px; padding:6px 12px; cursor:pointer}
  select {max-width:100%; min-width:0; text-overflow:ellipsis}
  button:hover,select:hover {background:#383b40}
  button[aria-pressed=true] {background:#e5e8eb; color:#121315; font-weight:550}
  :focus-visible,.frame:focus-within {outline:2px solid #f8f8f8; outline-offset:3px}
  .controls {display:grid; grid-template-columns:minmax(0,1fr) auto minmax(0,1fr)}
  .modes {display:flex; gap:2px}
  .frame {position:relative; aspect-ratio:8/5; margin:12px 0 8px; background:#08090b; overflow:hidden}
  .frame img,.frame input {position:absolute; inset:0; margin:0; width:100%; height:100%}
  .frame img:nth-child(2) {clip-path:inset(0 calc(100% - var(--cut)) 0 0)}
  .frame i {position:absolute; inset:0 auto 0 var(--cut); width:1px; background:white; box-shadow:0 0 4px black}
  .frame i::after {content:"↔"; position:absolute; top:50%; transform:translate(-50%,-50%); border-radius:50%; background:#151619; padding:4px 8px}
  .frame input {opacity:0; cursor:ew-resize; touch-action:pan-y}
  a {color:#e1e5eb; text-underline-offset:3px}
  .meta {margin:18px 0 6px}
  #notes {margin-bottom:8px; max-width:85ch}
  nav {display:grid; grid-template-columns:repeat(2,minmax(0,1fr)); grid-auto-rows:max-content; gap:8px; align-content:start; max-height:calc(100dvh - 115px); overflow:auto; padding:5px}
  nav button {min-width:0; padding:3px 3px 6px; font-size:12px; line-height:1.3; text-align:left; overflow-wrap:anywhere}
  nav img {display:block; width:100%; aspect-ratio:8/5; margin-bottom:5px}
  nav span {display:block; margin-inline:4px}
  nav [aria-pressed=true] span::before {content:"✓ "}
  @media (max-width:1000px) {
    main {grid-template-columns:minmax(0,1fr)}
    nav {grid-template-columns:repeat(auto-fit,minmax(112px,1fr)); max-height:none}
  }
  @media (max-width:590px) {
    .controls {grid-template-columns:repeat(2,minmax(0,1fr))}
    .modes {grid-area:2/1/3/3}
    .modes button {flex:1}
    #scene {width:100%}
    select,button {min-height:44px; font-size:16px}
  }
</style>
<header>
  <div><small class="tag">EMBERWANE / ${edition}</small><h1>${title}</h1></div>
  <select aria-label="Scene" id="scene"></select>
</header>
<main>
  <section aria-label="Matched frames">
    <div class="controls">
      <select aria-label="Left image" id="left"></select>
      <div class="modes" role="group" aria-label="View">
        <button>Left</button><button>Split</button><button>Right</button>
      </div>
      <select aria-label="Right image" id="right"></select>
    </div>
    <div class="frame" id="frame">
      <img id="b" alt=""><img id="a" alt=""><i></i>
      <input type="range" id="cut" aria-label="Comparison divider" min="0" max="100" value="50">
    </div>
    ${motion ? clipControls : ''}
    ${art && motion ? '<label>Playback <select id="speed"><option value="1">Normal</option><option value=".25">Quarter speed</option></select></label>' : ''}
    ${qualification ? '<div class="links"><label>Playback <select id="speed"><option value="1">Normal</option><option value=".25">Quarter speed</option></select></label><a id="reference" target="_blank" rel="noopener">' + (direct ? 'Clear · Key moment' : 'Detail 512 · Key moment') + ' ↗</a></div>' : ''}
    ${temporal ? '<div class="links" id="history"></div><a id="reference" target="_blank" rel="noopener">Dense key frame ↗</a>' : ''}
    ${motion && lighting ? '<div class="links" id="markers" style="justify-content:start"></div>' : ''}
    <div class="links">
      <a id="openA" target="_blank" rel="noopener"></a>
      <span>${dimensions?.width ?? 1280} × ${dimensions?.height ?? 800}</span>
      <a id="openB" target="_blank" rel="noopener"></a>
    </div>
    <div aria-live="${motion ? 'off' : 'polite'}">
      <div class="meta"><span id="time"></span><span id="diff"></span></div>
      <p id="notes"></p>
      ${spatial ? '<small>Control · Screen 100%, Linear, 512 px. Candidate · Blue noise 75%, Adaptive, Angular, 384 px.</small>' : ''}
      ${reconstruction ? '<div id="metrics" role="status"></div>' : ''}
    </div>
    <small>Drag the divider or focus it and use arrow keys. ${reconstruction ? guidance : motion ? 'Matched JPEG captures replay at a fixed rate. Playback here does not measure GPU speed.' : lighting ? 'Each label names the light and air settings. Match one of them to isolate the other. Both views use the same weather and sampling quality.' : dimensions ? 'Match sampling settings to compare shapes. Reference samples the same field more densely. Transmission shows direct light from black (blocked) to white (clear).' : 'Mean absolute RGB differences compare a fixed crop with Reference. Realism needs a separate visual review.'}</small>
  </section>
  <nav id="strip" aria-label="All scenes"></nav>
</main>
<script>
  const captures = ${data}
  const byId = id => document.getElementById(id)
  const scene = byId('scene'), strip = byId('strip'), cut = byId('cut')
  const sides = [byId('left'), byId('right')]
  const modes = document.querySelectorAll('.modes button')
  function divide() {
    const percent = cut.valueAsNumber
    byId('frame').style.setProperty('--cut', percent + '%')
    byId('frame').querySelector('i').hidden = percent === 0 || percent === 100
    cut.setAttribute('aria-valuetext', percent + '% left, ' + (100 - percent) + '% right')
    const active = percent === 100 ? 0 : percent === 0 ? 2 : 1
    modes.forEach((button,i) => button.setAttribute('aria-pressed', i === active))
  }
  modes.forEach((button,i) => button.onclick = () => {
    cut.value = [100,50,0][i]
    divide()
  })
  cut.oninput = divide
  ${motion ? clipPlayer : ''}
  function compare() {
    const shot = captures[scene.selectedIndex]
    ${
      reconstruction
        ? `byId('metrics').replaceChildren(...sides.flatMap((s, i) => {
      const image = shot.images[s.selectedIndex]
      if (!image.summary) return []
      const line = document.createElement('p')
      line.textContent = (i ? 'Right' : 'Left') + ' · ' + image.summary
      return [line]
    }))`
        : ''
    }
    ${motion ? 'return drawClip(position.valueAsNumber)' : ''}
    const differences = sides.map((select,i) => {
      const image = shot.images[select.selectedIndex]
      const link = byId(i ? 'openB' : 'openA'), photo = byId(i ? 'b' : 'a')
      photo.alt = shot.name + ' · ' + image.label
      link.textContent = (i ? 'Right' : 'Left') + ' PNG ↗'
      link.href = photo.src = image.file
      return image.difference === null ? '—' : image.difference.toFixed(2)
    })
    if (!${!!dimensions}) byId('diff').textContent = 'RGB difference · Left ' + differences[0] + ' / Right ' + differences[1]
  }
  function show() {
    const shot = captures[scene.selectedIndex]
    sides.forEach((select,i) => {
      const previous = select.value
      select.replaceChildren(...shot.images.map(image => new Option(image.label)))
      select.value = shot.images.some(image => image.label === previous)
        ? previous : i ? ${lighting ? 'shot.images[1].label' : dimensions ? "(shot.images.find(img=>img.label==='Specialized')??shot.images[1]).label" : "'Reference'"} : shot.images[0].label
      if (select.selectedIndex < 0) select.selectedIndex = i
      ${spatial ? `if(i && shot.id.startsWith('CL23') && select.value === 'Candidate' && shot.images.some(v=>v.label==='Luminous')) select.value = 'Luminous'` : ''}
    })
    if (sides[0].selectedIndex === sides[1].selectedIndex) sides[0].selectedIndex = sides[1].selectedIndex === 0 ? 1 : 0
    Array.from(strip.children).forEach((button,i) => button.setAttribute('aria-pressed', i === scene.selectedIndex))
    byId('notes').textContent = shot.notes
    byId('time').textContent = 'Seed ' + shot.seed + ' · ' + new Date(shot.utcMs).toISOString().replace('T',' ').replace('Z',' UTC')
    ${motion ? 'startClip(shot.clip)' : ''}
    ${temporal || qualification ? "byId('reference').href = shot.reference.file" : ''}
    ${
      motion && lighting
        ? `byId('markers').replaceChildren(...(shot.clip.markers ?? []).map(marker => {
      const button = document.createElement('button')
      button.textContent = marker.label + ' · ' + (marker.index + 1)
      button.onclick = () => seek(marker.index)
      return button
    }))`
        : ''
    }
    compare()
  }
  captures.forEach((shot,i) => {
    scene.add(new Option(shot.id + ' · ' + shot.name, shot.id))
    const button = document.createElement('button'), image = new Image(), name = document.createElement('span')
    image.alt = ''
    image.src = shot.images[0].file
    name.textContent = shot.name
    button.append(image,name)
    button.onclick = () => {
      scene.selectedIndex = i
      show()
      if (matchMedia('(max-width:1000px)').matches) {
        scene.focus()
        window.scrollTo(0,0)
      }
    }
    strip.append(button)
  })
  scene.onchange = show
  sides.forEach(select => select.onchange = compare)
  ${
    optimization
      ? `// Let the review open directly on a measured passage or pan, offline.
  const startScene = location.hash.slice(1) || '${interaction ? 'CL44' : art ? 'CL02' : direct ? 'CL22' : integrated || spatial || temporal ? 'CL24' : 'CL23'}'
  if (captures.some(c => c.id === startScene)) scene.value = startScene
  window.addEventListener('hashchange', () => {
    const id = location.hash.slice(1)
    if (captures.some(c => c.id === id)) {
      scene.value = id
      show()
    }
  })`
      : ''
  }
  divide()
  show()
</script>
</html>`
}
