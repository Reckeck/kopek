<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { EntityLink } from '@/shared/ui/entity-link'
import { InitialsAvatar } from '@/shared/ui/initials-avatar'

import type { ShareRow } from '../lib/event-rows'
import type { SharedEventData } from '../model/use-shared-event'

/**
 * «Доли» (boards 851216, 1012525): everyone with what they bought, their share and what is left between them and the
 * rest — green when it is owed to them, red when they owe. «купил / купила» needs the person's gender, so another's line
 * reads «покупки 3 200 ₽ · доля 2 660 ₽»; mine reads «купили». «Изменить» opens who takes part and the hand-set totals.
 */
const props = defineProps<{ data: SharedEventData }>()
const emit = defineEmits<{ edit: [] }>()
const { t } = useI18n()

/** Each share with the contact behind its person, when there is one. */
const rows = computed(() => props.data.shares.value.map((row) => ({ ...row, name: props.data.nameOf(row.id), contact: props.data.contactOf(row.id) })))
const toneOf = (row: ShareRow) => (row.balance > 0 ? 'text-money-income' : row.balance < 0 ? 'text-money-expense' : '')
</script>

<template>
  <Card flush class="overflow-hidden" data-tour="event-shares" data-event-shares>
    <div class="flex items-center justify-between gap-3 px-4 pt-4 pb-2">
      <h3 class="text-base font-medium">{{ t('eventScreen.shares') }}</h3>
      <Button variant="outline" size="sm" data-tour="event-people-edit" data-event-people-open @click="emit('edit')">{{ t('eventScreen.people.edit') }}</Button>
    </div>
    <div class="divide-y divide-border">
      <div v-for="row in rows" :key="row.id" class="flex min-h-16 items-center gap-3 px-4 py-2" :data-event-share="row.id">
        <InitialsAvatar :name="row.name" size="row" />
        <div class="min-w-0 flex-1">
          <p class="truncate text-base font-medium">
            <EntityLink v-if="row.contact" plain :target="{ kind: 'contact', id: row.contact }" :label="row.name" />
            <template v-else>{{ row.name }}</template>
          </p>
          <p class="text-sm text-muted-foreground">
            <template v-if="row.paid">
              {{ t(row.me ? 'eventScreen.boughtMine' : 'eventScreen.bought') }}
              <Money :amount="row.paid" :currency="props.data.currency.value" :decimals="0" /> ·
            </template>
            {{ t('eventScreen.shareOf') }} <Money :amount="row.share" :currency="props.data.currency.value" :decimals="0" />
            <template v-if="row.paidOff"> · {{ t('eventScreen.paidOff') }}</template>
          </p>
        </div>
        <span class="shrink-0 text-base font-medium whitespace-nowrap tabular-nums" :class="toneOf(row)">
          <Money :amount="row.balance" :currency="props.data.currency.value" :decimals="0" :signed="row.balance !== 0" />
        </span>
      </div>
    </div>
  </Card>
</template>
