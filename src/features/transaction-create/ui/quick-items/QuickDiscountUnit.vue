<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { currencySymbol } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'

/** The unit at the right edge of a discount: a tap switches between the currency and percent (item-discount). */
const props = defineProps<{ code: string }>()
const pct = defineModel<boolean>('pct', { required: true })
const { t } = useI18n()
const unit = computed(() => (pct.value ? '%' : currencySymbol(props.code) || props.code))
</script>

<template>
  <Button
    type="button"
    variant="ghost"
    size="sm"
    class="mr-1 shrink-0 tabular-nums text-muted-foreground"
    :aria-label="pct ? t('quickItems.discount.inAmount') : t('quickItems.discount.inPercent')"
    :aria-pressed="pct"
    data-quick-discount-unit
    @click="pct = !pct"
  >
    {{ unit }}
  </Button>
</template>
