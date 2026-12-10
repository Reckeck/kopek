<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { CreditCard } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import { decimalAbs } from '@/shared/lib/decimal'
import { Button } from '@/shared/ui/button'
import { ListRow } from '@/shared/ui/list-row'

import { type AccountLine, isGain } from '../lib/conversion-figures'

/** By account, dearest first: its name, the loss and cashback, the net at the end; a tap narrows the report to it. */
defineProps<{ lines: AccountLine[]; nameOf: (storeId: string) => string }>()
const emit = defineEmits<{ pick: [storeId: string] }>()
const { t } = useI18n()
</script>

<template>
  <section class="grid grid-cols-[minmax(0,1fr)]" data-conversion-accounts>
    <p class="text-xs text-muted-foreground">{{ t('conversion.byAccount') }}</p>
    <ul class="divide-y divide-border">
      <li v-for="line in lines" :key="line.storeId" data-conversion-account :data-store-id="line.storeId">
        <Button variant="row" class="h-auto w-full justify-start rounded-none p-0 font-normal" data-conversion-account-pick @click="emit('pick', line.storeId)">
            <ListRow :title="nameOf(line.storeId)" :icon="CreditCard" class="w-full text-left">
              <template #subtitle>
                <i18n-t :keypath="isGain(line.loss) ? 'conversion.accountLineGain' : 'conversion.accountLine'" tag="span">
                  <template #loss><Money :amount="decimalAbs(line.loss)" :currency="line.currency" :convert="false" /></template>
                  <template #cashback><Money :amount="line.cashback" :currency="line.currency" :convert="false" /></template>
                </i18n-t>
              </template>
              <template #value>
                <span :class="isGain(line.net) ? 'text-success' : ''" data-conversion-account-net>
                  <Money :amount="decimalAbs(line.net)" :currency="line.currency" :convert="false" />
                </span>
              </template>
            </ListRow>
        </Button>
      </li>
    </ul>
  </section>
</template>
