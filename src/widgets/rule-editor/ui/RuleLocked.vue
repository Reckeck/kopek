<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Card } from '@/shared/ui/card'

/** In place of the rows: a scheme bigger than one event and one action; «Изменить» opens the scheme. */
const { t } = useI18n()
</script>

<template>
  <Card flush>
    <p class="p-4 text-sm text-muted-foreground" data-rule-locked>{{ t('rule.lockedScheme') }}</p>
  </Card>
</template>
