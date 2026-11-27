<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { ChevronRight } from 'lucide-vue-next'

import { categoryLabel } from '@/shared/lib/categories'
import { categoryIcon } from '@/shared/lib/category-icons'
import { required, useFormValidation } from '@/shared/lib/form'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { FormField } from '@/shared/ui/form-field'
import { Input } from '@/shared/ui/input'
import { OptionPicker } from '@/shared/ui/option-picker'
import { SwitchRow } from '@/shared/ui/switch-row'

import { draftOf, formOf, type CategoryForm } from '../lib/category-draft'
import { useCategoryMutations } from '../model/use-category-mutations'

/**
 * «Изменить категорию» (boards 525360 phone, 1000421 desktop), also the new one («Траты / Доходы › Добавить»): the
 * icon, the name, the kind of a spending one, whether it is a must or passive income, and its rules — the row leads to
 * the «Правила» tab (`rules`). `group` is the kind a new category starts with.
 */
const props = defineProps<{ category: Category | null; group: CategoryGroup; rules?: string }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ rules: [] }>()
const { t } = useI18n()
const { create, update } = useCategoryMutations()

const form = ref<CategoryForm>(formOf(null, '', props.group))
const label = computed(() => (props.category ? categoryLabel(props.category, t) : ''))
watch(open, (isOpen) => {
  if (isOpen) form.value = formOf(props.category, label.value, props.group)
})
const income = computed(() => form.value.group === 'income')
const kinds = computed(() =>
  (['daily', 'fixed', 'savings'] as const).map((group) => ({ value: group, label: t(`categoriesScreen.kind.${group}`), hint: t(`categoriesScreen.kindHint.${group}`) })),
)
const kind = computed({ get: () => form.value.group, set: (value: string) => (form.value.group = value as CategoryGroup) })
const icon = computed(() => categoryIcon(props.category?.key ?? ''))

const validation = useFormValidation(() => ({ name: required(form.value.name) }), { resetOn: open })
const pending = computed(() => create.isPending.value || update.isPending.value)
const close = () => (open.value = false)
function save() {
  const draft = draftOf(form.value, props.category, label.value)
  if (props.category) update.mutate({ draft: { ...draft, key: props.category.key }, before: props.category }, { onSuccess: close })
  else create.mutate(draft, { onSuccess: close })
}
const title = computed(() =>
  props.category ? label.value || t('categoriesScreen.edit.title') : t(income.value ? 'categoriesScreen.edit.newIncome' : 'categoriesScreen.edit.newSpend'),
)
</script>

<template>
  <Dialog v-model:open="open" :title="title" size="sheet" plain bare-footer overlay="category-edit">
    <form id="category-edit" class="grid gap-4" novalidate @submit.prevent="validation.submit(save, $event)">
      <div class="flex items-center gap-3" data-category-edit-icon>
        <span class="grid size-13 shrink-0 place-items-center rounded-full bg-muted text-muted-foreground [&_svg]:size-6">
          <component :is="icon" aria-hidden="true" />
        </span>
        <span class="grid min-w-0">
          <span class="text-sm font-medium">{{ t('categoriesScreen.edit.icon') }}</span>
          <span class="text-xs text-muted-foreground">{{ t('categoriesScreen.edit.iconHint') }}</span>
        </span>
      </div>
      <FormField for="category-edit-name" :label="t('categoriesScreen.edit.name')" required :error="validation.error('name')">
        <Input id="category-edit-name" v-model="form.name" :placeholder="t('categoriesScreen.edit.namePlaceholder')" />
      </FormField>
      <div class="grid [&>*]:border-b [&>*]:border-border">
        <OptionPicker
          v-if="!income"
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
      <Button type="button" variant="ghost" class="h-11 px-5" @click="open = false">{{ t('actions.cancel') }}</Button>
    </template>
  </Dialog>
</template>
