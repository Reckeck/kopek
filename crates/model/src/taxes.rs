//! Taxes and reporting (redesign v3.5, ADR 07): one vault object `VaultDoc.taxes`, off by default. The rates and
//! deadlines are editable per year; a year the user has not saved reads [`TaxYear::built_in`], the built-in values
//! (confirmed by the owner 2026-12-01). Data only: the estimate is computed in
//! `kopek-reports`, the commands live in `kopek-usecases`.

use std::collections::BTreeMap;

use serde::{Deserialize, Serialize};

use chrono::NaiveDate;
use kopek_base::Amount;
use kopek_base::calendar::workdays::tax_deadline;

use crate::purchase_tax::PurchaseTax;
use crate::withheld::Withheld;

/// How the user is taxed («Как»). `ExportOnly` is ОСНО or an ООО: data for an accountant, no estimate.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum TaxRegime {
    #[default]
    None,
    /// Самозанятый · НПД.
    Npd,
    /// ИП · УСН «Доходы».
    UsnIncome,
    /// ИП · УСН «Доходы − расходы».
    UsnIncomeExpense,
    ExportOnly,
}

/// A deadline as the boards write it: a day of a month, in the tax year or the one after it.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct TaxDate {
    pub month: u8,
    pub day: u8,
    /// Due in the year after the tax year (the declaration, the 1 % contribution).
    #[serde(default)]
    pub next_year: bool,
}

impl TaxDate {
    const fn of(month: u8, day: u8, next_year: bool) -> Self {
        Self {
            month,
            day,
            next_year,
        }
    }

    /// The date `YYYY-MM-DD` for the tax year `year`, moved off a day off (art. 6.1(7) of the Tax Code).
    pub fn in_year(self, year: i32) -> String {
        let year = if self.next_year { year + 1 } else { year };
        let plain = format!("{year:04}-{:02}-{:02}", self.month, self.day);
        NaiveDate::from_ymd_opt(year, u32::from(self.month), u32::from(self.day))
            .map_or(plain, |date| {
                tax_deadline(date).format("%Y-%m-%d").to_string()
            })
    }
}

/// The rates, contributions and deadlines of one tax year («Ставки и сроки · 2026»). Percents are whole percents
/// (`6` is 6 %).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct TaxYear {
    /// УСН «Доходы» rate.
    pub usn_income_rate: Amount,
    /// УСН «Доходы − расходы» rate and its minimum tax, a percent of income.
    pub usn_expense_rate: Amount,
    pub usn_minimum_rate: Amount,
    /// НПД from individuals and from companies, and the yearly income limit.
    pub npd_individual_rate: Amount,
    pub npd_company_rate: Amount,
    pub npd_income_limit: Amount,
    /// The day of the next month the НПД tax is due.
    pub npd_due_day: u8,
    /// «Фиксированные взносы» and their deadline.
    pub fixed_contributions: Amount,
    pub fixed_due: TaxDate,
    /// «1 % сверх 300 000 ₽»: the percent, the threshold and the deadline.
    pub extra_rate: Amount,
    pub extra_threshold: Amount,
    /// The most the 1 % contribution can be in the year (п.1.2 ст.430 НК РФ); zero reads the built-in cap of the
    /// year, a vault saved before the field existed has none.
    #[serde(default)]
    pub extra_cap: Amount,
    pub extra_due: TaxDate,
    /// «Авансы»: the day of the month after a quarter.
    pub advance_day: u8,
    pub declaration_due: TaxDate,
    pub tax_due: TaxDate,
    /// «Уменьшать налог на взносы»: the fixed contributions reduce the tax from the start of the year.
    pub reduce_by_contributions: bool,
    /// «1 % уменьшает налог этого года»; otherwise the year it is paid in.
    pub extra_reduces_same_year: bool,
    /// The foreign-account report (board «Tax export — foreign accounts»: «Срок 1 июня»).
    #[serde(default = "built_in_foreign_due")]
    pub foreign_report_due: TaxDate,
    /// When the user last confirmed these values; `None` = the built-in values.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub checked_on: Option<String>,
}

fn amount(raw: &str) -> Amount {
    Amount::parse(raw).unwrap_or_default()
}

fn built_in_foreign_due() -> TaxDate {
    TaxDate::of(6, 1, true)
}

/// The statutory fixed contribution and the 1 % cap of an IP, by year (ст.430 НК РФ).
struct YearLimits {
    fixed_contributions: &'static str,
    extra_cap: &'static str,
}

const LIMITS_2025: YearLimits = YearLimits {
    fixed_contributions: "53658",
    extra_cap: "300888",
};
const LIMITS_2026: YearLimits = YearLimits {
    fixed_contributions: "57390",
    extra_cap: "321818",
};
const LIMITS_2027: YearLimits = YearLimits {
    fixed_contributions: "61154",
    extra_cap: "343765",
};

/// The years the built-in table has the law's figures for; a year before or after them reads the nearest row and is
/// shown with «сверьте ставки».
const FIRST_CONFIRMED_YEAR: i32 = 2025;
const LAST_CONFIRMED_YEAR: i32 = 2026;

fn limits_of(year: i32) -> &'static YearLimits {
    match year {
        ..=2025 => &LIMITS_2025,
        2026 => &LIMITS_2026,
        _ => &LIMITS_2027,
    }
}

impl TaxYear {
    /// The built-in values (ADR 07, decision 2; rates and deadlines confirmed by the owner 2026-12-01). The
    /// contributions and the 1 % cap follow the year; the rest is one table.
    pub fn built_in(year: i32) -> Self {
        let limits = limits_of(year);
        Self {
            usn_income_rate: amount("6"),
            usn_expense_rate: amount("15"),
            usn_minimum_rate: amount("1"),
            npd_individual_rate: amount("4"),
            npd_company_rate: amount("6"),
            npd_income_limit: amount("2400000"),
            npd_due_day: 28,
            fixed_contributions: amount(limits.fixed_contributions),
            fixed_due: TaxDate::of(12, 28, false),
            extra_rate: amount("1"),
            extra_threshold: amount("300000"),
            extra_cap: amount(limits.extra_cap),
            extra_due: TaxDate::of(7, 1, true),
            advance_day: 28,
            declaration_due: TaxDate::of(4, 25, true),
            tax_due: TaxDate::of(4, 28, true),
            reduce_by_contributions: true,
            extra_reduces_same_year: false,
            foreign_report_due: built_in_foreign_due(),
            checked_on: None,
        }
    }

    /// Whether the built-in figures of `year` are the law's (2025 and 2026); other years are an estimate.
    pub const fn built_in_confirmed(year: i32) -> bool {
        year >= FIRST_CONFIRMED_YEAR && year <= LAST_CONFIRMED_YEAR
    }
}

/// «Откладывать на налог» (v35-q2, v35-q3): a percent of activity income plus a percent of the part above a yearly
/// threshold, off until the user turns it on.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct TaxReserve {
    pub enabled: bool,
    pub percent: Amount,
    pub extra_percent: Amount,
    pub extra_threshold: Amount,
    /// «Довнести» (board «Tax reserve»): money set aside by hand, by year (`"2026"`), on top of the percents.
    #[serde(skip_serializing_if = "BTreeMap::is_empty")]
    #[cfg_attr(feature = "ts", ts(as = "Option<BTreeMap<String, Amount>>", optional))]
    pub topped_up: BTreeMap<String, Amount>,
}

impl TaxReserve {
    /// What was set aside by hand for `year`.
    pub fn topped_up_in(&self, year: i32) -> Amount {
        self.topped_up
            .get(&year.to_string())
            .copied()
            .unwrap_or(Amount::ZERO)
    }
}

impl Default for TaxReserve {
    fn default() -> Self {
        Self {
            enabled: false,
            percent: amount("6"),
            extra_percent: amount("1"),
            extra_threshold: amount("300000"),
            topped_up: BTreeMap::new(),
        }
    }
}

/// How the cost of sold crypto is taken for the return («Метод учёта стоимости»): the lots oldest first, or the
/// average cost of the holding. The owner's choice of 2026-12-02; FIFO is the default.
#[derive(Debug, Default, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum CryptoMethod {
    #[default]
    Fifo,
    AverageCost,
}

impl CryptoMethod {
    /// The key the summary carries and the frontend turns into the user's words.
    pub const fn key(self) -> &'static str {
        match self {
            Self::Fifo => "fifo",
            Self::AverageCost => "average_cost",
        }
    }
}

/// «Личные налоги · Что вести».
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct PersonalTaxes {
    pub deposits: bool,
    pub crypto: bool,
    pub deductions: bool,
    pub foreign_accounts: bool,
    /// The НДФЛ rate of crypto gains, whole percent; the user's own, no default (ADR 07): without it only the gain shows.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub crypto_rate: Option<Amount>,
    /// How the cost of a sold unit is taken; settings saved before this field read as FIFO.
    pub crypto_method: CryptoMethod,
}

/// The bank details of «Мои реквизиты».
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct BankDetails {
    pub bank: String,
    pub bik: String,
    pub account: String,
    pub corr_account: String,
}

/// «Мои реквизиты»: what documents and exports print about the user.
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct Requisites {
    /// The short name documents print («ИП Орлов М. А.»).
    pub name: String,
    /// The full name («Орлов Максим Андреевич», board «My requisites»).
    pub full_name: String,
    pub inn: String,
    pub ogrnip: String,
    pub address: String,
    pub bank: BankDetails,
    /// An attachment id of the logo.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub logo_attachment: Option<String>,
}

/// The tax object of the vault (ADR 07).
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct TaxSettings {
    pub enabled: bool,
    pub regime: TaxRegime,
    /// The values the user changed or confirmed, by tax year.
    pub years: BTreeMap<i32, TaxYear>,
    pub reserve: TaxReserve,
    /// Deadline reminders «за 7 дней и за 1 день».
    pub remind: bool,
    pub personal: PersonalTaxes,
    pub requisites: Requisites,
    /// The tax residence, an ISO code (`RU`): a store in another `Store.country` is a foreign account (v35-q7).
    #[serde(default = "home_country")]
    pub country: String,
    /// «Остаток вычета НПД» (422-ФЗ ст.12): what is left of the 10 000 ₽ deduction before the first self-employed
    /// income of the vault; `None` is the whole `NPD_DEDUCTION`. The board spends it month by month.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub npd_deduction_left: Option<Amount>,
}

/// The one-off НПД deduction a self-employed person gets (422-ФЗ ст.12): 10 000 ₽.
const NPD_DEDUCTION: &str = "10000";

fn home_country() -> String {
    "RU".into()
}

impl Default for TaxSettings {
    fn default() -> Self {
        Self {
            enabled: false,
            regime: TaxRegime::default(),
            years: BTreeMap::new(),
            reserve: TaxReserve::default(),
            remind: false,
            personal: PersonalTaxes::default(),
            requisites: Requisites::default(),
            country: home_country(),
            npd_deduction_left: None,
        }
    }
}

impl TaxSettings {
    /// What is left of the НПД deduction before the vault's first self-employed income.
    pub fn npd_deduction_start(&self) -> Amount {
        self.npd_deduction_left
            .unwrap_or_else(|| amount(NPD_DEDUCTION))
    }

    /// The year's values: the user's, else the built-in ones.
    pub fn year(&self, year: i32) -> TaxYear {
        let mut values = self
            .years
            .get(&year)
            .cloned()
            .unwrap_or_else(|| TaxYear::built_in(year));
        if values.extra_cap.is_zero() {
            values.extra_cap = TaxYear::built_in(year).extra_cap;
        }
        values
    }

    /// Whether the year's figures are the user's own or the law's built-in ones; false shows «сверьте ставки».
    pub fn rates_confirmed(&self, year: i32) -> bool {
        self.years
            .get(&year)
            .is_some_and(|values| values.checked_on.is_some())
            || TaxYear::built_in_confirmed(year)
    }
}

/// What an export is (ADR 07, decision 8).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum TaxExportKind {
    Kudir,
    UsnDeclaration,
    NpdRegister,
    Accountant,
}

/// One export made, «История выгрузок»: what, for which year, when, how many rows and their digest, so a later edit
/// shows as «изменилось с выгрузки». Kept in `VaultDoc.tax_exports`.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct TaxExport {
    pub id: String,
    pub kind: TaxExportKind,
    pub year: i32,
    pub created_at: String,
    pub rows: u32,
    pub digest: String,
}

/// What an income is (ADR 07, decision 5): only activity income is the tax base.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum IncomeKind {
    Activity,
    OwnTransfer,
    Refund,
    Loan,
}

/// What a tax payment pays (v35-q6: it is an expense in «Налоги и взносы»).
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "snake_case")]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub enum TaxPaymentKind {
    UsnAdvance,
    UsnYear,
    ContributionsFixed,
    ContributionsExtra,
    Npd,
    Ndfl,
}

/// A tax payment's tag: what and for which year (and quarter or month, when it is an advance or an НПД month).
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct TaxPayment {
    pub kind: TaxPaymentKind,
    pub year: i32,
    /// 1…4 for an advance, 1…12 for an НПД month.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub part: Option<u8>,
}

/// The tax side of one operation (ADR 07, decision 5), `TxMeta.tax`. Every field is optional: `None` reads the
/// default (the account's business flag, the category's deductible flag).
#[derive(Debug, Default, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct TxTax {
    /// «Деловая»: overrides the account's flag.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub business: Option<bool>,
    /// «Это доход от деятельности?»; `None` = not sorted yet.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub income_kind: Option<IncomeKind>,
    /// «К вычету» (УСН 15 %): overrides the category's default (v35-q5).
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub deductible: Option<bool>,
    /// The supporting document, an attachment id.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub document_id: Option<String>,
    /// A tax payment's tag (v35-q6).
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub payment: Option<TaxPayment>,
    /// The taxes the receipt of a purchase shows (receipt-tax-cashback, D13); empty = none.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    #[cfg_attr(feature = "ts", ts(as = "Option<Vec<PurchaseTax>>", optional))]
    pub purchase: Vec<PurchaseTax>,
    /// The tax the payer withheld from an income (receipt-tax-cashback, D16); `None` = nothing withheld.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub withheld: Option<Withheld>,
}

/// The category of an account's opening balance: money the account already had, never income (ADR 07).
pub const OPENING_BALANCE_CATEGORY: &str = "opening_balance";

/// An account's opening balance: not an income or an expense of the year.
pub fn is_opening_balance(categories: &[String]) -> bool {
    categories
        .iter()
        .any(|category| category == OPENING_BALANCE_CATEGORY)
}

impl TxTax {
    /// Business: the operation's own mark, else its account's.
    pub fn business_or(tax: Option<&Self>, account_business: bool) -> bool {
        tax.and_then(|tax| tax.business).unwrap_or(account_business)
    }

    /// Deductible: the operation's own mark, else its category's default (v35-q5).
    pub fn deductible_or(tax: Option<&Self>, category_default: bool) -> bool {
        tax.and_then(|tax| tax.deductible)
            .unwrap_or(category_default)
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn personal_taxes_saved_without_a_method_read_as_fifo() {
        let old: PersonalTaxes =
            serde_json::from_str(r#"{"crypto":true,"crypto_rate":"13"}"#).unwrap();
        assert_eq!(old.crypto_method, CryptoMethod::Fifo);
        let chosen: PersonalTaxes =
            serde_json::from_str(r#"{"crypto_method":"average_cost"}"#).unwrap();
        assert_eq!(chosen.crypto_method, CryptoMethod::AverageCost);
        assert_eq!(
            serde_json::to_value(CryptoMethod::AverageCost).unwrap(),
            CryptoMethod::AverageCost.key()
        );
    }

    #[test]
    fn tx_tax_reads_the_account_and_the_category_defaults_unless_marked() {
        assert!(!TxTax::business_or(None, false));
        assert!(TxTax::business_or(None, true));
        let personal = TxTax {
            business: Some(false),
            ..TxTax::default()
        };
        assert!(
            !TxTax::business_or(Some(&personal), true),
            "«Деловая» off on a business account"
        );
        assert!(TxTax::deductible_or(None, true));
        let refused = TxTax {
            deductible: Some(false),
            ..TxTax::default()
        };
        assert!(!TxTax::deductible_or(Some(&refused), true));
        assert_eq!(serde_json::to_string(&TxTax::default()).unwrap(), "{}");
    }

    #[test]
    fn taxes_are_off_by_default_with_the_reserve_off_too() {
        let settings = TaxSettings::default();
        assert!(!settings.enabled);
        assert_eq!(settings.regime, TaxRegime::None);
        assert!(
            !settings.reserve.enabled,
            "v35-q3: the reserve is off until the user turns it on"
        );
        assert_eq!(settings.reserve.percent, amount("6"), "v35-q2");
        assert_eq!(settings.reserve.extra_threshold, amount("300000"), "v35-q2");
    }

    #[test]
    fn taxes_a_year_reads_the_built_in_values_until_the_user_saves_it() {
        let mut settings = TaxSettings::default();
        assert_eq!(settings.year(2026).fixed_contributions, amount("57390"));
        let mut own = TaxYear::built_in(2026);
        own.usn_income_rate = amount("4");
        settings.years.insert(2026, own.clone());
        own.checked_on = Some("2026-12-01".into());
        settings.years.insert(2026, own);
        assert_eq!(settings.year(2026).usn_income_rate, amount("4"));
        assert_eq!(settings.year(2027).usn_income_rate, amount("6"));
    }

    #[test]
    fn taxes_built_in_contributions_and_the_cap_follow_the_year() {
        let of = |year: i32| {
            let values = TaxYear::built_in(year);
            (values.fixed_contributions, values.extra_cap)
        };
        assert_eq!(of(2025), (amount("53658"), amount("300888")));
        assert_eq!(of(2026), (amount("57390"), amount("321818")));
        assert_eq!(of(2027), (amount("61154"), amount("343765")));
    }

    #[test]
    fn taxes_a_year_without_the_laws_figures_asks_to_check_the_rates_until_confirmed() {
        let mut settings = TaxSettings::default();
        assert!(settings.rates_confirmed(2026));
        assert!(!settings.rates_confirmed(2027));
        assert!(!settings.rates_confirmed(2024));
        let mut own = TaxYear::built_in(2027);
        own.checked_on = Some("2026-12-02".into());
        settings.years.insert(2027, own);
        assert!(settings.rates_confirmed(2027));
    }

    #[test]
    fn taxes_a_saved_year_without_a_cap_reads_the_built_in_one() {
        let mut settings = TaxSettings::default();
        let mut own = TaxYear::built_in(2026);
        own.extra_cap = Amount::ZERO;
        settings.years.insert(2026, own);
        assert_eq!(settings.year(2026).extra_cap, amount("321818"));
    }

    #[test]
    fn taxes_a_deadline_on_a_day_off_moves_to_the_next_working_day() {
        let saturday = TaxDate::of(4, 25, false);
        assert_eq!(saturday.in_year(2026), "2026-04-27");
        let holiday = TaxDate::of(5, 1, false);
        assert_eq!(holiday.in_year(2026), "2026-05-04");
        let next_year_sunday = TaxDate::of(3, 28, true);
        assert_eq!(next_year_sunday.in_year(2026), "2027-03-29");
    }

    #[test]
    fn taxes_deadlines_fall_in_the_tax_year_or_the_next() {
        let built_in = TaxYear::built_in(2026);
        assert_eq!(built_in.fixed_due.in_year(2026), "2026-12-28");
        assert_eq!(built_in.extra_due.in_year(2026), "2027-07-01");
        assert_eq!(built_in.tax_due.in_year(2026), "2027-04-28");
    }

    #[test]
    fn taxes_round_trip_through_json_and_an_empty_object_reads_the_defaults() {
        let mut settings = TaxSettings {
            enabled: true,
            regime: TaxRegime::UsnIncome,
            ..TaxSettings::default()
        };
        settings.years.insert(2026, TaxYear::built_in(2026));
        settings.requisites.inn = "771234567890".into();
        let json = serde_json::to_string(&settings).unwrap();
        assert_eq!(
            serde_json::from_str::<TaxSettings>(&json).unwrap(),
            settings
        );
        assert_eq!(
            serde_json::from_str::<TaxSettings>("{}").unwrap(),
            TaxSettings::default()
        );
        // The release format (MessagePack with names) keeps the year keys and the amounts.
        let packed = rmp_serde::to_vec_named(&settings).unwrap();
        assert_eq!(
            rmp_serde::from_slice::<TaxSettings>(&packed).unwrap(),
            settings
        );
    }
}
