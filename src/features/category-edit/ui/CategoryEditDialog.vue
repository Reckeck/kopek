<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { Money } from '@/entities/currency'
import {
  type CustomRule,
  PeriodRulePicker,
  type RuleChoice,
  choiceOf,
  ruleChange,
  ruleOf,
} from '@/entities/operation-period'
import { useCategories } from '@/shared/api/queries'
import { categoryLabel } from '@/shared/lib/categories'
import { categoryIcon } from '@/shared/lib/category-icons'
import { glyph } from '@/shared/lib/category-look'
import { required, useFormValidation } from '@/shared/lib/form'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { OptionPicker } from '@/shared/ui/option-picker'
import { SwitchRow } from '@/shared/ui/switch-row'

import { draftOf, formOf, type CategoryForm } from '../lib/category-draft'
import { type CategoryLookDraft, lookOf, lookSummary, sameLook } from '../lib/category-look-draft'
import { parentCandidates } from '../lib/category-parent'
import { useCategoryMutations } from '../model/use-category-mutations'
import CategoryIconDialog from './icon-dialog/CategoryIconDialog.vue'

/**
 * «Изменить категорию» (boards 525360 phone, 1000421 desktop), also the new one («Траты / Доходы › Добавить»): the
 * icon, the name, the kind of a spending one, whether it is a must or passive income, and its rules — the row leads to
 * the «Правила» tab (`rules`). `group` is the kind a new category starts with. «Внутри категории» (boards 522956 /
 * 999562) adds «Свой лимит» (the limit editor opens on `limit`) to an existing subcategory; its «Правила» row leads to a rule
 * of it (the page decides). «Внутри категории» puts it under a top-level category of its side — a subcategory takes the parent's kind, so the kind row steps
 * aside; `parent` is where a new one starts («Добавить подкатегорию»).
 */
const props = defineProps<{
  category: Category | null
  group: CategoryGroup
  rules?: string
  parent?: string | null
  /** The subcategory's own limit, when it has one. */
  limit?: Budget | null
}>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ rules: []; limit: [] }>()
const { t } = useI18n()
const { create, update } = useCategoryMutations()
const categories = useCategories()

const form = ref<CategoryForm>(formOf(null, '', props.group))
/** The parent's key; `''` is the top level (the picker's first row). */
const parentKey = ref('')
const label = computed(() => (props.category ? categoryLabel(props.category, t) : ''))
watch(open, (isOpen) => {
  if (!isOpen) return
  form.value = formOf(props.category, label.value, props.group)
  parentKey.value = (props.category ? props.category.parent : props.parent) ?? ''
  look.value = lookOf(props.category)
  ;({ choice: ruleChoice.value, custom: ruleCustom.value } = choiceOf(props.category?.period_rule))
})
/** The icon and colour the user picked in «Значок категории»; saved together with the rest. */
const look = ref<CategoryLookDraft>(lookOf(props.category))
const iconOpen = ref(false)
/** «Период по умолчанию» (B3): what a new operation in the category is «for». */
const ruleChoice = ref<RuleChoice>(choiceOf(props.category?.period_rule).choice)
const ruleCustom = ref<CustomRule>(choiceOf(props.category?.period_rule).custom)
const parents = computed(() => parentCandidates(categories.data.value, props.category, props.group))
const parentCategory = computed(() => parents.value.find((entry) => entry.key === parentKey.value) ?? null)
// A subcategory has its parent's kind.
watch(parentCategory, (picked) => {
  if (picked) form.value.group = picked.group
})
const parentOptions = computed(() => [
  { value: '', label: t('subcatScreen.edit.top'), hint: t('subcatScreen.edit.topHint') },
  ...parents.value.map((entry) => ({ value: entry.key, label: categoryLabel(entry, t), icon: categoryIcon(entry.key) })),
])
const income = computed(() => form.value.group === 'income')
/** Only an existing spending subcategory has its own limit (board 525360). */
const ownLimit = computed(() => Boolean(props.category?.parent) && !income.value)
const kinds = computed(() =>
  (['daily', 'fixed', 'savings'] as const).map((group) => ({ value: group, label: t(`categoriesScreen.kind.${group}`), hint: t(`categoriesScreen.kindHint.${group}`) })),
)
const kind = computed({ get: () => form.value.group, set: (value: string) => (form.value.group = value as CategoryGroup) })
const builtIn = computed(() => categoryIcon(props.category?.key ?? '', parentCategory.value?.key))
const icon = computed(() => (look.value.icon || look.value.color ? glyph(look.value.icon, look.value.color, builtIn.value) : builtIn.value))
/** A subcategory wears its parent's icon until it has its own (board 522956: «как у «Продукты»»). */
const iconHint = computed(() =>
  lookSummary(look.value, t)
    ?? (parentCategory.value
      ? t('subcatScreen.edit.iconLikeParent', { name: categoryLabel(parentCategory.value, t) })
      : t('categoriesScreen.edit.iconHint')),
)

const validation = useFormValidation(() => ({ name: required(form.value.name) }), { resetOn: open })
const pending = computed(() => create.isPending.value || update.isPending.value)
const close = () => (open.value = false)
function save() {
  const rule = ruleOf(ruleChoice.value, ruleCustom.value)
  const draft = { ...draftOf(form.value, props.category, label.value), ...ruleChange(props.category?.period_rule, rule) }
  const to = parentKey.value || null
  // The look is sent only when it changed, so an edit that left it alone never touches it.
  const picked = sameLook(look.value, lookOf(props.category)) ? undefined : look.value
  if (props.category) update.mutate({ draft: { ...draft, key: props.category.key }, before: props.category, parent: to, look: picked }, { onSuccess: close })
  else create.mutate({ ...draft, parent: to, look: picked }, { onSuccess: close })
}
const title = computed(() => {
  if (props.category) return label.value || t('categoriesScreen.edit.title')
  if (parentCategory.value) return t('subcatScreen.edit.newChild')
  return t(income.value ? 'categoriesScreen.edit.newIncome' : 'categoriesScreen.edit.newSpend')
})
</script>

<template>
  <Dialog v-model:open="open" :title="title" size="sheet" plain overlay="category-edit">
    <form id="category-edit" class="grid gap-4" novalidate @submit.prevent="validation.submit(save, $event)">
      <Button
        type="button"
        variant="ghost"
        class="h-auto min-h-16 justify-start gap-3 rounded-xl px-0 py-1 text-left font-normal hover:bg-transparent"
        data-category-edit-icon
        @click="iconOpen = true"
      >
        <span class="grid size-13 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground [&_svg]:size-6">
          <component :is="icon" aria-hidden="true" />
        </span>
        <span class="grid min-w-0 flex-1">
          <span class="text-sm font-medium">{{ t('categoriesScreen.edit.icon') }}</span>
          <span class="text-xs text-muted-foreground">{{ iconHint }}</span>
        </span>
        <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
      </Button>
      <FormField for="category-edit-name" :label="t('categoriesScreen.edit.name')" required :error="validation.error('name')">
        <Input id="category-edit-name" v-model="form.name" :placeholder="t('categoriesScreen.edit.namePlaceholder')" />
      </FormField>
      <div class="grid [&>*]:border-b [&>*]:border-border">
        <OptionPicker
          v-if="parentOptions.length > 1"
          v-model="parentKey"
          variant="row"
          :label="t('subcatScreen.edit.parent')"
          :title="t('subcatScreen.edit.parent')"
          :options="parentOptions"
          data-category-edit-parent
        />
        <p v-if="parentOptions.length > 1" class="border-b-0! py-2 text-xs text-muted-foreground">{{ t('subcatScreen.edit.parentHint') }}</p>
        <OptionPicker
          v-if="!income && !parentCategory"
          v-model="kind"
          variant="row"
          :label="t('categoriesScreen.edit.kind')"
          :title="t('categoriesScreen.edit.kind')"
          :options="kinds"
        />
        <SwitchRow
          v-if="form.group === 'daily'"
          id="category-edit-essential"
          v-model="form.essential"
          plain
          class="py-2"
          :label="t('categoriesScreen.edit.essential')"
          :hint="t('categoriesScreen.edit.essentialHint')"
        />
        <SwitchRow
          v-if="income"
          id="category-edit-passive"
          v-model="form.passive"
          plain
          class="py-2"
          :label="t('categoriesScreen.edit.passive')"
          :hint="t('categoriesScreen.edit.passiveHint')"
        />
        <PeriodRulePicker v-model:choice="ruleChoice" v-model:custom="ruleCustom" class="border-b-0!" />
        <Button
          v-if="ownLimit"
          type="button"
          variant="ghost"
          class="h-auto min-h-11 justify-between gap-3 rounded-none px-0 py-3 text-sm font-normal hover:bg-transparent"
          data-category-edit-limit
          @click="emit('limit')"
        >
          <span class="text-muted-foreground">{{ t('subcatScreen.edit.limit') }}</span>
          <span class="flex min-w-0 items-center gap-2">
            <span class="truncate font-medium">
              <Money v-if="props.limit" :amount="props.limit.limit" :currency="props.limit.currency" :decimals="0" :convert="false" />
              <template v-else>{{ t('subcatScreen.edit.noLimit') }}</template>
            </span>
            <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
          </span>
        </Button>
        <Button
          v-if="props.category"
          type="button"
          variant="ghost"
          class="h-auto min-h-11 justify-between gap-3 rounded-none px-0 py-3 text-sm font-normal hover:bg-transparent"
          data-category-edit-rules
          @click="emit('rules')"
        >
          <span class="text-muted-foreground">{{ t('categoriesScreen.edit.rules') }}</span>
          <span class="flex min-w-0 items-center gap-2">
            <span class="truncate font-medium">{{ props.rules || t('categoriesScreen.edit.noRules') }}</span>
            <ChevronRight class="size-4.5 shrink-0 text-muted-foreground" />
          </span>
        </Button>
      </div>
    </form>
    <template #footer>
      <Button type="submit" form="category-edit" class="h-11 flex-1" :disabled="pending" :loading="pending">{{ t('actions.save') }}</Button>
      <Button type="button" variant="outline" class="h-11 px-5" @click="open = false">{{ t('actions.cancel') }}</Button>
    </template>
    <CategoryIconDialog
      v-model:open="iconOpen"
      :category-key="props.category?.key ?? ''"
      :parent="parentCategory?.key"
      :name="form.name.trim() || label || t('categoriesScreen.edit.namePlaceholder')"
      :look="look"
      @done="(picked) => (look = picked)"
    />
  </Dialog>
</template>
