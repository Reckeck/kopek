<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'

import { useBusinessHold } from '../model/use-business-hold'
import AccountCardHead from './AccountCardHead.vue'

/** «Что на счёте» of a business account (board «Account — business»): the balance, the tax reserve, the free part. */
const props = defineProps<{ amount: string | number; currency: string }>()
const { t } = useI18n()
const { reserved, free } = useBusinessHold(() => props.amount)
const ROW = 'flex items-center justify-between gap-3 border-b border-border py-3 text-sm last:border-b-0'
</script>

<template>
  <Card flush class="overflow-hidden" data-account-card="business-hold">
    <AccountCardHead :title="t('businessAccount.holdTitle')" />
    <div class="px-4 pb-3">
      <div :class="ROW">
        <span class="text-muted-foreground">{{ t('businessAccount.balance') }}</span>
        <Money :amount="props.amount" :currency="props.currency" :decimals="0" class="font-medium" />
      </div>
      <div :class="ROW">
        <span class="text-muted-foreground">{{ t('businessAccount.reservedRow') }}</span>
        <Money :amount="-reserved" :currency="props.currency" :decimals="0" class="font-medium" />
      </div>
      <div :class="ROW" data-business-free>
        <span class="text-muted-foreground">{{ t('businessAccount.free') }}</span>
        <Money :amount="free" :currency="props.currency" :decimals="0" class="font-medium text-success" />
      </div>
    </div>
  </Card>
</template>
