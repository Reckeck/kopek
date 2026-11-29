import { ref } from 'vue'

/** The kinds a menu or a card may delete, with a question first: the core keeps no undo for them (owner, 27.11). */
const DELETABLE: ReadonlySet<EntityKind> = new Set(['goal', 'reminder', 'alert', 'workflow', 'automation'])

export const isEntityDeletable = (kind: EntityKind): boolean => DELETABLE.has(kind)

export interface EntityDeleteRequest {
  target: EntityRef
  /** The name the question quotes. */
  title: string
}

/** The delete the shell should ask about; one at a time (`EntityHost` draws the question). */
export const entityDeleteRequest = ref<EntityDeleteRequest | null>(null)

export function requestEntityDelete(request: EntityDeleteRequest) {
  entityDeleteRequest.value = request
}
