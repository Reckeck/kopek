<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { X } from 'lucide-vue-next'
import { RouterLink } from 'vue-router'

import { Money } from '@/entities/currency'
import { ContactEditor } from '@/features/contact-edit'
import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'
import { DetailPanel, DetailPanelScroll } from '@/shared/ui/detail-panel'
import { Skeleton } from '@/shared/ui/skeleton'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { debtSide } from '../lib/people-balances'
import { useContactDebt } from '../model/use-contact-debt'
import ContactAbout from './ContactAbout.vue'
import DuplicateNotice from './DuplicateNotice.vue'
import DebtDialog from './DebtDialog.vue'
import SettleDebtDialog from './SettleDebtDialog.vue'
import { TEXT_LINK_UNDERLINE } from '@/shared/ui/interactive'

/**
 * The picked contact beside «Контакты» on a desktop (board 850008, «Detail panel»: 400 wide, the window's height,
 * padding 24; the shared sticky panel shell, Q32): the name 20 SemiBold (it opens the contact's page) with «×», «Должны вам» and the sum 28 with what it is
 * made of under it, the tabs, then «Записать возврат» (or «Записать долг» when settled) and «Изменить». The board's
 * «Документы» tab and «Выставить счёт» need documents contacts do not have; «Реквизиты» and «О контакте» are here.
 */
const props = defineProps<{ contactId: string }>()
const emit = defineEmits<{ close: [] }>()
const { t } = useI18n()
const debt = useContactDebt(() => props.contactId)
const TABS = ['requisites', 'about'] as const
type Tab = (typeof TABS)[number]
const tab = ref<Tab>('requisites')
const side = computed(() => debtSide(debt.net.value))
const settle = ref(false)
const lend = ref(false)
const editing = ref(false)
/** Another contact picked in the open panel starts on the first tab with no dialog open, as a fresh panel would (Q85). */
watch(
  () => props.contactId,
  () => {
    tab.value = 'requisites'
    settle.value = lend.value = editing.value = false
  },
)
function pickTab(value: unknown) {
  if (TABS.includes(value as Tab)) tab.value = value as Tab
}
</script>

<template>
  <DetailPanel bare from="md" :content-key="props.contactId" :aria-label="debt.contact.value?.name" data-contacts-panel>
    <DetailPanelScroll>
      <div class="flex flex-col gap-4 p-6">
        <div class="flex items-start justify-between gap-3">
          <RouterLink
            :to="{ name: 'people-contact', params: { id: props.contactId } }"
            :class="[TEXT_LINK_UNDERLINE, 'min-w-0 truncate rounded-md text-xl font-semibold']"
            data-contacts-panel-name
          >
            {{ debt.contact.value?.name ?? '' }}
          </RouterLink>
          <Button variant="ghost" size="icon-lg" class="-my-2 -mr-2 shrink-0 [&_svg]:size-5" :aria-label="t('actions.close')" data-contacts-panel-close @click="emit('close')">
            <X />
          </Button>
        </div>
        <DuplicateNotice :contact-id="props.contactId" />
        <div class="grid min-w-0">
          <p class="truncate text-sm text-muted-foreground">{{ t(`contactsScreen.side.${side}`) }}</p>
          <p class="figure truncate">
            <Skeleton v-if="debt.pending.value" class="my-1 h-6.5 w-32" />
            <Money v-else :amount="Math.abs(debt.net.value)" :currency="debt.currency.value" :decimals="0" />
          </p>
          <p class="truncate text-sm text-muted-foreground" data-contacts-panel-parts>
            <template v-for="(part, index) in debt.parts.value" :key="index">
              <template v-if="index"> + </template>
              <Money :amount="part.amount" :currency="part.currency" :decimals="0" />
              {{ part.kind === 'loan' ? t('peopleScreen.part.loan') : t('peopleScreen.part.event', { title: part.title }) }}
            </template>
            <template v-if="!debt.parts.value.length">&nbsp;</template>
          </p>
        </div>
        <ToggleGroup type="single" variant="segmented" :spacing="1" class="w-full" :model-value="tab" data-contacts-panel-tabs @update:model-value="pickTab">
          <ToggleGroupItem v-for="value in TABS" :key="value" :value="value" class="flex-1">{{ t(`contactsScreen.tab.${value}`) }}</ToggleGroupItem>
        </ToggleGroup>
        <ContactAbout v-if="debt.contact.value" :contact="debt.contact.value" :tab="tab" />
        <ButtonRow>
          <Button data-contacts-panel-return @click="side === 'settled' ? (lend = true) : (settle = true)">
            {{ t(side === 'settled' ? 'peopleScreen.recordDebt' : 'peopleScreen.recordReturn') }}
          </Button>
          <Button variant="outline" class="bg-card" data-contacts-panel-edit @click="editing = true">{{ t('contactEditor.edit') }}</Button>
        </ButtonRow>
        <SettleDebtDialog v-model:open="settle" :debt="debt" />
        <DebtDialog v-model:open="lend" :person="props.contactId" />
        <ContactEditor v-model:open="editing" :contact="debt.contact.value" />
      </div>
    </DetailPanelScroll>
  </DetailPanel>
</template>
