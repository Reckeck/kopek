<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { FormDialog } from '@/shared/ui/form-dialog'

import type { SourceDraftState } from '../model/use-source-draft'
import UsesFields from './UsesFields.vue'

/** «Где используется» → «Изменить»: the currency's inflation, an asset's price, a deposit's rate. */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ state: SourceDraftState }>()
const { t } = useI18n()
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="source-uses"
    :title="t('sources.editor.uses')"
    form-id="source-uses-form"
    :submit-label="t('sources.editor.done')"
    @submit="open = false"
  >
    <UsesFields :state="props.state" />
  </FormDialog>
</template>
