<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { Building2, Repeat, User } from 'lucide-vue-next'

import { ContactPickList } from '@/features/contact-select'
import { StoreNodeSelect } from '@/entities/store'
import { useContacts } from '@/shared/api/queries'
import { FormField } from '@/shared/ui/form-field'

/**
 * «Куда / кому» of a regular transfer (Q120): the quick add's transfer side — one picker with «Мои счета» and «Люди и
 * компании». A wallet clears the contact and a contact clears the wallet, so the repeat books a transfer to that person.
 * «Откладывать» reuses it for its «Куда» (Q129): `label` names the row.
 */
const props = withDefaults(defineProps<{ nodes: StoreTreeNode[]; error?: string | null; label?: string; }>(), {
  error: null,
  label: '',
})
const store = defineModel<string>('store', { required: true })
const contact = defineModel<string>('contact', { required: true })
const { t } = useI18n()
const title = computed(() => props.label || t('automationGoals.regular.whereWhom'))
const contacts = useContacts()

const ICONS: Record<ContactKind, typeof User> = { person: User, company: Building2, exchanger: Repeat }
const other = computed(() => {
  const picked = store.value ? null : (contacts.data.value ?? []).find((item) => item.id === contact.value)
  return picked ? { name: picked.name, icon: ICONS[picked.kind], note: t(`contactEditor.kind.${picked.kind}`) } : null
})
const wallet = computed({
  get: () => store.value,
  set: (id: string) => {
    store.value = id
    contact.value = ''
  },
})
function pickContact(id: string, close: () => void) {
  contact.value = id
  store.value = ''
  close()
}
</script>

<template>
  <FormField :error="props.error ?? undefined">
    <StoreNodeSelect
      v-model="wallet"
      variant="row"
      :row-label="title"
      :title="title"
      :nodes="props.nodes"
      :placeholder="t('regularPayment.pick')"
      :invalid="Boolean(props.error)"
      :search-label="t('quickAdd.sideSearch')"
      :wallets-title="t('quickAdd.sideWallets')"
      :section-title="t('quickAdd.sidePeople')"
      :other="other"
      :data-transfer-contact="other ? contact : undefined"
      data-goal-to
      data-tour="goal-regular-to"
    >
      <template #section="{ search, close }">
        <div class="grid grid-cols-[minmax(0,1fr)]" data-side-contacts="to">
          <ContactPickList :picked="contact" :search="search" :recent="false" @pick="(id: string) => pickContact(id, close)" />
        </div>
      </template>
    </StoreNodeSelect>
  </FormField>
</template>
