import { inject, reactive, type InjectionKey } from 'vue'
import { benchmarkLabels, profileLabels, type Profile, type ProfileView } from './profiles'
import { spatialDisplay } from './spatial'
import { artStudy, qualificationStudy, type Settings, type Method } from './weather'

export const viewerProfiles = qualificationStudy
  ? {
      balanced: profileLabels.balanced,
      linear: profileLabels.linear,
      detail: profileLabels.detail,
      ...(artStudy && { high: profileLabels.high }),
    }
  : benchmarkLabels

export const profileViews = {
  final: 'Final',
  raw: 'Raw cloud image',
  rendered: 'Rendered transmission',
  transmission: 'Direct transmission',
  samples: 'Sample count',
  sources: 'Direct source coverage',
} satisfies Record<ProfileView, string>

export function profileDisplay(s: Settings, method: Method) {
  spatialDisplay(s, method)
  s.profileView = method === 'A' ? 'transmission' : 'final'
}

export function profileDiagnostic(s: Settings, view: ProfileView) {
  profileDisplay(s, view === 'transmission' ? 'A' : 'B')
  s.profileView = view
}

export const sides = ['profileLeft', 'profileRight'] as const
type Side = (typeof sides)[number]
interface Trial {
  scene: string
  A: Profile
  B: Profile
}
export const votes = {
  A: 'Prefer A',
  B: 'Prefer B',
  tie: 'No preference',
  skip: 'Skipped',
}
type Vote = keyof typeof votes
type Choice = Trial & { vote: Vote }

export function profileTotals(results: readonly Choice[]) {
  const totals = new Map<string, number>()
  for (const result of results) {
    const vote = result.vote
    const key = vote === 'A' || vote === 'B' ? profileLabels[result[vote]] : votes[vote]
    totals.set(key, (totals.get(key) ?? 0) + 1)
  }
  return totals
}

// Trial identities and preferences belong to this viewer instance. Never
// put them into the weather settings or consume a simulation random stream.
export function createProfileReview(s: Settings, random = Math.random) {
  const session = reactive({
    pinned: null as Side | null,
    blind: null as Trial | null,
    results: [] as Choice[],
  })

  function swap() {
    const left = s.profileLeft
    s.profileLeft = s.profileRight
    s.profileRight = left
    if (session.pinned)
      session.pinned = session.pinned === 'profileLeft' ? 'profileRight' : 'profileLeft'
  }
  function pin(side: Side) {
    if (!session.blind) session.pinned = session.pinned === side ? null : side
  }
  function label(side: Side) {
    if (!session.blind) return profileLabels[s[side]]
    return session.blind.A === s[side] ? 'A' : 'B'
  }
  function start(scene: string) {
    if (s.profileLeft === s.profileRight) return
    if (random() < 0.5) swap()
    session.blind = { scene, A: s.profileLeft, B: s.profileRight }
    profileDisplay(s, 'B')
    s.split = true
  }
  function reveal(vote: Vote) {
    if (!session.blind) return
    session.results.push({ ...session.blind, vote })
    session.blind = null
  }
  return { session, pin, swap, label, start, reveal }
}

export const profileReviewKey: InjectionKey<ReturnType<typeof createProfileReview>> =
  Symbol('profileReview')

export function useProfileReview() {
  const review = inject(profileReviewKey)
  if (!review) throw Error('Missing profile comparison')
  return review
}
