<script setup lang="ts">
import { computed, ref, watch } from 'vue'

import { reconcileEdit } from '@/shared/lib/reconcile-request'
import { body } from '@/shared/lib/transactions'

import ReconcileDialog from './ReconcileDialog.vue'

/**
 * «Изменить сверку»: the shell's one reconcile dialog for a correction picked from a menu or a card.
 * It opens for the correction in `reconcileEdit` and lets go of it when it closes; the last one is kept
 * while the dialog fades out.
 */
const open = ref(false)
const shown = ref<Transaction | null>(null)
watch(
  reconcileEdit,
  (tx) => {
    if (!tx) return
    shown.value = tx
    open.value = true
  },
  { immediate: true },
)
watch(open, (now) => {
  if (!now) reconcileEdit.value = null
})

const adjustment = computed(() => (shown.value ? body(shown.value, 'adjustment') : null))
const currency = computed(() => adjustment.value?.lines[0]?.asset.symbol ?? '')
</script>

<template>
  <ReconcileDialog
    v-if="shown && adjustment"
    v-model:open="open"
    :store-id="adjustment.store_id"
    :currency="currency"
    :edit="shown"
  />
</template>
