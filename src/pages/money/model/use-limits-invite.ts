import { computed, ref } from 'vue'

import { useVaultStore } from '@/shared/store/vault'

const KEY = 'budget.limits-invite-dismissed'

function readDismissed(): string[] {
  try {
    const parsed: unknown = JSON.parse(globalThis.localStorage?.getItem(KEY) ?? '[]')
    return Array.isArray(parsed) ? parsed.filter((entry): entry is string => typeof entry === 'string') : []
  } catch {
    return []
  }
}

function writeDismissed(ids: string[]) {
  try {
    globalThis.localStorage?.setItem(KEY, JSON.stringify(ids))
  } catch {
    // Private mode or blocked storage: «Не сейчас» lasts for this visit only.
  }
}

const dismissed = ref<string[] | null>(null)

/**
 * The «Поставьте лимиты» invitation of the Budget page without limits (Q117): «Не сейчас» hides it for this vault on
 * this device (a per-viewer convenience in localStorage, keyed by the vault's id).
 */
export function useLimitsInvite() {
  const vault = useVaultStore()
  const vaultId = computed(() => vault.status?.info?.id ?? '')
  if (dismissed.value === null) dismissed.value = readDismissed()
  const shown = computed(() => !dismissed.value?.includes(vaultId.value))
  function dismiss() {
    const next = [...new Set([...(dismissed.value ?? []), vaultId.value])]
    dismissed.value = next
    writeDismissed(next)
  }
  return { shown, dismiss }
}
