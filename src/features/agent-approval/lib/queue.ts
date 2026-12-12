/** A waiting request as the dialog holds it: the backend's request and when this window learnt of it. */
export interface QueuedApproval {
  request: AgentApprovalRequest
  /** `Date.now()` when it arrived: the countdown runs from here with the backend's seconds. */
  receivedAt: number
}

/** Add requests not yet queued, oldest first (one dialog at a time, the rest wait their turn). */
export function enqueue(
  queue: readonly QueuedApproval[],
  requests: readonly AgentApprovalRequest[],
  now: number,
): QueuedApproval[] {
  const known = new Set(queue.map((item) => item.request.id))
  const fresh = requests.filter((request) => !known.has(request.id)).map((request) => ({ request, receivedAt: now }))
  return fresh.length === 0 ? [...queue] : [...queue, ...fresh]
}

export function dequeue(queue: readonly QueuedApproval[], id: string): QueuedApproval[] {
  return queue.filter((item) => item.request.id !== id)
}

/** Seconds left to answer, never below zero. */
export function secondsLeft(item: QueuedApproval, now: number): number {
  const elapsed = Math.max(0, now - item.receivedAt) / 1000
  return Math.max(0, Math.ceil(item.request.expires_in_secs - elapsed))
}

/** The outcomes the owner did not cause from the dialog: a toast says why it closed. */
export const NOTICED_OUTCOMES: ReadonlySet<AgentApprovalOutcome> = new Set<AgentApprovalOutcome>([
  'timeout',
  'disconnected',
  'changed_since',
  'failed',
])

/**
 * After the dialog shows a request (the next one takes the place of the one just answered), input is ignored this
 * long: a double click or a held Enter meant for the previous request never answers this one.
 */
export const ANSWER_GUARD_MS = 500

/** Whether an answer given at `now` counts for the request shown at `shownAt`. */
export function acceptsAnswer(shownAt: number, now: number): boolean {
  return now - shownAt >= ANSWER_GUARD_MS
}
