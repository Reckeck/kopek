/** The core's rule for a category's icon and colour (`CategoryIcon::is_valid`, `CATEGORY_COLORS`), for the mock. */

const COLORS = ['neutral', 'mint', 'sand', 'rose', 'green', 'amber', 'slate', 'purple', 'red', 'ink']
const MAX_LENGTH = { lucide: 40, emoji: 16, symbol: 2 }

function fits(icon: CategoryIcon): boolean {
  const length = [...icon.value].length
  if (length === 0 || /\s/u.test(icon.value) || length > MAX_LENGTH[icon.kind]) return false
  if (icon.kind === 'lucide') return /^[a-z0-9-]+$/.test(icon.value)
  if (icon.kind === 'emoji') return !/[a-z0-9]/i.test(icon.value)
  return ![...icon.value].some((char) => {
    const code = char.codePointAt(0) ?? 0
    return code < 32 || (code >= 127 && code <= 159)
  })
}

export function checkCategoryLook(icon: CategoryIcon | undefined, color: string | undefined) {
  if (icon && !fits(icon))
    throw { code: 'INVALID_INPUT', message: `the icon value ${icon.value} does not fit its kind` }
  if (color !== undefined && !COLORS.includes(color))
    throw { code: 'INVALID_INPUT', message: `unknown icon colour ${color}` }
}
