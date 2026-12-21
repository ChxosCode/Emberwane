/** Branches and selection use id. Only a resolved authored entry has separate
 * random keys. Generated entries keep their original shape and streams. */
export interface EntryIdentity {
  readonly id: string
  readonly draws?: {
    readonly physical: string
    readonly observer: string
  }
}

export function physicalKey(entry: EntryIdentity) {
  return entry.draws?.physical ?? entry.id
}
