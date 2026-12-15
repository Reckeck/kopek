//! The built-in categories: a category without a label of the owner carries only
//! its key, and the app names it from its locale (`categories.default.<key>`). The
//! client has no locale, so it keeps the table; `tests::the_table_matches_the_locales`
//! reads the two locale files and fails when they drift.

/// (key, English name, Russian name).
pub const BUILTIN: &[(&str, &str, &str)] = &[
    ("salary", "Salary", "Зарплата"),
    ("advance", "Advance", "Аванс"),
    ("bonus", "Bonus", "Премия"),
    ("freelance", "Freelance", "Фриланс"),
    ("side_job", "Side job", "Подработка"),
    ("gift_received", "Gift received", "Подарок"),
    ("cashback", "Cashback", "Кешбэк"),
    (
        "deposit_interest",
        "Deposit interest",
        "Проценты по вкладам",
    ),
    ("dividends", "Dividends", "Дивиденды"),
    ("coupons", "Coupons", "Купоны"),
    ("staking", "Staking", "Стейкинг"),
    ("rent_income", "Rent", "Аренда"),
    ("income_other", "Other income", "Другое"),
    ("rent_mortgage", "Rent / mortgage", "Аренда / ипотека"),
    ("utilities", "Utilities", "ЖКХ"),
    ("internet", "Internet", "Интернет"),
    ("mobile", "Mobile", "Мобильная связь"),
    ("loan_payment", "Loan payments", "Платежи по кредитам"),
    ("loan_interest", "Loan interest", "Проценты по кредитам"),
    ("installments", "Installments", "Рассрочки"),
    ("taxes", "Taxes", "Налоги"),
    ("insurance", "Insurance", "Страховки"),
    ("subscriptions", "Subscriptions", "Подписки"),
    ("groceries", "Groceries", "Продукты"),
    ("food_delivery", "Food delivery", "Доставка еды"),
    ("transport", "Transport", "Транспорт"),
    ("taxi", "Taxi", "Такси"),
    ("fuel", "Fuel", "Бензин"),
    ("medicine", "Medicine", "Медицина"),
    ("pharmacy", "Pharmacy", "Лекарства"),
    ("therapy", "Therapy", "Психотерапия"),
    ("sport", "Sport", "Спорт"),
    ("education", "Education", "Образование"),
    ("clothing", "Clothing", "Одежда"),
    ("beauty", "Beauty", "Косметика / уход"),
    (
        "household_chemicals",
        "Household chemicals",
        "Бытовая химия",
    ),
    ("pets", "Pets", "Питомцы"),
    ("family_help", "Family help", "Помощь семье"),
    ("gifts", "Gifts", "Подарки"),
    ("repair", "Repairs", "Ремонт"),
    ("household", "Household", "Бытовые покупки"),
    ("entertainment", "Entertainment", "Развлечения"),
    ("travel", "Travel", "Путешествия"),
    ("other", "Other", "Другое"),
    ("savings", "Savings", "Накопления"),
    ("trading", "Trading", "Трейдинг"),
    ("fee", "Fees", "Комиссии"),
    ("transfer", "Transfers", "Переводы"),
    ("exchange", "Exchange", "Обмен"),
    ("opening_balance", "Opening balance", "Начальный остаток"),
    ("exchange_import", "Exchange import", "Импорт с биржи"),
];

/// (English, Russian) of a built-in key.
pub fn names_of(key: &str) -> Option<(&'static str, &'static str)> {
    BUILTIN
        .iter()
        .find(|(candidate, _, _)| *candidate == key)
        .map(|(_, english, russian)| (*english, *russian))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_table_matches_the_locales() {
        for (file, text, column) in [
            (
                "ru",
                include_str!("../../../src/shared/config/i18n/locales/ru.json"),
                2,
            ),
            (
                "en",
                include_str!("../../../src/shared/config/i18n/locales/en.json"),
                1,
            ),
        ] {
            let locale: serde_json::Value = serde_json::from_str(text).unwrap();
            let entries: Vec<(&str, &str)> = locale
                .as_object()
                .unwrap()
                .iter()
                .filter_map(|(key, value)| {
                    Some((key.strip_prefix("categories.default.")?, value.as_str()?))
                })
                .collect();
            assert_eq!(entries.len(), BUILTIN.len(), "{file}: the same keys");
            for (key, name) in entries {
                let (_, english, russian) = BUILTIN
                    .iter()
                    .find(|(candidate, _, _)| *candidate == key)
                    .unwrap_or_else(|| panic!("{file}: {key} is not in the table"));
                assert_eq!(
                    if column == 2 { russian } else { english },
                    &name,
                    "{file}: {key}"
                );
            }
        }
    }
}
