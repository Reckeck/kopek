<script setup lang="ts">
import { Link2 } from 'lucide-vue-next'
import { useI18n } from 'vue-i18n'

import { Button } from '@/shared/ui/button'

/** «Привязать прошлые платежи (N)»: shown while N past payments of the rent still name no company; one tap links them all. */
const props = defineProps<{ count: number; pending: boolean }>()
const emit = defineEmits<{ relink: [] }>()
const { t } = useI18n()
</script>

<template>
  <Button v-if="props.count > 0" type="button" variant="outline" class="h-11 justify-start gap-2" :loading="props.pending" data-rent-relink @click="emit('relink')">
    <Link2 class="size-4" />{{ t('rentContract.relink', { count: props.count }) }}
  </Button>
</template>
