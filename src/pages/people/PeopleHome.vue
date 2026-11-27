<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Users } from 'lucide-vue-next'

import { NewEventDialog } from '@/features/shared-event-create'
import { useContactSelection } from '@/shared/lib/contact-selection'
import { useIsPhone } from '@/shared/lib/phone'
import { openQuickAdd } from '@/shared/lib/quick-add'
import { Button } from '@/shared/ui/button'

import { usePeople } from './model/use-people'
import PeopleBalances from './ui/PeopleBalances.vue'
import PeopleEmpty from './ui/PeopleEmpty.vue'
import PeopleEvents from './ui/PeopleEvents.vue'
import PeoplePanel from './ui/PeoplePanel.vue'
import PeopleTotals from './ui/PeopleTotals.vue'

/**
 * «Люди» (phone 847604, desktop 848546 / 1111964, empty 400844 / 1047755): what everyone owes me and I owe, «Разделить
 * расход», the people with a debt and the open events. A desktop shows the picked person beside the list
 * (`?contact=`, the first one by default); a phone opens the person.
 */
const { t } = useI18n()
const isPhone = useIsPhone()
const people = usePeople()
const { selectedId, select } = useContactSelection()
const picked = computed(() => people.rows.value.find((row) => row.id === selectedId.value)?.id ?? people.rows.value[0]?.id ?? '')
const split = () => openQuickAdd({ kind: 'payment' })
/** «Новое ›» of «События»: the new event's sheet over «Люди» (boards 850259, 1011619). */
const creating = ref(false)
</script>

<template>
  <PeopleEmpty v-if="people.empty.value" />
  <div v-else-if="isPhone" class="grid grid-cols-1 gap-4" data-people="phone">
    <div class="grid grid-cols-2 gap-3" data-tour="people-totals">
      <PeopleTotals :owed-to-me="people.totals.value.owedToMe" :i-owe="people.totals.value.iOwe" :currency="people.currency.value" :loading="people.pending.value" linked />
    </div>
    <Button class="h-11 text-base" data-tour="people-split" data-people-split @click="split">
      <Users class="size-5" />{{ t('peopleScreen.split') }}
    </Button>
    <PeopleBalances :people="people" />
    <PeopleEvents :people="people" @create="creating = true" />
  </div>
  <div v-else class="grid grid-cols-1 gap-6" data-people="desktop">
    <div class="grid grid-cols-[minmax(0,1fr)_minmax(0,1fr)_auto] items-end gap-3" data-tour="people-totals">
      <PeopleTotals :owed-to-me="people.totals.value.owedToMe" :i-owe="people.totals.value.iOwe" :currency="people.currency.value" :loading="people.pending.value" linked />
      <Button class="h-11 text-base" data-tour="people-split" data-people-split @click="split">
        <Users class="size-5" />{{ t('peopleScreen.split') }}
      </Button>
    </div>
    <div class="grid grid-cols-2 items-start gap-6">
      <div class="grid min-w-0 gap-6">
        <PeopleBalances :people="people" select @select="select" />
        <PeopleEvents :people="people" @create="creating = true" />
      </div>
      <PeoplePanel v-if="picked" :contact-id="picked" />
    </div>
  </div>
  <NewEventDialog v-model:open="creating" />
</template>
