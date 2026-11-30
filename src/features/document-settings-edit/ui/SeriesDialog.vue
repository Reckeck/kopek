<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { useFormValidation } from '@/shared/lib/form'
import { FormDialog } from '@/shared/ui/form-dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { SwitchRow } from '@/shared/ui/switch-row'

import { formatNumber, maskError, seriesOf, withSeries } from '../lib/series'
import { useSetDocumentSettings } from '../model/use-set-document-settings'

/**
 * «Нумерация» of one country series (T148, v35-q10, v36-q1): the masks of an invoice, an act and a contract with a
 * sample number under each, and «Отдельный счётчик у серии» instead of the kind's shared yearly counter.
 */
const open = defineModel<boolean>('open', { required: true })
const props = defineProps<{ seriesId: string; settings: DocumentSettings }>()
const { t } = useI18n()
const draft = ref<DocumentSeries>(seriesOf(props.settings, props.seriesId))
watch(open, (isOpen) => {
  if (isOpen) draft.value = { ...seriesOf(props.settings, props.seriesId) }
})
const MASKS = ['invoice_mask', 'act_mask', 'contract_mask'] as const
const year = new Date().getFullYear()
const form = useFormValidation(
  () => Object.fromEntries(MASKS.map((mask) => [mask, maskError(draft.value[mask]) ? t('documentSettings.maskNeedsN') : null])),
  { resetOn: open },
)
const save = useSetDocumentSettings()
const title = computed(() => t('documentSettings.seriesTitle', { pack: t(`documents.pack.${props.seriesId}`) }))
const submit = () => save.mutate(withSeries(props.settings, draft.value), { onSuccess: () => (open.value = false) })
</script>

<template>
  <FormDialog
    v-model:open="open"
    overlay="document-series"
    :title="title"
    size="sm"
    form-id="document-series-form"
    :submit-label="t('documents.save')"
    :pending="save.isPending.value"
    @submit="form.submit(submit, $event)"
  >
    <div class="grid gap-4" data-document-series-form>
      <FormField
        v-for="mask in MASKS"
        :key="mask"
        :for="`series-${mask}`"
        :label="t(`documentSettings.${mask}`)"
        required
        :error="form.error(mask)"
        :hint="t('documentSettings.sample', { number: formatNumber(draft[mask], year, 1) })"
      >
        <Input :id="`series-${mask}`" v-model="draft[mask]" :data-series-mask="mask" />
      </FormField>
      <SwitchRow
        id="series-own-counter"
        v-model="draft.own_counter"
        plain
        :label="t('documentSettings.ownCounter')"
        :hint="t('documentSettings.ownCounterHint')"
      />
    </div>
  </FormDialog>
</template>
