<script setup lang="ts">
import { useRouter } from 'vue-router'
import { useI18n } from 'vue-i18n'
import { ChevronRight, DatabaseZap, Plus, TriangleAlert } from 'lucide-vue-next'

import { sourceValueText, useDataSources } from '@/entities/data-source'
import { formatAsOf } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { IconBadge } from '@/shared/ui/icon-badge'
import { SectionState } from '@/shared/ui/section-state'

/**
 * «Источники»: the same look as «Шаблоны правил» (boards 1031874, 485144) — «Новый источник» in the
 * toolbar, then one card of rows: the name, «value · обновлено HH:MM · используется: …» and a
 * chevron to the source's page (`automation-source`, boards 1032831 and 478711), where it is
 * refreshed, confirmed or deleted.
 */
const { t } = useI18n()
const list = useDataSources()
const router = useRouter()
const openEditor = (id: string) => void router.push({ name: 'automation-source', params: { id } })

function uses(view: DataSourceView): string {
  const names = view.used_by.map((use) => {
    if (use.kind === 'inflation') return t('sources.useInflation', { currency: use.currency.toUpperCase() })
    if (use.kind === 'workflow') return use.name
    return use.kind === 'asset_price' ? use.asset_key : t('sources.uses.deposit')
  })
  return names.length ? names.join(', ') : t('sources.unused')
}

/** «6,35 · обновлено 09:00 · используется: ЖКХ»; a broken or waiting source says so first. */
function line(view: DataSourceView): string {
  const source = view.source
  const parts = [
    source.status === 'ok' ? null : t(`sources.status.${source.status}`),
    sourceValueText(source.last),
    source.checked_at ? t('sources.row.updated', { when: formatAsOf(source.checked_at) }) : t('sources.neverChecked'),
    t('sources.row.uses', { list: uses(view) }),
  ]
  return parts.filter(Boolean).join(' · ')
}
</script>

<template>
  <div class="grid gap-6" data-sources-page>
    <div class="flex flex-wrap items-center gap-2">
      <Button data-tour="source-new" data-source-new @click="openEditor('new')">
        <Plus class="size-5" />
        {{ t('sources.add') }}
      </Button>
    </div>
    <SectionState
      :loading="list.isPending.value"
      :error="list.error.value"
      :empty="!list.data.value?.length"
      :empty-title="t('sources.emptyTitle')"
      :empty-description="t('sources.emptyHint')"
      :empty-icon="DatabaseZap"
      :rows="3"
      @retry="list.refetch()"
    >
      <Card flush class="overflow-hidden">
        <ul>
          <li v-for="view in list.data.value" :key="view.source.id" class="border-b border-border last:border-b-0" :data-source="view.source.id">
            <Button
              variant="ghost"
              class="h-auto w-full justify-start gap-3 rounded-none px-4 py-3 text-left font-normal whitespace-normal"
              @click="openEditor(view.source.id)"
            >
              <IconBadge :icon="view.source.status === 'ok' ? DatabaseZap : TriangleAlert" size="md" />
              <span class="grid min-w-0 flex-1">
                <span class="text-base font-medium">{{ view.source.name }}</span>
                <span class="text-sm" :class="view.source.status === 'broken' ? 'text-destructive' : 'text-muted-foreground'">
                  {{ line(view) }}
                </span>
              </span>
              <ChevronRight class="size-5 shrink-0 text-muted-foreground" />
            </Button>
          </li>
        </ul>
      </Card>
    </SectionState>
  </div>
</template>
