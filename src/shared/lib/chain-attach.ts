import { ref } from 'vue'

/**
 * What the shell's chain pickers (Q79) are asked for. `chain`: put these operations into an existing chain (or a new one
 * with operations picked next); `ops`: pick operations from the journal to put into `flow`, or, without one, into a new
 * chain together with `base` («Новая цепочка с …»). `done` runs after a
 * successful change (the bulk bar drops its pick); `reveal` opens the chain card afterwards.
 */
export type ChainAttachRequest =
  | { mode: 'chain'; txs: Transaction[]; reveal?: boolean; done?: () => void }
  | { mode: 'ops'; flow: FlowSummary | null; base: Transaction[]; reveal?: boolean; done?: () => void }

export const chainAttachRequest = ref<ChainAttachRequest | null>(null)

/** «Добавить в цепочку…» / «Перенести в другую цепочку…» of one or several operations. */
export function openChainPick(txs: Transaction[], options: { reveal?: boolean; done?: () => void } = {}) {
  chainAttachRequest.value = { mode: 'chain', txs, ...options }
}

/** «+ Добавить операцию» of a chain card. */
export function openChainAdd(flow: FlowSummary, options: { reveal?: boolean } = {}) {
  chainAttachRequest.value = { mode: 'ops', flow, base: [], ...options }
}
