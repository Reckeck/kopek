<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Building2, Repeat, User } from 'lucide-vue-next'

import { useContacts } from '@/shared/api/queries'
import { FormField } from '@/shared/ui/form-field'
import { Label } from '@/shared/ui/label'

import type { QuickFormState } from '../../lib/quick-form'
import { pickTransferSide, sideContact, sideTakesContact, sideWallet, type TransferSide } from '../../lib/transfer-side'
import { AccountRefPicker } from '../account-ref-picker'

/**
 * One side of a transfer («Откуда» / «Куда», board 532158): one picker with two parts (owner, Q77) — «Мои счета», the
 * wallet tree, and «Люди и компании», which the owner of the form puts in the `contact` slot (it knows the contacts and
 * the contact editor), given the typed `search`, the `picked` contact, `pick` and `close`. A contact makes the transfer one to or
 * from that contact (a loan, «Ещё» → «В долг»); picking the one clears the other. Only one side takes a contact.
 * `row` draws it as a line of «Изменить операцию» (board 466664) with the label on the left.
 */
const props = withDefaults(
  defineProps<{ id: string; label: string; side: TransferSide; error?: string; variant?: 'plate' | 'row'; placeholder?: string }>(),
  { error: undefined, variant: 'plate', placeholder: undefined },
)
const form = defineModel<QuickFormState>('form', { required: true })
defineSlots<{ contact(props: { search: string; picked: string; pick: (id: string) => void; close: () => void }): unknown }>()
const { t } = useI18n()
const contacts = useContacts()

const ICONS: Record<ContactKind, typeof User> = { person: User, company: Building2, exchanger: Repeat }
const picked = computed(() => sideContact(form.value, props.side))
const takesContact = computed(() => Boolean(picked.value) || sideTakesContact(form.value, props.side))
const other = computed(() => {
  const contact = (contacts.data.value ?? []).find((item) => item.id === picked.value)
  return contact ? { name: contact.name, icon: ICONS[contact.kind], note: t(`contactEditor.kind.${contact.kind}`) } : null
})
const wallet = computed({
  get: () => sideWallet(form.value, props.side),
  set: (id: string) => (form.value = pickTransferSide(form.value, props.side, { wallet: id })),
})
function pickContact(id: string, close: () => void) {
  form.value = pickTransferSide(form.value, props.side, { contact: id })
  close()
}
</script>

<template>
  <!-- «Откуда» / «Куда» small and muted over the plate (board 532158); the red «*» stays (rule 13). -->
  <FormField :for="props.id" :required="props.variant === 'plate'" :error="props.error" :class="props.variant === 'plate' ? 'gap-1' : 'gap-0'">
    <template v-if="props.variant === 'plate'" #label>
      <Label :for="props.id" required class="text-xs font-normal text-muted-foreground">{{ props.label }}</Label>
    </template>
    <AccountRefPicker
      :id="props.id"
      v-model="wallet"
      :variant="props.variant"
      :row-label="props.variant === 'row' ? props.label : undefined"
      :placeholder="props.placeholder"
      :invalid="Boolean(props.error)"
      :title="props.label"
      :search-label="takesContact ? t('quickAdd.sideSearch') : undefined"
      :wallets-title="t('quickAdd.sideWallets')"
      :section-title="t('quickAdd.sidePeople')"
      :other="other"
      :topup-on="props.side === 'to' ? form.timestamp : undefined"
      :data-transfer-contact="other ? picked : undefined"
    >
      <template v-if="takesContact" #section="{ search, close }">
        <slot name="contact" :search="search" :picked="picked" :pick="(id: string) => pickContact(id, close)" :close="close" />
      </template>
    </AccountRefPicker>
  </FormField>
</template>
