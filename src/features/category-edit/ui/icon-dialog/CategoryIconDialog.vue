<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'

import { categoryIcon } from '@/shared/lib/category-icons'
import { glyph } from '@/shared/lib/category-look'
import { lucideByName } from '@/shared/lib/category-icon-set'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { Tabs } from '@/shared/ui/tabs'

import { type CategoryLookDraft, cleanSymbol } from '../../lib/category-look-draft'
import ColorRow from './ColorRow.vue'
import EmojiTab from './EmojiTab.vue'
import IconTab from './IconTab.vue'
import SymbolTab from './SymbolTab.vue'

/**
 * «Значок категории» (boards 1000646 icon, 1000936 emoji, 1001245 symbol): three tabs, the colour of the circle, a
 * preview of the circle and of the list row it will sit in, «Готово» (hands the look back; the editor saves it) and
 * «Сбросить» (back to the built-in icon and grey). «Фото» and one's own icons are not here: the core stores no
 * pictures.
 */
const props = defineProps<{
  /** The category's key, or `''` for a new one: its built-in icon is what «Сбросить» returns to. */
  categoryKey: string
  parent?: string | null
  name: string
  look: CategoryLookDraft
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ done: [look: CategoryLookDraft] }>()
const { t } = useI18n()

type Tab = 'icon' | 'emoji' | 'symbol'
const tab = ref<Tab>('icon')
const icon = ref<CategoryIcon | undefined>()
const color = ref<string | undefined>()
const symbol = ref('')
watch(open, (isOpen) => {
  if (!isOpen) return
  icon.value = props.look.icon
  color.value = props.look.color
  tab.value = props.look.icon && props.look.icon.kind !== 'lucide' ? props.look.icon.kind : 'icon'
  symbol.value = props.look.icon?.kind === 'symbol' ? props.look.icon.value : ''
})
const tabs = computed(() => (['icon', 'emoji', 'symbol'] as const).map((value) => ({ value, label: t(`categoryIcon.tabs.${value}`) })))
function switchTab(value: string) {
  tab.value = value as Tab
  // A symbol is a text field: the tab shows what was typed, and typing sets it.
  if (value === 'symbol') icon.value = symbol.value ? { kind: 'symbol', value: symbol.value } : icon.value
}
watch(symbol, (typed) => {
  if (tab.value === 'symbol') icon.value = typed ? { kind: 'symbol', value: cleanSymbol(typed) } : undefined
})

const builtIn = computed(() => categoryIcon(props.categoryKey, props.parent))
const wornBy = computed(() => (icon.value || color.value ? glyph(icon.value, color.value, builtIn.value) : builtIn.value))
const caption = computed(() => {
  const value = icon.value
  if (!value) return props.parent ? t('subcatScreen.edit.iconLikeParent', { name: props.name }) : t('categoriesScreen.edit.iconHint')
  if (value.kind === 'emoji') return t('categoryIcon.caption.emoji', { value: value.value })
  if (value.kind === 'symbol') return t('categoryIcon.caption.symbol', { value: value.value })
  return t('categoryIcon.caption.icon', { name: (t(`categoryIcon.name.${value.value}`).split(',')[0] ?? value.value).trim() })
})
const pickedIcon = computed(() => (icon.value?.kind === 'lucide' && lucideByName(icon.value.value) ? icon.value.value : null))
const pickedEmoji = computed(() => (icon.value?.kind === 'emoji' ? icon.value.value : null))
const done = () => {
  emit('done', { icon: icon.value, color: color.value })
  open.value = false
}
const reset = () => {
  icon.value = undefined
  color.value = undefined
  symbol.value = ''
}
</script>

<template>
  <Dialog v-model:open="open" :title="t('categoryIcon.title')" size="sheet" plain bare-footer overlay="category-icon">
    <div class="grid gap-4" data-category-icon-dialog>
      <Tabs :model-value="tab" :tabs="tabs" fill @update:model-value="switchTab" />
      <div class="grid justify-items-center gap-1.5" data-category-icon-preview>
        <span class="grid size-18 place-items-center rounded-full bg-muted text-muted-foreground [&_svg]:size-8">
          <component :is="wornBy" class="size-full" aria-hidden="true" />
        </span>
        <span class="text-xs text-muted-foreground">{{ caption }}</span>
      </div>
      <IconTab v-if="tab === 'icon'" :picked="pickedIcon" @pick="(name) => (icon = { kind: 'lucide', value: name })" />
      <EmojiTab v-else-if="tab === 'emoji'" :picked="pickedEmoji" @pick="(emoji) => (icon = { kind: 'emoji', value: emoji })" />
      <SymbolTab v-else v-model="symbol" />
      <!-- An emoji brings its own colours: the board has no background row on its tab. -->
      <ColorRow v-if="tab !== 'emoji'" v-model="color" />
      <div class="grid gap-1.5 rounded-xl border border-border px-3 py-2.5" data-category-icon-row>
        <span class="text-xs text-muted-foreground">{{ t('categoryIcon.preview') }}</span>
        <span class="flex items-center gap-3">
          <span class="grid size-9 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground [&_svg]:size-5">
            <component :is="wornBy" aria-hidden="true" />
          </span>
          <span class="min-w-0 truncate font-medium">{{ props.name }}</span>
        </span>
      </div>
    </div>
    <template #footer>
      <Button type="button" class="h-11 flex-1" data-category-icon-done @click="done">{{ t('categoryIcon.done') }}</Button>
      <Button type="button" variant="outline" class="h-11 px-5" data-category-icon-reset @click="reset">{{ t('categoryIcon.reset') }}</Button>
    </template>
  </Dialog>
</template>
