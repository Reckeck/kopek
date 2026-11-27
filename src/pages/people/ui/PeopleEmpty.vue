<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Users } from 'lucide-vue-next'

import { openQuickAdd } from '@/shared/lib/quick-add'
import { Button } from '@/shared/ui/button'
import { EmptyState } from '@/shared/ui/empty-state'

/** «Никто никому не должен» (boards 400844, 1047755): no debt either way; «Разделить расход» starts a spending. */
const { t } = useI18n()
</script>

<template>
  <EmptyState
    class="mt-24 border-transparent bg-transparent"
    :icon="Users"
    :title="t('peopleScreen.empty.title')"
    :description="t('peopleScreen.empty.description')"
    data-people-empty
  >
    <Button variant="outline" data-people-split @click="openQuickAdd({ kind: 'payment' })">{{ t('peopleScreen.split') }}</Button>
  </EmptyState>
</template>
