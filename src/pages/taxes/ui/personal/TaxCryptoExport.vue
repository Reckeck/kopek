<script setup lang="ts">
import { Download } from 'lucide-vue-next'

import { useSavePersonalTaxFile } from '@/features/tax-export'
import { Button } from '@/shared/ui/button'
import { ButtonRow } from '@/shared/ui/button-row'

/** «Сделать файлы» of the personal pack: the crypto trades table as CSV, XLSX or both in a ZIP. */
const props = defineProps<{ year: number }>()
const save = useSavePersonalTaxFile()
const FORMATS: { format: TaxFileFormat; label: string }[] = [
  { format: 'csv', label: 'CSV' },
  { format: 'xlsx', label: 'Excel' },
  { format: 'pack', label: 'ZIP' },
]
</script>

<template>
  <ButtonRow data-tax-crypto-export>
    <Button
      v-for="item in FORMATS"
      :key="item.format"
      type="button"
      variant="outline"
      :data-tax-crypto-save="item.format"
      @click="save.mutate({ year: props.year, format: item.format })"
    >
      <Download class="size-4" />
      {{ item.label }}
    </Button>
  </ButtonRow>
</template>
