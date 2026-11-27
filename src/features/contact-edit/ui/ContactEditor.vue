<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight, CreditCard, FileText, Landmark, Link, Phone, Plus } from 'lucide-vue-next'

import { required, useFormValidation } from '@/shared/lib/form'
import { currencySymbol } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { IconBadge } from '@/shared/ui/icon-badge'
import { Input } from '@/shared/ui/input'
import { ToggleGroup, ToggleGroupItem } from '@/shared/ui/toggle-group'

import { contactDraft, requisiteDetail, requisiteTitle } from '../lib/contact-draft'
import { useContactSave } from '../model/use-contact-save'
import ContactGroupRow from './ContactGroupRow.vue'
import RequisiteDialog from './RequisiteDialog.vue'

/**
 * «Контакт» (phone 848944, desktop 1010525): the name, «Человек | Компания / ИП | Обменник», the group, the requisites
 * (a row opens one, «+ Реквизит» adds one — its kind is found from the text) and «Сохранить». A new contact without
 * `contact`. The company's country, ИНН, КПП, ОГРН and address (boards 859394…860282) have no place in the vault yet.
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ contact?: Contact | null }>()
const emit = defineEmits<{ saved: [contact: Contact] }>()
const { t } = useI18n()

const KINDS: ContactKind[] = ['person', 'company', 'exchanger']
const ICONS: Record<DetailKind, typeof CreditCard> = {
  card: CreditCard,
  iban: Landmark,
  account: Landmark,
  crypto_address: Link,
  url: Link,
  phone: Phone,
  other: FileText,
}
const draft = ref<ContactDraft>(contactDraft(null))
let base: ContactDraft | undefined
watch(open, (now) => {
  if (!now) return
  draft.value = contactDraft(props.contact ?? null)
  base = props.contact ? contactDraft(props.contact) : undefined
})

const editing = ref<number | null>(null)
const requisiteOpen = ref(false)
const editedAccount = computed(() => (editing.value === null ? null : (draft.value.accounts[editing.value] ?? null)))
function openRequisite(index: number | null) {
  editing.value = index
  requisiteOpen.value = true
}
function saveRequisite(account: ContactAccount) {
  const accounts = [...draft.value.accounts]
  if (editing.value === null) accounts.push(account)
  else accounts[editing.value] = account
  draft.value = { ...draft.value, accounts }
}
function removeRequisite() {
  if (editing.value === null) return
  draft.value = { ...draft.value, accounts: draft.value.accounts.filter((_, index) => index !== editing.value) }
}
const line = (account: ContactAccount) =>
  [t(`contactEditor.detail.${account.kind}`), requisiteDetail(account, currencySymbol)].filter(Boolean).join(' · ')

function pickKind(value: unknown) {
  if (typeof value === 'string' && KINDS.includes(value as ContactKind)) draft.value.kind = value as ContactKind
}

const form = useFormValidation(() => ({ name: required(draft.value.name) }), { resetOn: open })
const save = useContactSave((contact) => {
  open.value = false
  emit('saved', contact)
})
function submit(event: Event) {
  form.submit(() => save.mutate({ draft: draft.value, id: props.contact?.id, base }), event)
}
</script>

<template>
  <Dialog v-model:open="open" plain size="sheet" overlay="contact-editor" :title="t('contactEditor.title')">
    <form id="contact-editor-form" class="grid gap-3" data-contact-editor @submit.prevent="submit">
      <FormField for="contact-editor-name" :label="t('contactEditor.name')" required :error="form.error('name')">
        <Input id="contact-editor-name" v-model="draft.name" class="h-12 text-base" autocomplete="off" data-contact-name />
      </FormField>
      <ToggleGroup type="single" variant="segmented" :spacing="1" class="w-full" data-contact-kind :model-value="draft.kind" @update:model-value="pickKind">
        <ToggleGroupItem v-for="kind in KINDS" :key="kind" :value="kind" class="flex-1">{{ t(`contactEditor.kind.${kind}`) }}</ToggleGroupItem>
      </ToggleGroup>
      <ContactGroupRow v-model="draft.group" />
      <p class="pt-2 text-xs text-muted-foreground">{{ t('contactEditor.requisites') }}</p>
      <div class="divide-y divide-border" data-contact-requisites>
        <Button
          v-for="(account, index) in draft.accounts"
          :key="account.id || `new-${index}`"
          type="button"
          variant="ghost"
          size="block"
          class="flex w-full items-center gap-3 rounded-none px-0 py-3 hover:bg-transparent"
          :data-contact-requisite="index"
          @click="openRequisite(index)"
        >
          <IconBadge :icon="ICONS[account.kind]" size="md" />
          <span class="grid min-w-0 flex-1">
            <span class="truncate text-base font-medium">{{ requisiteTitle(account) }}</span>
            <span class="truncate text-sm text-muted-foreground">{{ line(account) }}</span>
          </span>
          <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
        </Button>
      </div>
      <div>
        <Button
          type="button"
          variant="outline"
          class="h-9 gap-1.5 rounded-full border-dashed bg-transparent px-3 text-sm font-normal"
          data-contact-add-requisite
          @click="openRequisite(null)"
        >
          <Plus class="size-4" />{{ t('contactEditor.addRequisite') }}
        </Button>
      </div>
      <p class="text-xs text-muted-foreground">{{ t('contactEditor.hint') }}</p>
      <Button type="submit" class="h-11 w-full text-base" :loading="save.isPending.value" data-contact-save>{{ t('actions.save') }}</Button>
    </form>
    <RequisiteDialog v-model:open="requisiteOpen" :account="editedAccount" @save="saveRequisite" @remove="removeRequisite" />
  </Dialog>
</template>
