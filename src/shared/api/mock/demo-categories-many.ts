/**
 * The `?categories=many` preset: a large personal-finance category tree, to try the category screens and pickers at
 * scale. It extends the default tree in place (subcategories under the default parents, a few new top-level
 * categories, some archived ones) and nothing changes without the param. The operations and limits are in
 * `demo-categories-many-ops.ts`.
 */

const params = new URLSearchParams(globalThis.location?.search ?? '')

/** Whether the address asked for the large tree. Read once, like the other mock params. */
export const manyCategoriesOn: boolean = params.get('categories') === 'many'

/** `[slug, name]`: the subcategory key is `<parent>_<slug>`. */
type Sub = [slug: string, name: string]

/** The subcategories of the default top-level categories (the default `water` and `bread` of groceries stay). */
export const MANY_SUBCATEGORIES: Record<string, Sub[]> = {
  groceries: [
    ['veg', 'Овощи и фрукты'],
    ['meat', 'Мясо и рыба'],
    ['dairy', 'Молочное'],
    ['sweets', 'Сладкое'],
    ['frozen', 'Заморозка'],
  ],
  food_delivery: [
    ['pizza', 'Пицца'],
    ['sushi', 'Суши'],
    ['lunch', 'Обеды в офис'],
  ],
  transport: [
    ['metro', 'Метро'],
    ['bus', 'Автобус'],
    ['parking', 'Парковка'],
    ['carsharing', 'Каршеринг'],
    ['wash', 'Мойка'],
  ],
  taxi: [
    ['airport', 'В аэропорт'],
    ['night', 'Ночное такси'],
  ],
  fuel: [
    ['petrol', 'Заправки'],
    ['charge', 'Зарядка'],
  ],
  medicine: [
    ['doctor', 'Врачи'],
    ['tests', 'Анализы'],
    ['dentist', 'Стоматолог'],
    ['drugs', 'Рецептурные'],
  ],
  sport: [
    ['gym', 'Зал'],
    ['pool', 'Бассейн'],
    ['gear', 'Экипировка'],
  ],
  education: [
    ['courses', 'Курсы'],
    ['books', 'Учебники'],
    ['tutor', 'Репетитор'],
  ],
  clothing: [
    ['outer', 'Верхняя одежда'],
    ['shoes', 'Обувь'],
    ['underwear', 'Бельё'],
    ['accessories', 'Аксессуары'],
  ],
  beauty: [
    ['hair', 'Парикмахер'],
    ['nails', 'Маникюр'],
    ['cosmetics', 'Косметика'],
  ],
  pets: [
    ['food', 'Корм'],
    ['vet', 'Ветеринар'],
    ['grooming', 'Груминг'],
  ],
  gifts: [
    ['birthday', 'Дни рождения'],
    ['holidays', 'Праздники'],
  ],
  repair: [
    ['materials', 'Материалы'],
    ['masters', 'Мастера'],
    ['tools', 'Инструмент'],
  ],
  household: [
    ['furniture', 'Мебель'],
    ['appliances', 'Техника'],
    ['dishes', 'Посуда'],
    ['decor', 'Декор'],
  ],
  entertainment: [
    ['cinema', 'Кино'],
    ['cafe', 'Кафе и рестораны'],
    ['concerts', 'Концерты'],
    ['games', 'Игры'],
    ['karaoke', 'Караоке'],
  ],
  travel: [
    ['tickets', 'Билеты'],
    ['hotel', 'Отель'],
    ['tours', 'Экскурсии'],
    ['visa', 'Визы и страховка'],
  ],
  rent_mortgage: [
    ['rent', 'Аренда'],
    ['mortgage', 'Ипотека'],
  ],
  utilities: [
    ['power', 'Электричество'],
    ['water', 'Вода'],
    ['gas', 'Газ'],
    ['heating', 'Отопление'],
    ['intercom', 'Домофон и охрана'],
  ],
  insurance: [
    ['car', 'ОСАГО и КАСКО'],
    ['health', 'Здоровье'],
    ['property', 'Имущество'],
  ],
  subscriptions: [
    ['video', 'Видео'],
    ['music', 'Музыка'],
    ['cloud', 'Облако'],
    ['software', 'Софт'],
  ],
  taxes: [
    ['vehicle', 'Транспортный налог'],
    ['property', 'Налог на имущество'],
  ],
  savings: [
    ['cushion', 'Подушка'],
    ['vacation', 'Отпуск'],
    ['flat', 'На квартиру'],
  ],
  salary: [
    ['main', 'Основная работа'],
    ['remote', 'Подработка'],
  ],
  freelance: [
    ['design', 'Дизайн'],
    ['dev', 'Разработка'],
    ['texts', 'Тексты'],
  ],
  dividends: [
    ['stocks', 'Акции'],
    ['funds', 'Фонды'],
  ],
  rent_income: [
    ['flat', 'Квартира'],
    ['garage', 'Гараж'],
  ],
  cashback: [
    ['card', 'По карте'],
    ['shop', 'В магазинах'],
  ],
}

/** The new top-level categories: `[key, name, group, subcategories]`. */
export const MANY_TOP_LEVEL: Array<[string, string, CategoryGroup, Sub[]]> = [
  [
    'car',
    'Автомобиль',
    'daily',
    [
      ['service', 'Сервис'],
      ['tyres', 'Шины'],
      ['fines', 'Штрафы'],
      ['parts', 'Запчасти'],
    ],
  ],
  [
    'kids',
    'Дети',
    'daily',
    [
      ['toys', 'Игрушки'],
      ['clubs', 'Кружки'],
      ['school', 'Школа'],
      ['clothes', 'Одежда'],
      ['food', 'Питание'],
      ['doctor', 'Педиатр'],
    ],
  ],
  [
    'hobby',
    'Хобби',
    'daily',
    [
      ['photo', 'Фото'],
      ['music', 'Музыка'],
      ['craft', 'Рукоделие'],
    ],
  ],
  [
    'electronics',
    'Электроника',
    'daily',
    [
      ['phone', 'Телефон'],
      ['computer', 'Компьютер'],
      ['accessories', 'Аксессуары'],
    ],
  ],
  ['charity', 'Благотворительность', 'daily', []],
  [
    'kindergarten',
    'Детский сад',
    'fixed',
    [
      ['fee', 'Оплата'],
      ['extra', 'Допуслуги'],
    ],
  ],
  ['coworking', 'Коворкинг', 'fixed', []],
  [
    'investments',
    'Инвестиции',
    'savings',
    [
      ['bonds', 'Облигации'],
      ['index', 'Индексные фонды'],
    ],
  ],
  [
    'side_income',
    'Продажи вещей',
    'income',
    [
      ['avito', 'Объявления'],
      ['resale', 'Перепродажа'],
    ],
  ],
]

/** Archived on purpose: a whole branch, and one subcategory of a live parent. */
const MANY_ARCHIVED_TOP: Array<[string, string, CategoryGroup, Sub[]]> = [
  [
    'old_hobby',
    'Старое хобби',
    'daily',
    [
      ['gear', 'Снаряжение'],
      ['club', 'Клуб'],
    ],
  ],
]
const MANY_ARCHIVED_SUBS = ['entertainment_karaoke', 'taxi_night']

const base = (key: string, name: string, group: CategoryGroup, parent?: string): Category => ({
  key,
  name,
  group,
  archived: false,
  essential: null,
  passive: null,
  parent,
})

/**
 * Add the preset to `categories` (the live mock list, or a copy in a test): the subcategories go under the default
 * parents of the same group, the new top-level categories and the archived ones next to them.
 */
export function applyManyCategories(categories: Category[]): void {
  const groupOf = (key: string) => categories.find((entry) => entry.key === key)?.group
  const have = (key: string) => categories.some((entry) => entry.key === key)
  const add = (entry: Category) => {
    if (!have(entry.key)) categories.push(entry)
  }
  for (const [parent, subs] of Object.entries(MANY_SUBCATEGORIES)) {
    const group = groupOf(parent)
    if (!group) continue
    for (const [slug, name] of subs) add(base(`${parent}_${slug}`, name, group, parent))
  }
  for (const [key, name, group, subs] of [...MANY_TOP_LEVEL, ...MANY_ARCHIVED_TOP]) {
    add(base(key, name, group))
    for (const [slug, subName] of subs) add(base(`${key}_${slug}`, subName, group, key))
  }
  for (const entry of categories)
    if (MANY_ARCHIVED_SUBS.includes(entry.key) || entry.parent === 'old_hobby' || entry.key === 'old_hobby')
      entry.archived = true
}
