<script setup lang="ts">
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'
import { RouterLink, useRoute } from 'vue-router'

import { entityLocation } from '@/shared/lib/entity-link'
import { Button } from '@/shared/ui/button'
import { Card } from '@/shared/ui/card'
import { interactiveVariants } from '@/shared/ui/interactive'
import { ListRow } from '@/shared/ui/list-row'

import { countKey, leftOutGroups, type LeftOutGroup, type LeftOutKind } from '../../lib/personal-inflation'
import BudgetCardHeader from '../BudgetCardHeader.vue'

/** The products «Моя инфляция» leaves out, by the reason, each reason with what to do about it; a row opens the product. Without
 * a figure the ones with prices are not left out: they wait for the others. */
const props = defineProps<{ rows: PersonalInflationLeftOut[]; figure: boolean }>()
const { t, locale } = useI18n()
const route = useRoute()
/** Rows of a reason until «Показать ещё». */
const ROWS = 5
const unfolded = ref<LeftOutKind[]>([])
const groups = computed(() =>
  leftOutGroups(props.rows).map((group) => ({
    ...group,
    shown: unfolded.value.includes(group.kind) ? group.rows : group.rows.slice(0, ROWS),
  })),
)
const reasonKey = (kind: LeftOutKind) =>
  `personalInflation.reason.${kind === 'outside_run' && !props.figure ? 'waiting' : kind}`
const unfold = (group: LeftOutGroup) => unfolded.value.push(group.kind)
const linesOf = (row: PersonalInflationLeftOut) =>
  t(countKey(`personalInflation.leftOut.${row.counted ? 'skipped' : 'lines'}`, row.lines, locale.value), { count: row.lines })
</script>

<template>
  <Card flush class="overflow-hidden" data-personal-left-out>
    <BudgetCardHeader :title="t(props.figure ? 'personalInflation.leftOut.title' : 'personalInflation.leftOut.titleNoFigure')" />
    <div class="divide-y divide-border">
      <section v-for="group in groups" :key="group.kind" class="py-2" :data-personal-reason="group.kind">
        <div class="grid gap-0.5 px-4 py-1">
          <h4 class="text-sm font-medium">{{ t(`${reasonKey(group.kind)}.title`) }}</h4>
          <p class="text-xs text-muted-foreground">{{ t(`${reasonKey(group.kind)}.fix`) }}</p>
        </div>
        <RouterLink
          v-for="row in group.shown"
          :key="row.product_id"
          :to="entityLocation({ kind: 'product', id: row.product_id }, route.query)"
          class="flex items-center gap-2 px-4"
          :class="interactiveVariants({ kind: 'row' })"
          data-personal-left-row
        >
          <ListRow class="min-w-0 flex-1" size="compact" :title="row.name" :subtitle="linesOf(row)" wrap-subtitle />
          <ChevronRight class="size-4 shrink-0 text-muted-foreground" aria-hidden="true" />
        </RouterLink>
        <Button v-if="group.shown.length < group.rows.length" variant="ghost" class="mx-2" @click="unfold(group)">
          {{ t('ui.showMore', { count: group.rows.length - group.shown.length }) }}
        </Button>
      </section>
    </div>
  </Card>
</template>
