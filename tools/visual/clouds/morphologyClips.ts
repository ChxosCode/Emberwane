// The offline gallery swaps both decoded images at once. A slow browser may
// drop a frame, but cannot compare one instant against a different instant.
export const clipControls = `
<div class="links" style="margin:12px 0">
  <button type="button" id="play">Play</button>
  <button type="button" id="prev" aria-label="Previous frame">−1</button>
  <button type="button" id="next" aria-label="Next frame">+1</button>
  <button type="button" id="key">Key moment</button>
  <input style="flex:1; min-width:112px; max-width:100%;accent-color:currentColor" type="range" id="position" aria-label="Motion frame" min="0" value="0" step="1">
  <output for="position" id="counter" aria-live="off"></output>
</div>`

export const clipPlayer = `
  const play=byId('play'), position=byId('position'), speed=byId('speed')
  let pending=false, request=0, raf=0, start=0
  const current=()=>captures[scene.selectedIndex].clip
  function stop(){
    cancelAnimationFrame(raf)
    raf=0
    play.textContent='Play'
  }
  function startClip(clip){
    stop()
    position.max=clip.frames.length-1
    position.value=clip.key
  }
  async function drawClip(index){
    const id=++request, shot=captures[scene.selectedIndex], {frames,fps}=shot.clip
    pending=true
    const n=(index+frames.length)%frames.length, frame=frames[n]
    position.value=n
    position.setAttribute('aria-valuetext','Frame '+(n+1)+' of '+frames.length)
    const pair=sides.map(select=>{
      const image=new Image()
      image.src=frame.files[select.selectedIndex]
      image.alt=shot.name+' · '+select.value+' · '+(n+1)
      return image
    })
    try {
      await Promise.all(pair.map(i=>i.decode()))
      if(id!==request)return
      pair.forEach((image,i)=>{
        image.id=i?'b':'a'
        byId(image.id).replaceWith(image)
        const link=byId(i?'openB':'openA')
        link.href=image.src
        link.textContent=(i?'Right':'Left')+(frame.files[i].endsWith('.png')?' PNG ↗':' JPEG ↗')
      })
      byId('counter').textContent=(n+1)+' / '+frames.length
      if(frame.status)byId('history').replaceChildren(...sides.map((select,i)=>{
        const entry=document.createElement('span'), k=select.selectedIndex
        entry.textContent=(i?'Right':'Left')+' · '+(frame.used[k]?'Eligible · ':'')+frame.status[k]
        return entry
      }))
      const ticks = Math.round(frame.utcMs*100)
      const precise = frame.files[0].endsWith('.png')
      const fraction = precise ? String(ticks%100).padStart(2,'0') : ''
      byId('time').textContent='Seed '+shot.seed+' · '+new Date(precise?Math.floor(ticks/100):frame.utcMs).toISOString().replace('T',' ').replace('Z',fraction+' UTC')
      const angles=frame.altitude===undefined?'':'Alt '+frame.altitude.toFixed(2)+'° · FOV '+frame.fov.toFixed(2)+'° · '
      byId('diff').textContent='Az '+frame.azimuth.toFixed(frame.altitude===undefined?1:3)+'° · '+angles+fps+' fps'
    } catch {
      if(id===request){stop();byId('counter').textContent='Frame unavailable'}
    } finally { if(id===request)pending=false }
  }
  // Extra peak bookmarks have exact, irregular timestamps. Never lengthen
  // the crossing to give them a whole frame each. Older galleries use fps.
  const rate=()=>speed?Number(speed.value):1
  function align(){
    const {frames,fps}=current(),i=position.valueAsNumber
    start=performance.now()-(frames[i].atMs??i*1000/fps)/rate()
  }
  if(speed)speed.onchange=align
  function tick(now){
    const {frames,fps,durationMs}=current()
    const elapsed=Math.max(0,now-start)*rate()
    let next=Math.floor(elapsed*fps/1000)%frames.length
    if(durationMs){
      const t=elapsed%durationMs
      next=0
      while(next+1<frames.length && frames[next+1].atMs<=t)next++
    }
    if(!pending&&next!==position.valueAsNumber)drawClip(next)
    raf=requestAnimationFrame(tick)
  }
  play.onclick=()=>{
    if(raf)return stop()
    play.textContent='Pause'
    align()
    raf=requestAnimationFrame(tick)
  }
  function seek(n){stop();drawClip(n)}
  position.oninput=()=>seek(position.valueAsNumber)
  byId('key').onclick=()=>seek(current().key)
  byId('prev').onclick=()=>seek(position.valueAsNumber-1)
  byId('next').onclick=()=>seek(position.valueAsNumber+1)
`
