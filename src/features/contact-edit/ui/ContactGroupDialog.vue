<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { required, useFormValidation } from '@/shared/lib/form'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'

import { useContactGroupEdit } from '../model/use-contact-group-edit'
import ContactGroupRow from './ContactGroupRow.vue'

/**
 * «Переименовать группу» (a new name, required) or «Перенести всех» (another group or «Без группы», not this one) of a
 * group header on «Контакты» (owner 27.11, Q31). The contacts of the group are passed in.
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ mode: 'rename' | 'move'; group: string; contacts: Contact[] }>()
const { t } = useI18n()
const name = ref('')
const target = ref('')
watch(open, (now) => {
  if (!now) return
  name.value = props.group
  target.value = ''
})
const form = useFormValidation(
  () =>
    props.mode === 'rename'
      ? { name: required(name.value) }
      : { target: target.value.trim() === props.group ? t('contactsGroups.sameGroup') : null },
  { resetOn: open },
)
const edit = useContactGroupEdit(() => (open.value = false))
const title = computed(() => t(`contactsGroups.${props.mode}.title`, { name: props.group || t('contactsGroups.none') }))
function submit(event: Event) {
  form.submit(() => {
    const to = props.mode === 'rename' ? name.value.trim() : target.value.trim()
    if (to === props.group) {
      open.value = false
      return
    }
    edit.mutate({ contacts: props.contacts, from: props.group, to, action: props.mode === 'move' && !to ? 'ungroup' : props.mode })
  }, event)
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="contact-group-edit"
    :title="title"
    size="sheet"
    form-id="contact-group-edit"
    :submit-label="t(`contactsGroups.${props.mode}.submit`)"
    :pending="edit.isPending.value"
    @submit="submit"
  >
    <FormField v-if="props.mode === 'rename'" for="contact-group-name" :label="t('contactsGroups.rename.name')" required :error="form.error('name')">
      <Input id="contact-group-name" v-model="name" autocomplete="off" data-contact-group-name />
    </FormField>
    <FormField v-else for="contact-group-target" :error="form.error('target')">
      <ContactGroupRow id="contact-group-target" v-model="target" />
    </FormField>
    <p class="text-sm text-muted-foreground">{{ t('contactsGroups.affects', { count: props.contacts.length }) }}</p>
  </FormDialog>
</template>
