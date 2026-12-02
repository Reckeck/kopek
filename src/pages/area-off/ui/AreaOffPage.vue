<script setup lang="ts">
import { computed, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Briefcase, Building2, SlidersHorizontal } from 'lucide-vue-next'
import { useRoute, useRouter } from 'vue-router'

import { type AreaId, areaIdOf, useAreas, useAreaSwitch } from '@/shared/lib/areas'
import { AreaExplain } from '@/shared/ui/area-explain'
import { Button } from '@/shared/ui/button'

/**
 * Where an address of a hidden area leads (spec app-levels D2, D6): the advanced level at the simple one, a module
 * switched off. What the area is, that its data is kept, and one button that turns it on; once it is on, back to
 * `?from=`. The crypto module has its own screen (`CryptoModulePage`).
 */
const { t } = useI18n()
const route = useRoute()
const router = useRouter()
const areas = useAreas()
const toggle = useAreaSwitch()

const ICONS: Record<AreaId, typeof Briefcase> = { advanced: SlidersHorizontal, business: Briefcase, property: Building2 }

const area = computed(() => areaIdOf(route.query.area))
const from = computed(() => (typeof route.query.from === 'string' && route.query.from.startsWith('/') ? route.query.from : null))
const on = computed(() => area.value !== null && areas.on.value[area.value])

watch(
  [area, on],
  ([named, shown]) => {
    if (named === null) void router.replace({ name: 'dashboard' })
    else if (shown) void router.replace(from.value ?? { name: 'dashboard' })
  },
  { immediate: true },
)
</script>

<template>
  <AreaExplain
    v-if="area"
    :icon="ICONS[area]"
    :known="areas.known.value"
    :title="t(`areaOff.${area}.title`)"
    :description="t(`areaOff.${area}.hint`)"
    :note="t('areaOff.kept')"
    data-area-off
    data-tour="area-off"
  >
    <Button :disabled="toggle.pending.value" data-area-off-action @click="toggle.turnOn(area)">
      {{ t(`areaOff.${area}.turnOn`) }}
    </Button>
  </AreaExplain>
</template>
