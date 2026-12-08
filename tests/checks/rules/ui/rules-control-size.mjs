// One size scale for every control (owner 08.12; `src/shared/ui/control-size`): `sm` 32, `default` 40, `lg` 48 px.
// A screen picks a `size`; it never sets a control's height or vertical padding by a class of its own.

/** The controls of the scale: fields, buttons, segmented switches and the ready pickers' triggers. */
const CONTROLS = [
  'Input',
  'Textarea',
  'Select',
  'Button',
  'Toggle',
  'ToggleGroup',
  'ToggleGroupItem',
  'MoneyInput',
  'AmountInput',
  'TimeInput',
  'StoreNodeSelect',
  'ComboStoreNodeSelect',
  'CategorySelect',
  'CurrencyPicker',
  'AccountRefPicker',
  'AssetInput',
  'AssetSelect',
  'DayOfMonthPicker',
  'DateTimePicker',
  'DateRangePicker',
  'ContactPicker',
  'OptionPicker',
]

const TAG = new RegExp(`<(${CONTROLS.join('|')})\\b((?:"[^"]*"|'[^']*'|[^>"'])*)>`, 'g')
const CLASS = /(?<![\w:-]):?class="([^"]*)"/g
/** `h-10`, `md:h-9`, `min-h-11`, `py-2`, `size-12` — a height (or the padding that makes one) set in place. */
const HEIGHT = /^(?:[a-z-]+:)*(?:h|min-h|py|size)-(?:\d[\d.]*|\[[^\]]+\])$/
/** The control's own classes; `[&_svg]:size-5` sizes a child, not the control. */
const setsHeight = (classes) => classes.split(/\s+/).some((token) => !token.startsWith('[') && HEIGHT.test(token))
/**
 * A control that is a content row or a card lays itself out — a list row, a settings line, a pick-list item — and is
 * not a control of the scale: `size="block"`, `variant="row"`, a picker drawn as a row (`row-label`), or `h-auto`.
 */
const ROW = /(?<![\w:-])(?:size="block"|variant="row"|:?row-label=)/
const BLOCK = /(?<![\w:-])h-auto(?![\w-])/

/** `const NAME = …` of the file: the initializer runs to the next statement (its own lines are indented or close a bracket). */
const CONSTANT = /\bconst\s+([A-Za-z_$][\w$]*)\s*=([^\n]*(?:\n(?:[ \t]+|[)\]}])[^\n]*)*)/g
const QUOTED = /'([^'\n]*)'|"([^"\n]*)"/g
const TEMPLATE_STRING = /`([^`]*)`/g
const NAME_IN = (name) => new RegExp(`(?<![\\w$.])${name.replace(/\$/g, '\\$')}(?![\\w$])`)

/** The class strings an initializer is made of and the code around them (other constants it is built from). */
function partsOf(initializer) {
  const strings = []
  const code = initializer
    .replace(QUOTED, (_match, single, double) => (strings.push(single ?? double), "''"))
    .replace(TEMPLATE_STRING, (_match, body) => {
      strings.push(body.replace(/\$\{[^}]*\}/g, ' '))
      return (body.match(/\$\{[^}]*\}/g) ?? []).join(' ')
    })
  return { strings, code }
}

/**
 * The constants that carry a height: `const CHIP = 'h-9 …'`, a `cn(…)` / array of such strings, or a constant built
 * from one of them. A constant with `h-auto` is a content row's, as on the tag itself.
 */
function tallConstants(text) {
  const constants = [...text.matchAll(CONSTANT)].map((match) => ({ name: match[1], ...partsOf(match[2]) }))
  const tall = new Set(
    constants.filter(({ strings }) => !strings.some((classes) => BLOCK.test(classes)) && strings.some(setsHeight)).map(({ name }) => name),
  )
  for (let grew = true; grew; ) {
    grew = false
    for (const { name, code } of constants) {
      if (tall.has(name) || ![...tall].some((other) => NAME_IN(other).test(code))) continue
      tall.add(name)
      grew = true
    }
  }
  return [...tall].map(NAME_IN)
}

const BOUND_CLASS = /(?<![\w-]):class="([^"]*)"/g
/** A bound `:class` that names one of the tall constants (outside its own string literals). */
const usesTall = (attrs, tall) =>
  tall.length > 0 && [...attrs.matchAll(BOUND_CLASS)].some((cls) => tall.some((name) => name.test(cls[1].replace(/'[^']*'/g, "''"))))

function heightOverrides(text) {
  const found = []
  const tall = tallConstants(text)
  for (const tag of text.matchAll(TAG)) {
    const attrs = tag[2]
    const classes = [...attrs.matchAll(CLASS)].map((cls) => cls[1])
    if (ROW.test(attrs) || classes.some((value) => BLOCK.test(value))) continue
    if (classes.some(setsHeight) || usesTall(attrs, tall)) found.push(Object.assign([tag[0]], { index: tag.index }))
  }
  return found
}

export const CONTROL_SIZE_RULES = [
  {
    id: 'control-height',
    vueOnly: true,
    // The controls themselves, and the entity pickers built from them, own their sizes.
    skip: (file) => /^src\/entities\/[^/]+\/ui\//.test(file),
    find: heightOverrides,
    say: 'a height / vertical padding class on a control (h-*, min-h-*, py-*, size-*), in place or through a class-string constant — pick size="sm|default|lg" (32 / 40 / 48 px, shared/ui/control-size)',
  },
]
