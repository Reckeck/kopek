<script setup lang="ts">
import { ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { required, useFormValidation } from '@/shared/lib/form'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { SwitchRow } from '@/shared/ui/switch-row'

import { useSetDocumentSettings } from '../model/use-set-document-settings'

/**
 * «Подпись» (T148; owner 27.11, v36-q3, q9): «У меня есть печать» prints «М.П.» where the country uses stamps, the
 * signer's name, position and basis, and a second signatory in every pack.
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ settings: DocumentSettings }>()
const { t } = useI18n()
const draft = ref<SigningSettings>(structuredClone(props.settings.signing))
watch(open, (isOpen) => {
  if (isOpen) draft.value = structuredClone(props.settings.signing)
})
const form = useFormValidation(
  () => ({
    signer: required(draft.value.signer.full_name),
    second: draft.value.second_signer_on ? required(draft.value.second_signer.full_name) : null,
  }),
  { resetOn: open },
)
const save = useSetDocumentSettings()
const submit = () =>
  save.mutate({ ...props.settings, signing: draft.value }, { onSuccess: () => (open.value = false) })
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="document-signing"
    :title="t('documentSettings.signing')"
    size="sm"
    form-id="document-signing-form"
    :submit-label="t('documents.save')"
    :pending="save.isPending.value"
    @submit="form.submit(submit, $event)"
  >
    <div class="grid gap-4" data-document-signing-form>
      <SwitchRow id="signing-stamp" v-model="draft.stamp" plain :label="t('documentSettings.stamp')" :hint="t('documentSettings.stampHint')" />
      <FormField for="signing-name" :label="t('documentSettings.signerName')" required :error="form.error('signer')">
        <Input id="signing-name" v-model="draft.signer.full_name" data-signing-name />
      </FormField>
      <FormField for="signing-title" :label="t('documentSettings.signerTitle')">
        <Input id="signing-title" v-model="draft.signer.title" />
      </FormField>
      <FormField for="signing-basis" :label="t('documentSettings.signerBasis')">
        <Input id="signing-basis" v-model="draft.signer.basis" :placeholder="t('documentSettings.basisPlaceholder')" />
      </FormField>
      <SwitchRow id="signing-second" v-model="draft.second_signer_on" plain :label="t('documentSettings.secondSigner')" data-signing-second />
      <template v-if="draft.second_signer_on">
        <FormField for="signing-second-name" :label="t('documentSettings.signerName')" required :error="form.error('second')">
          <Input id="signing-second-name" v-model="draft.second_signer.full_name" data-signing-second-name />
        </FormField>
        <FormField for="signing-second-title" :label="t('documentSettings.signerTitle')">
          <Input id="signing-second-title" v-model="draft.second_signer.title" />
        </FormField>
      </template>
    </div>
  </FormDialog>
</template>
