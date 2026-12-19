<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Card } from '@/shared/ui/card'
import { ChoiceCard, ChoiceCards } from '@/shared/ui/choice-card'

import TaxCardHead from '../TaxCardHead.vue'

/** «Что выгрузить» (board «Tax export»): one export at a time — its files are made after its preview. */
const props = defineProps<{ kinds: TaxExportKind[] }>()
const picked = defineModel<TaxExportKind>({ required: true })

function pick(value: string | null) {
  const kind = props.kinds.find((entry) => entry === value)
  if (kind) picked.value = kind
}
const { t } = useI18n()
</script>

<template>
  <Card flush class="overflow-hidden" data-tax-export-kinds data-tour="tax-export-kinds">
    <TaxCardHead :title="t('taxExport.what')" />
    <ChoiceCards :model-value="picked" stacked class="p-4" :label="t('taxExport.what')" @update:model-value="pick">
      <ChoiceCard
        v-for="kind in kinds"
        :id="`tax-export-${kind}`"
        :key="kind"
        :value="kind"
        variant="option"
        :title="t(`taxExport.kind.${kind}`)"
        :description="t(`taxExport.kindHint.${kind}`)"
        :data-tax-export-kind="kind"
      />
    </ChoiceCards>
  </Card>
</template>
