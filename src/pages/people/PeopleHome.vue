<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Flag, Plus, Users } from 'lucide-vue-next'
import { useRouter } from 'vue-router'

import { ContactEditor } from '@/features/contact-edit'
import { NewEventDialog } from '@/features/shared-event-create'
import { useAreas } from '@/shared/lib/areas'
import { useIsPhone } from '@/shared/lib/phone'
import { openQuickAdd } from '@/shared/lib/quick-add'
import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'
import { PageColumn } from '@/shared/ui/page-container'

import { usePeopleDebts } from './model/use-people-debts'
import { usePersonPanel } from './model/use-person-panel'
import DebtsLongest from './ui/DebtsLongest.vue'
import DebtsMonths from './ui/DebtsMonths.vue'
import PeopleBalances from './ui/PeopleBalances.vue'
import PeopleEmpty from './ui/PeopleEmpty.vue'
import PeopleEvents from './ui/PeopleEvents.vue'
import PeoplePanel from './ui/PeoplePanel.vue'
import { TxCardHost } from '@/widgets/tx-card'
import PeopleSummary from './ui/PeopleSummary.vue'

/**
 * «Люди» (phone 847604, desktop 848546 / 1111964, empty 400844 / 1047755), one column (owner 27.11, Q34): the actions
 * in the page's head, one neutral summary line (owed to you · you owe · net), the balances, the open events, the
 * debts by month and who has owed longest (the former «Долги» page, Q33). The view «Балансы» of `PeoplePage`.
 * A desktop opens a person in the panel beside the column only on a click
 * (`?contact=`); a phone opens the person's page. «Новое событие» sits in the head: «Люди» has no «+» menu of its own.
 */
const { t } = useI18n()
const isPhone = useIsPhone()
const router = useRouter()
const areas = useAreas()
const debts = usePeopleDebts()
const people = debts.people
const panel = usePersonPanel(computed(() => people.rows.value.map((row) => row.id)))
const split = () => openQuickAdd({ kind: 'payment' })
const creatingEvent = ref(false)
const creatingContact = ref(false)
function created(contact: Contact) {
  void router.push({ name: 'people-contact', params: { id: contact.id } })
}
</script>

<template>
  <div v-if="isPhone" class="grid grid-cols-1 gap-4" data-people="phone">
    <ButtonRow data-people-actions>
      <!-- Two halves of 360 px hold the words, not a second icon. -->
      <Button class="h-11 min-w-0" data-tour="people-split" data-people-split @click="split">{{ t('peopleScreen.split') }}</Button>
      <Button variant="outline" class="h-11 min-w-0 bg-card" data-people-new-contact @click="creatingContact = true">
        <Plus class="size-5" />{{ t('contactsScreen.new') }}
      </Button>
    </ButtonRow>
    <PeopleEmpty v-if="people.empty.value" @event="creatingEvent = true" />
    <template v-else>
      <PeopleSummary :owed-to-me="people.totals.value.owedToMe" :i-owe="people.totals.value.iOwe" :currency="people.currency.value" :loading="people.pending.value" />
      <PeopleBalances :debts="debts" />
      <PeopleEvents :people="people" new-link @create="creatingEvent = true" />
      <DebtsMonths :debts="debts" />
      <DebtsLongest :debts="debts" :picked="panel.picked.value" @select="panel.select" />
    </template>
  </div>
  <PageColumn v-else data-people="desktop">
    <div class="flex min-w-0 items-center justify-end gap-2" data-people-actions>
      <Button v-if="areas.on.value.advanced" variant="outline" class="h-9 bg-card px-3.5" data-people-new-event @click="creatingEvent = true">
        <Flag class="size-4" />{{ t('eventScreen.new.title') }}
      </Button>
      <Button variant="outline" class="h-9 bg-card px-3.5" data-people-new-contact @click="creatingContact = true">
        <Plus class="size-4" />{{ t('contactsScreen.new') }}
      </Button>
      <Button class="h-9 px-3.5" data-tour="people-split" data-people-split @click="split"><Users class="size-4" />{{ t('peopleScreen.split') }}</Button>
    </div>
    <PeopleEmpty v-if="people.empty.value" @event="creatingEvent = true" />
    <template v-else>
      <PeopleSummary :owed-to-me="people.totals.value.owedToMe" :i-owe="people.totals.value.iOwe" :currency="people.currency.value" :loading="people.pending.value" />
      <PeopleBalances :debts="debts" select :picked="panel.picked.value" @select="panel.select" />
      <PeopleEvents :people="people" @create="creatingEvent = true" />
      <DebtsMonths :debts="debts" />
      <DebtsLongest :debts="debts" :picked="panel.picked.value" @select="panel.select" />
    </template>
    <template #panel>
      <TxCardHost><PeoplePanel v-if="panel.picked.value" :contact-id="panel.picked.value" @close="panel.clear" /></TxCardHost>
    </template>
  </PageColumn>
  <NewEventDialog v-model:open="creatingEvent" />
  <ContactEditor v-model:open="creatingContact" @saved="created" />
</template>
