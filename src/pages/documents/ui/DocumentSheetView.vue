<script setup lang="ts">
import { useI18n } from 'vue-i18n'

import { Money } from '@/entities/currency'
import { Card } from '@/shared/ui/card'

/**
 * The printed sheet in short (T145, boards «Invoice — preview»): number, parties, lines, total, the amount in words,
 * the signature lines with «М.П.» where the packs put it. The PDF draws the same sheet.
 */
const props = defineProps<{ doc: BusinessDocument; sheet: DocumentSheet }>()
const { t } = useI18n()
</script>

<template>
  <Card class="grid gap-3 p-4 text-sm" data-document-sheet>
    <p class="text-base font-semibold" data-document-sheet-title>
      {{ t(`documents.kind.${props.doc.kind}`) }} {{ props.doc.issue?.number ?? t('documents.draft') }} · {{ props.doc.date }}
    </p>
    <div v-if="props.doc.issue" class="grid grid-cols-2 gap-3">
      <div class="grid gap-0.5">
        <span class="text-muted-foreground">{{ t('documents.issuer') }}</span>
        <span class="font-medium">{{ props.doc.issue.issuer.name || '—' }}</span>
      </div>
      <div class="grid gap-0.5">
        <span class="text-muted-foreground">{{ t('documents.client') }}</span>
        <span class="font-medium">{{ props.doc.issue.client.name || '—' }}</span>
      </div>
    </div>
    <ul class="divide-y divide-border">
      <li v-for="(line, index) in props.doc.lines" :key="index" class="flex justify-between gap-3 py-1.5">
        <span class="min-w-0 truncate">{{ line.title }}</span>
        <Money :amount="Number(line.quantity) * Number(line.price)" :currency="props.doc.currency" />
      </li>
    </ul>
    <div class="flex justify-between font-semibold">
      <span>{{ t('documents.total') }}</span>
      <Money :amount="props.sheet.total" :currency="props.doc.currency" />
    </div>
    <p v-for="words in props.sheet.words" :key="words" class="text-muted-foreground" data-document-words>{{ words }}</p>
    <p v-if="props.sheet.signers.length" class="text-muted-foreground" data-document-signers>
      {{ props.sheet.signers.map((signer) => signer.short_name || '____').join(' · ') }}
      <template v-if="props.sheet.issuer_stamp"> · {{ t('documents.stamp') }}</template>
    </p>
  </Card>
</template>
