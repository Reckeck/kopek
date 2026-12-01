<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Card } from '@/shared/ui/card'
import { Label } from '@/shared/ui/label'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group'

import TaxCardHead from '../TaxCardHead.vue'

/** «Что выгрузить» (board «Tax export»): one export at a time — its files are made after its preview. */
defineProps<{ kinds: TaxExportKind[] }>()
const picked = defineModel<TaxExportKind>({ required: true })
const { t } = useI18n()
</script>

<template>
  <Card flush class="overflow-hidden" data-tax-export-kinds data-tour="tax-export-kinds">
    <TaxCardHead :title="t('taxExport.what')" />
    <RadioGroup v-model="picked" class="gap-0 px-4">
      <Label
        v-for="kind in kinds"
        :key="kind"
        :for="`tax-export-${kind}`"
        class="flex min-h-13 cursor-pointer items-center justify-between gap-3 border-b border-border py-3 font-normal last:border-b-0"
        :data-tax-export-kind="kind"
      >
        <span class="grid min-w-0 gap-0.5">
          <span class="text-base font-medium">{{ t(`taxExport.kind.${kind}`) }}</span>
          <span class="text-sm text-muted-foreground">{{ t(`taxExport.kindHint.${kind}`) }}</span>
        </span>
        <RadioGroupItem :id="`tax-export-${kind}`" :value="kind" class="size-6" />
      </Label>
    </RadioGroup>
  </Card>
</template>
