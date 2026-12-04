<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Check, Minus } from 'lucide-vue-next'

import { useIsPhone } from '@/shared/lib/phone'
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/shared/ui/table'
import { Scroller } from '@/shared/ui/scroller'

/**
 * «Шаблоны стран» side by side (T148, design-misc-q3): paper, stamp, the signature line, languages and the currency of
 * each shipped pack, with the day its rules were last checked.
 */
const props = defineProps<{ packs: DocumentPack[] }>()
const { t } = useI18n()
const phone = useIsPhone()
const summary = (pack: DocumentPack) =>
  [
    pack.paper.toUpperCase(),
    pack.stamp ? t('documents.stamp') : null,
    t(`documentSettings.signatureLine.${pack.signature}`),
    pack.languages.join(' + '),
    pack.currency.toUpperCase(),
  ]
    .filter(Boolean)
    .join(' · ')
</script>

<template>
  <ul v-if="phone" class="divide-y divide-border px-4" data-pack-compare>
    <li v-for="pack in props.packs" :key="pack.id" class="grid gap-0.5 py-2.5" :data-pack-row="pack.id">
      <span class="font-medium">{{ t(`documents.pack.${pack.id}`) }}</span>
      <span class="text-sm text-muted-foreground">
        {{ summary(pack) }}
      </span>
    </li>
  </ul>
  <Scroller orientation="horizontal" v-else  data-pack-compare>
    <Table>
      <TableHeader>
        <TableRow>
          <TableHead>{{ t('documentSettings.pack') }}</TableHead>
          <TableHead>{{ t('documentSettings.paper') }}</TableHead>
          <TableHead>{{ t('documents.stamp') }}</TableHead>
          <TableHead>{{ t('documentSettings.signature') }}</TableHead>
          <TableHead>{{ t('documentSettings.languages') }}</TableHead>
          <TableHead>{{ t('documents.currency') }}</TableHead>
        </TableRow>
      </TableHeader>
      <TableBody>
        <TableRow v-for="pack in props.packs" :key="pack.id" :data-pack-row="pack.id">
          <TableCell class="font-medium">
            {{ t(`documents.pack.${pack.id}`) }}
            <span class="block text-xs text-muted-foreground">{{ t('documentSettings.checkedOn', { date: pack.checked_on }) }}</span>
          </TableCell>
          <TableCell>{{ pack.paper.toUpperCase() }}</TableCell>
          <TableCell>
            <Check v-if="pack.stamp" class="size-4" :aria-label="t('documentSettings.yes')" />
            <Minus v-else class="size-4 text-muted-foreground" :aria-label="t('documentSettings.no')" />
          </TableCell>
          <TableCell>{{ t(`documentSettings.signatureLine.${pack.signature}`) }}</TableCell>
          <TableCell>{{ pack.languages.join(' + ') }}</TableCell>
          <TableCell>{{ pack.currency.toUpperCase() }}</TableCell>
        </TableRow>
      </TableBody>
    </Table>
  </Scroller>
</template>
