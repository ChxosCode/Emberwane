/** Wall-clock review footage. No readback, virtual frame stepping or audio.
 * Timing and compression make these clips unsuitable for pixel comparisons. */
export async function recordClip(
  canvas: HTMLCanvasElement,
  durationMs: number,
  play: () => void,
  check: () => void,
) {
  const stream = canvas.captureStream(60)
  try {
    const recorder = new MediaRecorder(stream, {
      mimeType: 'video/webm;codecs=vp9',
      videoBitsPerSecond: 16_000_000,
    })
    const data: Blob[] = []
    recorder.ondataavailable = (event) => data.push(event.data)
    const finished = new Promise<void>((resolve, reject) => {
      recorder.onstop = () => resolve()
      recorder.onerror = () => reject(Error('Video encoder failed'))
    })
    recorder.start()
    const start = performance.now()
    play()
    while (performance.now() - start < durationMs) {
      await new Promise(requestAnimationFrame)
      check()
    }
    const elapsedMs = performance.now() - start
    recorder.stop()
    await finished
    const blob = new Blob(data, { type: 'video/webm' })
    // A stopped clock can still produce a nonempty WebM header. Require
    // actual decodable frames spanning the requested playback interval.
    const video = document.createElement('video')
    video.muted = true
    const url = URL.createObjectURL(blob)
    let decodedFrames = 0
    try {
      video.src = url
      video.playbackRate = 2
      await new Promise<void>((resolve, reject) => {
        const timer = setTimeout(() => reject(Error('Movie decode timed out')), durationMs + 5000)
        video.onended = () => {
          clearTimeout(timer)
          resolve()
        }
        video.onerror = () => {
          clearTimeout(timer)
          reject(Error('Undecodable recording'))
        }
        void video.play().catch(reject)
      })
      decodedFrames = video.getVideoPlaybackQuality().totalVideoFrames
      if (
        video.videoWidth !== canvas.width ||
        video.videoHeight !== canvas.height ||
        decodedFrames < 2 ||
        video.currentTime * 1000 < durationMs - 250
      )
        throw Error(
          'Incomplete movie: ' + decodedFrames + ' frames over ' + video.currentTime + ' s',
        )
    } finally {
      URL.revokeObjectURL(url)
    }
    const file = new FileReader()
    const base64 = await new Promise<string>((resolve, reject) => {
      file.onload = () => resolve(String(file.result).split(',')[1]!)
      file.onerror = () => reject(file.error)
      file.readAsDataURL(blob)
    })
    return { elapsedMs, decodedFrames, mimeType: recorder.mimeType, base64 }
  } finally {
    for (const track of stream.getTracks()) track.stop()
  }
}
