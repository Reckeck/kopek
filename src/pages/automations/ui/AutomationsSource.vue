<script setup lang="ts">
import { computed } from 'vue'
import { useRoute, useRouter } from 'vue-router'

import { useDataSources } from '@/entities/data-source'
import { SourceEditor } from '@/features/data-source-edit'
import { Skeleton } from '@/shared/ui/skeleton'

/** «Источник данных» (boards 1032831, 478711): one source opened from «Источники»; `/automations/sources/new` is a new one. */
const route = useRoute()
const router = useRouter()
const sources = useDataSources()
const id = computed(() => String(route.params.id ?? 'new'))
const view = computed(() => (id.value === 'new' ? null : (sources.data.value?.find((item) => item.source.id === id.value) ?? null)))
const loading = computed(() => id.value !== 'new' && !view.value && sources.isPending.value)
const saved = (saved: DataSourceView) =>
  void router.replace({ name: 'automation-source', params: { id: saved.source.id } })
</script>

<template>
  <Skeleton v-if="loading" class="h-64 w-full rounded-xl" />
  <SourceEditor v-else :view="view" @saved="saved" @removed="router.replace({ name: 'settings', query: { section: 'sources' } })" />
</template>
