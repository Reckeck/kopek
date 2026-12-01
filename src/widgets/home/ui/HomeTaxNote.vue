<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Lock } from 'lucide-vue-next'

import { Money } from '@/entities/currency'

import { useTaxDue } from '../model/use-tax-due'

/**
 * Under the figures (board «Home — taxes», T135): what is set aside for taxes, which today's sum does not count —
 * shown while the reserve is on and holds something.
 */
const { t } = useI18n()
const { board } = useTaxDue()
const reserve = computed(() => {
  const value = board.data.value?.reserve
  return value?.enabled && Number(value.set_aside) > 0 ? value : null
})
</script>

<template>
  <p v-if="reserve" class="flex items-start gap-2 rounded-xl border border-border bg-card px-4 py-3 text-sm text-muted-foreground" data-home-tax-note>
    <Lock class="mt-0.5 size-4 shrink-0" aria-hidden="true" />
    <span><Money :amount="reserve.set_aside" currency="rub" :decimals="0" /> {{ t('homeTaxes.note') }}</span>
  </p>
</template>
