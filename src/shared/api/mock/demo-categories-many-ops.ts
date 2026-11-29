/** The operations and limits of the `?categories=many` preset (see `demo-categories-many.ts`). */

/** A spend: categories it carries (several: split across them), comment, amount range in ₽, times a month. */
type Spend = [categories: string[], comment: string, low: number, high: number, times: number]

const RUB = { symbol: 'RUB', name: 'Рубль', coingecko_id: null, chain: 'fiat' as Chain, contract: null }
const DETAILS: KindDetails = { cash_breakdown: null, unit_price: null, network: null, tx_hash: null }

export const MANY_SPENDS: Spend[] = [
  [['groceries_veg'], 'Овощной рынок', 600, 1500, 3],
  [['groceries_meat'], 'Мясная лавка', 900, 2400, 2],
  [['groceries_dairy', 'groceries_sweets'], 'ВкусВилл', 500, 1400, 3],
  [['groceries_veg', 'groceries_meat', 'groceries_dairy'], 'Большая закупка', 3200, 6400, 1],
  [['groceries_frozen'], 'Заморозка', 400, 900, 1],
  [['groceries'], 'Перекрёсток', 700, 2100, 2],
  [['food_delivery_pizza'], 'Додо', 800, 1600, 1],
  [['food_delivery_sushi'], 'Суши', 1200, 2400, 1],
  [['food_delivery_lunch'], 'Обед в офис', 450, 700, 4],
  [['transport_metro'], 'Метро', 200, 600, 3],
  [['transport_bus'], 'Автобус', 60, 120, 4],
  [['transport_parking'], 'Парковка', 150, 600, 3],
  [['transport_carsharing'], 'Каршеринг', 700, 2200, 2],
  [['transport_wash'], 'Мойка', 600, 900, 1],
  [['taxi_night'], 'Ночное такси', 500, 1300, 1],
  [['taxi_airport'], 'Такси в аэропорт', 1800, 2800, 1],
  [['fuel_petrol'], 'Заправка', 2200, 3800, 2],
  [['medicine_doctor'], 'Терапевт', 1800, 3200, 1],
  [['medicine_tests'], 'Анализы', 900, 3400, 1],
  [['medicine_dentist'], 'Стоматолог', 2500, 9000, 1],
  [['medicine_drugs', 'pharmacy'], 'Аптека', 400, 1900, 2],
  [['sport_gym'], 'Абонемент в зал', 3500, 3500, 1],
  [['sport_pool'], 'Бассейн', 300, 700, 3],
  [['sport_gear'], 'Спортмастер', 1500, 6000, 1],
  [['education_courses'], 'Онлайн-курс', 1500, 7000, 1],
  [['education_books'], 'Книги', 500, 1800, 1],
  [['education_tutor'], 'Английский', 1800, 1800, 4],
  [['clothing_outer'], 'Куртка', 4500, 12000, 1],
  [['clothing_shoes'], 'Обувь', 3000, 8500, 1],
  [['clothing_underwear', 'clothing_accessories'], 'Бельё и шарф', 800, 2500, 1],
  [['beauty_hair'], 'Парикмахер', 1500, 3000, 1],
  [['beauty_nails'], 'Маникюр', 1800, 2800, 1],
  [['beauty_cosmetics'], 'Косметика', 600, 3200, 2],
  [['pets_food'], 'Корм', 900, 2200, 2],
  [['pets_vet'], 'Ветеринар', 1500, 5500, 1],
  [['pets_grooming'], 'Груминг', 2000, 3000, 1],
  [['gifts_birthday'], 'День рождения друга', 1500, 5000, 1],
  [['gifts_holidays'], 'Подарки к празднику', 1500, 4000, 1],
  [['repair_materials', 'repair_masters'], 'Ремонт в ванной', 6000, 18000, 1],
  [['repair_tools'], 'Леруа', 700, 3200, 1],
  [['household_furniture'], 'Икеа', 2500, 14000, 1],
  [['household_appliances'], 'Техника для кухни', 3000, 22000, 1],
  [['household_dishes', 'household_decor'], 'Посуда и декор', 700, 4200, 1],
  [['entertainment_cinema'], 'Кино', 500, 1100, 2],
  [['entertainment_cafe'], 'Кафе', 900, 3400, 4],
  [['entertainment_concerts'], 'Концерт', 3000, 9000, 1],
  [['entertainment_games'], 'Игры', 500, 3500, 1],
  [['entertainment_karaoke'], 'Караоке', 1500, 2500, 1],
  [['travel_tickets', 'travel_hotel'], 'Поездка на выходные', 9000, 24000, 1],
  [['travel_tours'], 'Экскурсии', 1200, 4500, 1],
  [['travel_visa'], 'Страховка в поездку', 900, 2400, 1],
  [['rent_mortgage_rent'], 'Аренда гаража', 6000, 6000, 1],
  [['utilities_power'], 'Электричество', 900, 1700, 1],
  [['utilities_water'], 'Вода', 500, 900, 1],
  [['utilities_gas'], 'Газ', 300, 700, 1],
  [['utilities_heating'], 'Отопление', 2000, 3400, 1],
  [['utilities_intercom'], 'Домофон', 350, 350, 1],
  [['insurance_car'], 'ОСАГО', 1800, 1800, 1],
  [['insurance_health'], 'ДМС', 3500, 3500, 1],
  [['subscriptions_video'], 'Кинопоиск', 399, 399, 1],
  [['subscriptions_music'], 'Яндекс Плюс', 299, 299, 1],
  [['subscriptions_cloud', 'subscriptions_software'], 'Облако и софт', 500, 1700, 1],
  [['car_service'], 'ТО', 4500, 16000, 1],
  [['car_tyres'], 'Шиномонтаж', 2400, 3600, 1],
  [['car_fines'], 'Штраф', 500, 1500, 1],
  [['car_parts'], 'Автозапчасти', 900, 6500, 1],
  [['kids_toys'], 'Детский мир', 600, 3200, 2],
  [['kids_clubs'], 'Кружок рисования', 2800, 2800, 1],
  [['kids_school'], 'Школьные принадлежности', 700, 4500, 1],
  [['kids_clothes'], 'Детская одежда', 1500, 5500, 1],
  [['kids_food', 'kids_doctor'], 'Питание и педиатр', 800, 2800, 1],
  [['hobby_photo'], 'Объектив', 1500, 9000, 1],
  [['hobby_music'], 'Струны и ноты', 500, 2500, 1],
  [['hobby_craft'], 'Рукоделие', 600, 2000, 1],
  [['electronics_phone', 'electronics_accessories'], 'Чехол и зарядка', 700, 3500, 1],
  [['electronics_computer'], 'Комплектующие', 2500, 18000, 1],
  [['charity'], 'Пожертвование', 300, 1500, 1],
  [['kindergarten_fee'], 'Детский сад', 12500, 12500, 1],
  [['kindergarten_extra'], 'Допзанятия', 1500, 2500, 1],
  [['coworking'], 'Коворкинг', 7500, 7500, 1],
  [['taxes_vehicle'], 'Транспортный налог', 1800, 1800, 1],
  [['fuel_charge'], 'Зарядка электромобиля', 400, 1400, 1],
  [['rent_mortgage_mortgage'], 'Платёж по ипотеке', 38000, 38000, 1],
  [['insurance_property'], 'Страховка квартиры', 1200, 1200, 1],
  [['taxes_property'], 'Налог на имущество', 2400, 2400, 1],
  [['savings_cushion'], 'В подушку', 10000, 20000, 1],
  [['savings_vacation'], 'В копилку на отпуск', 5000, 10000, 1],
  [['savings_flat'], 'На квартиру', 15000, 30000, 1],
  [['investments_bonds'], 'Покупка облигаций', 10000, 25000, 1],
  [['investments_index'], 'Индексный фонд', 5000, 15000, 1],
  [['entertainment'], 'Развлечения без подкатегории', 400, 1800, 1],
]

/** Savings and income: topups to the bank, one carried category each. */
const MANY_INCOME: Spend[] = [
  [['salary_main'], 'Зарплата (основная)', 95000, 105000, 1],
  [['freelance_design'], 'Заказ: дизайн', 12000, 38000, 1],
  [['salary_remote'], 'Подработка', 8000, 20000, 1],
  [['freelance_texts'], 'Заказ: тексты', 4000, 12000, 1],
  [['rent_income_garage'], 'Аренда гаража', 6000, 6000, 1],
  [['cashback_shop'], 'Кэшбэк магазина', 200, 900, 1],
  [['side_income_resale'], 'Перепродажа', 2000, 7000, 1],
  [['freelance_dev'], 'Заказ: разработка', 25000, 60000, 1],
  [['dividends_stocks'], 'Дивиденды', 1800, 6400, 1],
  [['dividends_funds'], 'Купон по фонду', 800, 2600, 1],
  [['rent_income_flat'], 'Аренда квартиры', 32000, 32000, 1],
  [['cashback_card'], 'Кэшбэк по карте', 600, 2200, 1],
  [['side_income_avito'], 'Продал на Авито', 1500, 9000, 1],
]

/** Month limits of the preset: top-level ones and one of a subcategory (the default seed already limits three). */
export const MANY_LIMITS: Array<[BudgetTarget, number]> = [
  [{ category: 'clothing' }, 9000],
  [{ category: 'medicine' }, 7000],
  [{ category: 'beauty' }, 4500],
  [{ category: 'kids' }, 20000],
  [{ category: 'hobby' }, 4000],
  [{ category: 'car' }, 15000],
  [{ category: 'groceries_meat' }, 4000],
  [{ category: 'entertainment_cafe' }, 6000],
]

/** mulberry32: a tiny seeded generator, so every run shows the same numbers. */
function seeded(seed: number) {
  let state = seed
  return () => {
    state = (state + 0x6d2b79f5) | 0
    let value = Math.imul(state ^ (state >>> 15), 1 | state)
    value = (value + Math.imul(value ^ (value >>> 7), 61 | value)) ^ value
    return ((value ^ (value >>> 14)) >>> 0) / 4294967296
  }
}

const common = (at: Date, comment: string, categories: string[]): TxCommonInput => ({
  timestamp: at.toISOString(),
  comment,
  categories,
  flow_id: null,
  contact_id: null,
  price_usd: null,
  fx_override: null,
  price: null,
  price_currency: null,
})

/** The operations of the last three months on `bankId` (up to `now`), spread over the preset's categories. */
export function manyCategoryInputs(bankId: string, now: Date): TransactionInput[] {
  const random = seeded(20261128)
  const between = (low: number, high: number) => Math.round((low + (high - low) * random()) / 10) * 10
  const inputs: TransactionInput[] = []
  for (let back = 3; back >= 0; back--) {
    const month = new Date(now.getFullYear(), now.getMonth() - back, 1)
    const days = new Date(month.getFullYear(), month.getMonth() + 1, 0).getDate()
    const place = (index: number, times: number) =>
      new Date(
        month.getFullYear(),
        month.getMonth(),
        1 + Math.floor(((index + random()) * days) / times),
        9 + Math.floor(random() * 12),
      )
    const push = (spend: Spend, income: boolean) => {
      const [categories, comment, low, high, times] = spend
      for (let index = 0; index < times; index++) {
        const at = place(index, times)
        if (at > now) continue
        const amount = String(between(low, high))
        inputs.push(
          income
            ? {
                type: 'topup',
                common: common(at, comment, categories),
                store_id: bankId,
                asset: RUB,
                amount,
                fee: null,
                from: null,
                details: DETAILS,
              }
            : {
                type: 'payment',
                common: common(at, comment, categories),
                store_id: bankId,
                asset: RUB,
                amount,
                fee: null,
                to: { raw: comment },
                details: DETAILS,
              },
        )
      }
    }
    for (const spend of MANY_SPENDS) push(spend, false)
    for (const spend of MANY_INCOME) push(spend, true)
  }
  return inputs
}
