type Hold =
  | 'travel'
  | 'scenario'
  | 'composition'
  | 'authoring'
  | 'graphics'
  | 'hidden'
  | 'numerical'
  | 'confirmation'
  | 'workspace'
  | 'landscape'
  | 'explore'
  | 'library'
  | 'settings'
  | 'camera'
  | 'placement'
  | 'graphZoom'
  | 'horizon'
  | 'recovery'
// Anchor only when the transport changes. A frame is a read, never a time step.
export class Playback {
  private epochMs: number
  private offset = 0
  private rate = 1
  private playing = true
  private readonly holds = new Set<Hold>()
  private presented = 0

  constructor(nowMs: number) {
    this.epochMs = nowMs
  }

  get running() {
    return this.playing && !this.holds.size
  }

  // Navigation bookmarks follow what the user saw, or an explicit seek that
  // is still waiting on coverage. Don't extrapolate another accelerated frame.
  get presentedSeconds() {
    return this.presented
  }

  seconds(nowMs: number) {
    return this.offset + (this.running ? ((nowMs - this.epochMs) * this.rate) / 1000 : 0)
  }

  seek(seconds: number, nowMs: number) {
    this.offset = Math.max(0, seconds)
    this.epochMs = nowMs
    this.presented = this.offset
  }

  // Hiding a tab or losing the GPU must not skip an unobserved frame.
  // Explicit navigation and numerical coverage waits keep their requested UTC.
  present(seconds: number) {
    this.presented = seconds
  }

  hold(reason: Hold, nowMs: number) {
    if (!this.holds.size) {
      // Only numerical coverage and workspace loading can be waiting for
      // the next requested frame. Interactive controls hold the visible one.
      const freeze = this.playing && reason !== 'numerical' && reason !== 'workspace'
      this.seek(freeze ? this.presented : this.seconds(nowMs), nowMs)
    }
    this.holds.add(reason)
  }

  release(reason: Hold, nowMs: number) {
    if (this.holds.delete(reason) && !this.holds.size) this.epochMs = nowMs
  }

  setTransport(playing: boolean, rate: number, nowMs: number) {
    this.offset = this.seconds(nowMs)
    this.epochMs = nowMs
    this.playing = playing
    this.rate = rate
  }
}

export function elapsedTime(seconds: number) {
  const pad = (value: number) => String(Math.floor(value)).padStart(2, '0')
  return [pad(seconds / 3600), pad((seconds / 60) % 60), pad(seconds % 60)].join(':')
}
