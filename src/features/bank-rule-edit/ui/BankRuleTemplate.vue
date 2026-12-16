<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'

import { templateParts } from '../lib/marks'

/** A saved rule as the notification it reads, with the names of the marks in place of what changes. */
const props = defineProps<{ rule: BankRule }>()
const { t } = useI18n()
const lines = computed(() => [props.rule.title, props.rule.text].flatMap((line) => (line ? [templateParts(line)] : [])))
</script>

<template>
  <span class="grid gap-0.5 text-sm break-words text-muted-foreground" data-bank-rule-template>
    <span v-for="(line, index) in lines" :key="index">
      <template v-for="part in line" :key="part.from">
        <span v-if="part.field" class="rounded-sm bg-muted px-1 font-medium text-foreground">{{ t(`bankRule.field.${part.field}`) }}</span>
        <template v-else>{{ part.text }}</template>
      </template>
    </span>
  </span>
</template>
