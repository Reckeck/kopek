import { type Ref, computed, ref } from 'vue'

import { txId, txMeta } from '@/shared/lib/transactions'

import { incomeParts, incomeRefOf, movedParts } from '../../lib/distribution'

/**
 * Operations nested under another in the list (board 454015, «Linked operations»): a distributed income
 * keeps its transfers under its row instead of as rows of their own, when the list has the income. The
 * marker «разложено на 3» folds and unfolds them; an income starts folded to the marker (spec redesign-b, Linked records). A chain (one `flow_id`, boards
 * 371259, 372261) is one row where its newest operation stands; its steps unfold under it.
 */
export function useLinkedRows(transactions: Ref<Transaction[]>, flows: Ref<FlowSummary[] | null | undefined>) {
  const parts = computed(() => {
    const out = new Map<string, DistributionPart[]>()
    for (const tx of transactions.value) {
      const list = incomeParts(tx)
      if (movedParts(list).length) out.set(txId(tx), list)
    }
    return out
  })
  /** Transfers a listed income made, by id: their parts open them. */
  const transfers = computed(() => {
    const out = new Map<string, Transaction>()
    for (const tx of transactions.value) {
      const income = incomeRefOf(tx)
      if (income && parts.value.has(income)) out.set(txId(tx), tx)
    }
    return out
  })
  /** The newest listed operation of a known chain heads it; the chain's other operations are its steps. */
  const chains = computed(() => {
    const known = new Map(
      (flows.value ?? []).filter((flow) => flow.links.length > 1).map((flow) => [flow.flow_id, flow]),
    )
    const heads = new Map<string, FlowSummary>()
    const steps = new Set<string>()
    const seen = new Set<string>()
    for (const tx of transactions.value) {
      const flow = known.get(txMeta(tx).flow_id ?? '')
      if (!flow) continue
      if (seen.has(flow.flow_id)) steps.add(txId(tx))
      else heads.set(txId(tx), flow)
      seen.add(flow.flow_id)
    }
    return { heads, steps }
  })
  const unfolded = ref(new Set<string>())
  function unfold(flowId: string) {
    const next = new Set(unfolded.value)
    if (next.has(flowId)) next.delete(flowId)
    else next.add(flowId)
    unfolded.value = next
  }
  const opened = ref(new Set<string>())
  function toggle(id: string) {
    const next = new Set(opened.value)
    if (next.has(id)) next.delete(id)
    else next.add(id)
    opened.value = next
  }
  return {
    /** The parts under a row; none when it has none or is folded. */
    partsOf: (id: string) => (opened.value.has(id) ? (parts.value.get(id) ?? []) : []),
    /** «разложено на 3»: how many parts went somewhere; 0 for a row without. */
    countOf: (id: string) => movedParts(parts.value.get(id) ?? []).length,
    folded: (id: string) => !opened.value.has(id),
    nested: (id: string) => transfers.value.has(id) || chains.value.steps.has(id),
    /** The chain this row stands for, when it heads one. */
    chainOf: (id: string) => chains.value.heads.get(id) ?? null,
    chainOpen: (flowId: string) => unfolded.value.has(flowId),
    unfold,
    transfers,
    toggle,
  }
}
