<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { Building2, Plus, Repeat, User } from 'lucide-vue-next'

import { NewContactEditor } from '@/features/contact-edit'
import { ContactPickList } from '@/features/contact-select'

import { StoreNodeSelect } from '@/entities/store'
import { Button } from '@/shared/ui/button'
import { useContacts } from '@/shared/api/queries'
import { Card } from '@/shared/ui/card'
import { OptionPicker } from '@/shared/ui/option-picker'
import { SwitchRow } from '@/shared/ui/switch-row'

import type { RuleDraft } from '@/shared/lib/rule-graph'
import type { useRuleWords } from '../model/use-rule-words'
import RuleValueRow from './RuleValueRow.vue'

/**
 * «Тогда» (boards 485768, 484035): what the rule does, how much and where; «Ещё действие» (`extras`) opens the
 * scheme. The rules screen keeps «Спрашивать «да»» inside this card (`ask`), the rule page under it.
 */
const props = defineProps<{ words: ReturnType<typeof useRuleWords>; disabled?: boolean; extras?: boolean; ask?: boolean }>()
const rule = defineModel<RuleDraft>({ required: true })
const emit = defineEmits<{ more: [] }>()
const { t } = useI18n()
const contacts = useContacts()

/** «Куда»: a wallet or, in the picker's «Люди и компании», a person or a company (Q87); picking one clears the other. */
const wallet = computed({
  get: () => rule.value.target,
  set: (id: string) => (rule.value = { ...rule.value, target: id, targetContact: '' }),
})
const ICONS: Record<ContactKind, typeof User> = { person: User, company: Building2, exchanger: Repeat }
const other = computed(() => {
  const contact = (contacts.data.value ?? []).find((item) => item.id === rule.value.targetContact)
  return contact ? { name: contact.name, icon: ICONS[contact.kind] } : null
})
function pickContact(id: string, close: () => void) {
  rule.value = { ...rule.value, target: '', targetContact: id }
  close()
}
/** «+ Новый контакт» (Q91): the picker closes, the editor opens for the typed name, the saved contact is the destination. */
const newContact = ref<string | null>(null)
function createContact(name: string, close: () => void) {
  newContact.value = name
  close()
}
</script>

<template>
  <Card flush data-tour="rule-then">
    <fieldset class="grid p-4 pt-3" :disabled="props.disabled">
      <legend class="contents"><h2 class="pt-1 pb-1 text-base font-medium">{{ t('rule.then') }}</h2></legend>
      <div class="grid [&>*:not(:last-child)]:border-b [&>*]:border-border">
        <OptionPicker v-model="rule.action" variant="row" :label="t('rule.row.action')" :title="t('rule.then')" :options="props.words.actions.value" />
        <template v-if="rule.action === 'transfer' || rule.action === 'payment'">
          <RuleValueRow
            v-model="rule.amount"
            kind="amount"
            :label="t('rule.row.amount')"
            :shown="props.words.money(rule.amount)"
            :placeholder="t('rule.enter')"
          />
          <StoreNodeSelect
            v-if="rule.action === 'transfer'"
            v-model="wallet"
            variant="row"
            :row-label="t('rule.row.target')"
            :nodes="props.words.stores.value"
            :placeholder="t('rule.pickStore')"
            :title="t('rule.row.target')"
            :search-label="t('quickAdd.sideSearch')"
            :wallets-title="t('quickAdd.sideWallets')"
            :section-title="t('quickAdd.sidePeople')"
            :other="other"
            data-rule-target
          >
            <template #section="{ search, close }">
              <div class="grid grid-cols-[minmax(0,1fr)]" data-side-contacts="to">
                <ContactPickList
                  :picked="rule.targetContact"
                  :search="search"
                  :recent="false"
                  creatable
                  @pick="(id) => pickContact(id, close)"
                  @create="(name) => createContact(name, close)"
                />
              </div>
            </template>
          </StoreNodeSelect>
          <OptionPicker
            v-else
            v-model="rule.spend"
            variant="row"
            :label="t('rule.row.spend')"
            :title="t('rule.row.spend')"
            :options="props.words.categoryChoices.value.slice(1)"
            :placeholder="t('rule.pick')"
          />
        </template>
        <RuleValueRow v-else v-model="rule.text" kind="text" :label="t('rule.row.text')" :shown="rule.text" :placeholder="t('rule.enter')" />
      </div>
      <Button
        v-if="props.extras"
        type="button"
        variant="ghost"
        class="mt-2 w-fit rounded-full border border-dashed border-border px-4 text-body! font-normal"
        @click="emit('more')"
        >
        <Plus class="size-5" />
        {{ t('rule.moreAction') }}
      </Button>
      <SwitchRow v-if="props.ask" id="rule-asks-inline" v-model="rule.asks" plain class="border-t border-border py-3" :label="t('rule.asks')" label-class="text-body!" />
    </fieldset>
    <NewContactEditor v-model:name="newContact" @saved="(contact) => pickContact(contact.id, () => {})" />
  </Card>
</template>
