<script setup lang="ts">
import { computed, ref, toRef, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { required, useFormValidation } from '@/shared/lib/form'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { Skeleton } from '@/shared/ui/skeleton'
import { Textarea } from '@/shared/ui/textarea'

import { useBankRuleActions } from '../model/use-bank-rule-actions'
import { useRuleDraft } from '../model/use-rule-draft'
import BankRuleForm from './BankRuleForm.vue'

/**
 * A rule made from one notification: it came from the app, or the user pastes it here first. The save button saves what
 * the marks read; while something is missing it says what.
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ bank: { id: string; name: string }; text?: BankText | null }>()
const { t } = useI18n()
const { saveRule } = useBankRuleActions()

const title = ref('')
const body = ref('')
const pasted = ref<BankText | null>(null)
const source = computed(() => (open.value ? (props.text ?? pasted.value) : null))
const { draft, failed, preview, check } = useRuleDraft(
  toRef(() => props.bank.id),
  source,
)
const alarm = ref(false)
watch(open, () => {
  title.value = ''
  body.value = ''
  pasted.value = null
  alarm.value = false
})

const form = useFormValidation(() => ({ body: source.value ? null : required(body.value) }), { resetOn: open })
async function submit(event: Event) {
  if (!source.value) {
    form.submit(() => {
      pasted.value = { title: title.value.trim(), text: body.value.trim(), big_text: '' }
    }, event)
    return
  }
  if (!draft.value) return
  const found = await check().catch(() => null)
  alarm.value = !found?.rule
  if (found?.rule)
    saveRule.mutate({ bank: props.bank.id, rule: found.rule }, { onSuccess: () => (open.value = false) })
}
</script>

<template>
  <FormDialog
    v-model:open="open"
    form-id="bank-rule-form"
    :title="t('bankRule.title')"
    :description="t('bankRule.description', { app: props.bank.name })"
    :submit-label="t(source ? 'bankRule.save' : 'bankRule.paste.next')"
    :pending="saveRule.isPending.value"
    overlay="bank-rule"
    with-cancel
    @submit="submit"
  >
    <template v-if="!source">
      <FormField for="bank-rule-title" :label="t('bankRule.part.title')" :hint="t('bankRule.paste.titleHint')">
        <Input id="bank-rule-title" v-model="title" autocomplete="off" />
      </FormField>
      <FormField for="bank-rule-text" :label="t('bankRule.part.text')" required :error="form.error('body')">
        <Textarea id="bank-rule-text" v-model="body" rows="4" :placeholder="t('bankRule.paste.example')" />
      </FormField>
    </template>
    <BankRuleForm v-else-if="draft" v-model="draft" :preview="preview" :alarm="alarm" />
    <p v-else-if="failed" class="text-sm text-destructive" role="alert">{{ t('bankRule.suggestFailed') }}</p>
    <Skeleton v-else class="h-64 w-full" />
  </FormDialog>
</template>
