<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { Plus } from 'lucide-vue-next'

import type { CategoryNode } from '@/entities/category'
import { categoryLabel } from '@/shared/lib/categories'
import { categoryIcon } from '@/shared/lib/category-icons'
import { pluralForm } from '@/shared/lib/format'
import { Button } from '@/shared/ui/button'
import { Scroller } from '@/shared/ui/scroller'

/**
 * «Подкатегории» of a category's panel (board 523587): each subcategory with its line (its rules), opening it, then
 * «Добавить подкатегорию».
 */
const props = defineProps<{ nodes: CategoryNode[]; archived?: boolean }>()
const emit = defineEmits<{ open: [key: string]; add: [] }>()
const { t, locale } = useI18n()
const line = (node: CategoryNode) =>
  node.category.archived
    ? t('categoryTree.sub.archived')
    : node.rules
      ? t(`categoryTree.sub.rules.${pluralForm(node.rules, locale.value)}`, { count: node.rules })
      : ''
</script>

<template>
  <section class="grid gap-1" data-category-children-list>
    <h3 class="text-xs font-medium text-muted-foreground">{{ t('subcatScreen.children') }}</h3>
    <p v-if="!props.nodes.length" class="py-1 text-sm text-muted-foreground">{{ t('subcatScreen.noChildren') }}</p>
    <Scroller class="-mx-2 grid max-h-[40dvh] gap-1 overscroll-contain px-2" data-category-children-scroll>
      <Button
        v-for="node in props.nodes"
        :key="node.category.key"
        variant="ghost"
        size="block"
        class="min-h-11 gap-3"
        :data-category-child="node.category.key"
        @click="emit('open', node.category.key)"
      >
        <span class="grid size-7 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground [&_svg]:size-3.5">
          <component :is="categoryIcon(node.category.key, node.category.parent)" aria-hidden="true" />
        </span>
        <span class="grid min-w-0 flex-1">
          <span class="truncate text-sm font-medium" :class="node.category.archived && 'text-muted-foreground'">{{ categoryLabel(node.category, t) }}</span>
          <span v-if="line(node)" class="truncate text-xs text-muted-foreground">{{ line(node) }}</span>
        </span>
      </Button>
    </Scroller>
    <Button v-if="!props.archived" variant="outline" class="mt-1 justify-self-start gap-1.5" data-category-child-add @click="emit('add')">
      <Plus class="size-4" />{{ t('subcatScreen.addChild') }}
    </Button>
  </section>
</template>
