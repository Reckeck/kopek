<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Badge } from '@/shared/ui/badge'

import { useBusinessHold } from '../model/use-business-hold'

/**
 * A business account's band on its card (board «Account — business»): «деловой счёт», then «свободно … · … отложено
 * на налоги» while the tax reserve is on (`useBusinessHold`).
 */
const props = defineProps<{ amount: string | number; currency: string; part: 'badge' | 'line' }>()
const { t } = useI18n()
const { reserved, free } = useBusinessHold(() => props.amount)
</script>

<template>
  <Badge v-if="props.part === 'badge'" variant="neutral" class="mb-2 w-fit" data-business-badge>{{ t('businessAccount.badge') }}</Badge>
  <p v-else-if="reserved > 0" class="text-sm text-muted-foreground tabular-nums" data-business-reserve>
    {{ t('businessAccount.free') }} <Money :amount="free" :currency="props.currency" :decimals="0" /> ·
    <Money :amount="reserved" :currency="props.currency" :decimals="0" /> {{ t('businessAccount.reserved') }}
  </p>
</template>
