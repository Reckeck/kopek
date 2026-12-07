<script setup lang="ts">
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { Trash2 } from 'lucide-vue-next'

import { CategorySelect } from '@/entities/category'
import { parseError } from '@/shared/api/ipc'
import { useCategories } from '@/shared/api/queries'
import { categoryLabel, categoryOptions } from '@/shared/lib/categories'
import { formatList, pluralForm } from '@/shared/lib/format'
import { required, useFormValidation } from '@/shared/lib/form'
import { Button } from '@/shared/ui/button'
import { Dialog } from '@/shared/ui/dialog'
import { Label } from '@/shared/ui/label'
import { RadioGroup, RadioGroupItem } from '@/shared/ui/radio-group'

import { useCategoryMutations } from '../model/use-category-mutations'
import { useCategoryOperations } from '../model/use-category-uses'

/**
 * The delete question (boards 523394 / 1000026, owner 27.11). An unused category just goes. A used one asks where
 * its operations (and rules, limits) move — «Перенести операции в» with the category picker; «Удалить» stays active and
 * without a target shows the message under the picker (rule 13, owner 27.11). A parent also asks what happens to its subcategories: lift them up or merge them into it; with
 * «lift» its own operations are asked for the same way. The toast offers «Отменить».
 */
const props = defineProps<{ category: Category | null; ruleCount: number }>()
const open = defineModel<boolean>('open', { required: true })
const emit = defineEmits<{ deleted: [key: string] }>()

const { t, locale } = useI18n()
const categories = useCategories()
const { remove } = useCategoryMutations()

const key = computed(() => props.category?.key ?? null)
const operations = useCategoryOperations(key, open)
const kids = computed(() => (categories.data.value ?? []).filter((entry) => entry.parent === key.value))
const kidNames = computed(() => formatList(kids.value.map((kid) => categoryLabel(kid, t))))
const name = computed(() => (props.category ? categoryLabel(props.category, t) : ''))

const way = ref<'lift' | 'merge'>('lift')
const target = ref('')
/** The core said something else uses it (a limit, a utility line): ask for a target after all. */
const forced = ref(false)
watch(open, (isOpen) => {
  if (!isOpen) return
  way.value = 'lift'
  target.value = ''
  forced.value = false
})

const hasKids = computed(() => kids.value.length > 0)
const used = computed(() => (operations.value ?? 0) > 0 || props.ruleCount > 0 || forced.value)
const needsTarget = computed(() => used.value && (!hasKids.value || way.value === 'lift'))
const form = useFormValidation(() => ({ target: needsTarget.value ? required(target.value, 'pick') : null }), { resetOn: open })

/** The same side — spending kinds together, income apart — and never the category itself. */
const options = computed(() => {
  const own = props.category?.group
  const groups: CategoryGroup[] = own === 'income' ? ['income'] : ['daily', 'fixed', 'savings']
  return categoryOptions(categories.data.value, t, groups).filter((option) => option.value !== key.value)
})
const targetName = computed(() => options.value.find((option) => option.value === target.value)?.label ?? '')

const lead = computed(() => {
  const count = operations.value ?? 0
  if (hasKids.value) return t('categoriesScreen.delete.leadKids', { names: kidNames.value })
  if (count > 0) return t(`categoriesScreen.delete.leadUsed.${pluralForm(count, locale.value)}`, { count })
  if (used.value) return t('categoriesScreen.delete.leadRules')
  return t('categoriesScreen.delete.leadUnused')
})
const targetLabel = computed(() =>
  hasKids.value ? t('categoriesScreen.delete.targetOwn', { name: name.value }) : t('categoriesScreen.delete.target'),
)
const ways = computed(() => [
  { value: 'lift' as const, title: t('categoriesScreen.delete.lift'), hint: t('categoriesScreen.delete.liftHint', { names: kidNames.value }) },
  { value: 'merge' as const, title: t('categoriesScreen.delete.merge', { name: name.value }), hint: t('categoriesScreen.delete.mergeHint', { name: name.value }) },
])

function confirm() {
  const category = props.category
  if (!category || operations.value === undefined) return
  remove.mutate(
    {
      category,
      children: hasKids.value ? way.value : undefined,
      reassignTo: needsTarget.value ? target.value : undefined,
      targetName: needsTarget.value ? targetName.value : undefined,
    },
    {
      onSuccess: () => {
        open.value = false
        emit('deleted', category.key)
      },
      onError: (error) => {
        if (parseError(error).code === 'CATEGORY_REASSIGN_REQUIRED') forced.value = true
      },
    },
  )
}
</script>

<template>
  <Dialog v-model:open="open" overlay="category-delete" size="sm" plain :title="t('categoriesScreen.delete.title', { name })">
    <div class="grid grid-cols-[minmax(0,1fr)] gap-3" data-category-delete-body>
      <p class="text-sm text-muted-foreground" data-category-delete-lead>{{ lead }}</p>
      <RadioGroup v-if="hasKids" v-model="way" class="gap-0" data-category-delete-ways>
        <Label
          v-for="item in ways"
          :key="item.value"
          :for="`category-delete-${item.value}`"
          class="flex cursor-pointer items-center justify-between gap-3 border-b border-border py-3 font-normal"
          :data-category-delete-way="item.value"
        >
          <span class="grid min-w-0 gap-0.5">
            <span class="text-base font-medium">{{ item.title }}</span>
            <span class="text-sm text-muted-foreground">{{ item.hint }}</span>
          </span>
          <RadioGroupItem :id="`category-delete-${item.value}`" :value="item.value" class="size-6" />
        </Label>
      </RadioGroup>
      <div v-if="needsTarget" data-category-delete-target :data-invalid="form.invalidAttr('target')">
        <div class="border-b" :class="form.error('target') ? 'border-destructive' : 'border-border'">
          <CategorySelect v-model="target" :options="options" :row-label="targetLabel" />
        </div>
        <p v-if="form.error('target')" class="pt-1.5 text-sm text-destructive" role="alert">{{ form.error('target') }}</p>
      </div>
      <div class="flex gap-2 pt-1">
        <Button
          size="lg"
          variant="destructive"
          class="flex-1"
          :loading="remove.isPending.value"
          :disabled="remove.isPending.value"
          data-category-delete-confirm
          @click="form.submit(confirm, $event)"
        >
          <Trash2 />{{ t('actions.delete') }}
        </Button>
        <Button size="lg" variant="outline" class="px-5" @click="open = false">{{ t('actions.cancel') }}</Button>
      </div>
    </div>
  </Dialog>
</template>
