<script setup lang="ts">
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { TemplatesDialog } from '@/features/operation-template-edit'
import { Button } from '@/shared/ui/button'

/** «Шаблоны операций ›» of a regular income (BQ11): the templates the quick add offers, managed from here too. */
const { t } = useI18n()
const open = ref(false)
</script>

<template>
  <Button type="button" variant="link" class="h-auto justify-start gap-1 px-0 text-sm" data-goal-templates @click="open = true">
    {{ t('templates.fromRegular') }}<ChevronRight class="size-4" aria-hidden="true" />
  </Button>
  <TemplatesDialog v-model:open="open" kind="income" />
</template>
