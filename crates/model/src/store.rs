use serde::{Deserialize, Serialize};

use crate::chain::Chain;

/// What kind of container a store represents. The sidebar groups wallets by
/// it, and it decides which sub-accounts, settings and automations apply.
#[derive(Default, Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum StoreKind {
    /// The single cash wallet, created with the vault.
    #[default]
    Cash,
    Bank,
    /// A self-custody crypto wallet (hot or cold, see [`Custody`]).
    Crypto,
    /// CEX (e.g. Bybit). Carries the exchange profile and its terminal.
    Exchange,
    /// Non-financial property valued by hand: a flat, a car, a collection.
    Property,
    /// A bonus or loyalty programme: points with a value per point.
    Loyalty,
    /// Money owed: a mortgage, a loan. Its balance is negative.
    Liability,
}

impl StoreKind {
    /// Sidebar order.
    pub const ALL: [StoreKind; 7] = [
        Self::Cash,
        Self::Bank,
        Self::Crypto,
        Self::Exchange,
        Self::Property,
        Self::Loyalty,
        Self::Liability,
    ];

    /// How many top-level wallets of this kind may exist.
    pub fn max_roots(self) -> Option<usize> {
        match self {
            Self::Cash => Some(1),
            _ => None,
        }
    }

    /// Crypto wallets and exchanges: hidden while the vault keeps no crypto.
    pub fn is_crypto(self) -> bool {
        matches!(self, Self::Crypto | Self::Exchange)
    }

    /// Whether the user creates wallets of this kind (cash comes with the vault).
    pub fn user_creatable(self) -> bool {
        !matches!(self, Self::Cash)
    }

    /// Sub-account types a new sub-account of this kind is offered as.
    pub fn sub_types(self) -> &'static [SubType] {
        use SubType::*;
        match self {
            Self::Cash => &[Pocket],
            // A card is a bank account: one type for both.
            Self::Bank => &[Card, Deposit, Savings, Pds, CreditCard],
            Self::Crypto => &[Token],
            // Bybit's own split: Funding, Unified Trading (spot and
            // derivatives together), Earn.
            Self::Exchange => &[Funding, Unified, Earn],
            Self::Property | Self::Loyalty | Self::Liability => &[],
        }
    }

    /// Every sub-account type a wallet of this kind may hold: what it offers
    /// plus the older types it used to offer (a separate account next to the
    /// card, spot and futures next to the unified account, a pair).
    pub fn admits_sub_type(self, sub_type: SubType) -> bool {
        use SubType::*;
        self.sub_types().contains(&sub_type)
            || matches!(
                (self, sub_type),
                (Self::Bank, Account) | (Self::Exchange, Spot | Futures | Pair)
            )
    }

    /// Ready-made automations a wallet of this kind offers.
    pub fn automation_presets(self) -> &'static [crate::planning::AutomationPreset] {
        use crate::planning::AutomationPreset::*;
        match self {
            Self::Cash => &[Expense, TopUp],
            Self::Bank => &[Salary, CardPayment, ToSavings, DepositInterest],
            Self::Crypto => &[DcaBuy, StakingReward],
            Self::Exchange => &[DcaBuy, MarketTransfer],
            Self::Property => &[RentIncome, PropertyTax, Insurance, Utilities],
            Self::Loyalty => &[],
            Self::Liability => &[LoanPayment],
        }
    }

    /// What the money in a top-level wallet of this kind is for by default.
    pub fn default_purpose(self) -> Purpose {
        match self {
            Self::Cash | Self::Bank => Purpose::Everyday,
            // Points are kept, not spent from the daily budget.
            Self::Loyalty => Purpose::Savings,
            Self::Crypto | Self::Exchange | Self::Property | Self::Liability => Purpose::Investment,
        }
    }
}

#[derive(Default, Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum Custody {
    #[default]
    Hot,
    Cold,
}

/// A sub-account template. Which ones a wallet offers depends on its kind,
/// see [`StoreKind::sub_types`].
#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum SubType {
    /// Cash in one currency.
    Pocket,
    Card,
    Account,
    Deposit,
    Savings,
    /// A credit card: carries [`LiabilityTerms`], may go negative.
    CreditCard,
    /// One token on one network.
    Token,
    /// Long-term savings programme (ПДС): savings with state co-financing.
    Pds,
    Spot,
    Futures,
    Earn,
    /// A trading pair such as BTCUSDT: holds both sides, converts both ways.
    Pair,
    /// An exchange's funding account (Bybit "Funding account"): deposits,
    /// withdrawals, P2P, transfers between accounts — coins only.
    Funding,
    /// A unified trading account (Bybit UTA): spot and derivatives together.
    Unified,
}

impl SubType {
    /// Which binding shape this template requires.
    pub fn binding_shape(self) -> BindingShape {
        match self {
            Self::Spot => BindingShape::Market(MarketKind::Spot),
            Self::Futures => BindingShape::Market(MarketKind::Futures),
            Self::Earn => BindingShape::Market(MarketKind::Earn),
            Self::Funding => BindingShape::Market(MarketKind::Funding),
            Self::Unified => BindingShape::Market(MarketKind::Unified),
            Self::Pair => BindingShape::Pair,
            _ => BindingShape::Asset,
        }
    }

    pub fn default_purpose(self) -> Option<Purpose> {
        match self {
            Self::Deposit | Self::Savings | Self::Pds => Some(Purpose::Savings),
            Self::Card | Self::CreditCard | Self::Account | Self::Pocket => Some(Purpose::Everyday),
            _ => None,
        }
    }

    pub fn is_credit(self) -> bool {
        matches!(self, Self::CreditCard)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum MarketKind {
    Spot,
    Futures,
    Earn,
    Funding,
    Unified,
}

/// The binding shape a sub-account type expects (see [`Binding`]).
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum BindingShape {
    Asset,
    Pair,
    Market(MarketKind),
}

/// What a sub-account is locked to. A top-level wallet is always `Any`.
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum Binding {
    #[default]
    Any,
    /// Exactly one currency or token.
    Asset(AssetRef),
    /// Both sides of a pair, in either direction.
    Pair {
        base: AssetRef,
        quote: AssetRef,
    },
    Market(MarketKind),
}

impl Binding {
    pub fn shape(&self) -> Option<BindingShape> {
        match self {
            Self::Any => None,
            Self::Asset(_) => Some(BindingShape::Asset),
            Self::Pair { .. } => Some(BindingShape::Pair),
            Self::Market(market) => Some(BindingShape::Market(*market)),
        }
    }

    /// Whether `asset` may sit in a store with this binding.
    pub fn admits(&self, asset: &AssetRef) -> bool {
        match self {
            Self::Any => true,
            Self::Asset(bound) => same_asset(bound, asset),
            Self::Pair { base, quote } => same_asset(base, asset) || same_asset(quote, asset),
            Self::Market(MarketKind::Spot | MarketKind::Earn | MarketKind::Funding) => {
                !asset.is_derivative()
            }
            // Margin can be any coin (inverse contracts), positions are perps;
            // a unified account holds coins and positions side by side.
            Self::Market(MarketKind::Futures | MarketKind::Unified) => true,
        }
    }
}

/// Same asset for binding purposes: the cache key when both sides have one
/// that identifies them, else the ticker on the same network.
fn same_asset(left: &AssetRef, right: &AssetRef) -> bool {
    if left.key() == right.key() {
        return true;
    }
    left.symbol.eq_ignore_ascii_case(&right.symbol)
        && (left.chain.is_none() || right.chain.is_none() || left.chain == right.chain)
        && !left.is_derivative()
        && !right.is_derivative()
}

/// What the money in a wallet is for. Replaces the old «count in budget»
/// switch: only everyday money is in the daily budget.
#[derive(Default, Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum Purpose {
    /// Money to live on: its spending and income are in the daily budget.
    #[default]
    Everyday,
    /// Put aside: moving money here is saving, not spending.
    Savings,
    /// Trading and price swings never touch the budget; counted in net worth.
    Investment,
    /// Not the user's money (a tax reserve, a friend's cash): neither in the
    /// budget nor in net worth.
    Transit,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum LiabilityKind {
    Mortgage,
    Loan,
    CreditCard,
    Installment,
    Other,
}

/// Terms of a `liability` store or a credit card. Informational, except
/// `limit`, which caps what an automation may charge to a credit card.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct LiabilityTerms {
    pub kind: LiabilityKind,
    /// Annual interest rate in percent.
    pub rate: Option<kopek_base::Amount>,
    /// Credit limit, in the store's currency.
    pub limit: Option<kopek_base::Amount>,
    /// Day of the month the mandatory payment is due (1–31).
    pub due_day: Option<u8>,
    pub monthly_payment: Option<kopek_base::Amount>,
}

#[derive(Default, Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum PropertyCategory {
    /// A home: a flat or a house. New records write this one.
    #[default]
    Flat,
    /// Older vaults only: shown and treated as a home, never offered.
    House,
    Car,
    Land,
    Other,
}

impl PropertyCategory {
    /// A flat and a house are one type, «home».
    pub fn is_home(self) -> bool {
        matches!(self, Self::Flat | Self::House)
    }

    /// Ready-made automations an object of this type offers.
    pub fn automation_presets(self) -> &'static [crate::planning::AutomationPreset] {
        use crate::planning::AutomationPreset::*;
        match self {
            Self::Flat | Self::House => &[RentIncome, Insurance, Utilities],
            Self::Car => &[Insurance, VehicleService, Fuel],
            Self::Land => &[PropertyTax],
            Self::Other => &[Expense],
        }
    }
}

/// What the app knows about a car: its papers, insurance and service.
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct CarInfo {
    /// Make and model, free text.
    pub model: String,
    pub year: Option<u16>,
    /// Licence plate.
    pub plate: String,
    /// `YYYY-MM-DD` the compulsory insurance (ОСАГО) ends.
    pub osago_until: Option<String>,
    /// `YYYY-MM-DD` the voluntary insurance (КАСКО) ends.
    pub kasko_until: Option<String>,
    /// `YYYY-MM-DD` the next service is due.
    pub service_due_at: Option<String>,
    /// Mileage the next service is due at, km.
    pub service_due_km: Option<u32>,
    /// Months between services; «service done» moves the date by it.
    pub service_interval_months: Option<u16>,
    /// Kilometres between services; «service done» moves the mileage by it.
    pub service_interval_km: Option<u32>,
    /// Last known mileage, km, and the `YYYY-MM-DD` it was read.
    pub mileage_km: Option<u32>,
    pub mileage_at: Option<String>,
    /// What was done to the car, oldest first (ADR 09); syncs per entry by `id`.
    #[serde(skip_serializing_if = "Vec::is_empty")]
    #[cfg_attr(feature = "ts", ts(optional, as = "Option<Vec<ServiceEntry>>"))]
    pub service_log: Vec<ServiceEntry>,
    /// The compulsory insurance with its price (ADR 09); `osago_until` mirrors `valid_to`.
    #[serde(skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub osago: Option<Osago>,
}

/// One line of a car's service log (ADR 09): «ТО-4 · 12 октября · 84 200 км · −18 400 ₽».
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct ServiceEntry {
    pub id: String,
    /// `YYYY-MM-DD`.
    pub date: String,
    /// The odometer at the service, km; `None` when it was not read.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub mileage: Option<u32>,
    #[cfg_attr(feature = "ts", ts(optional))]
    pub amount: Option<kopek_base::Amount>,
    /// Currency code of `amount`, lowercase.
    pub currency: String,
    /// What was done, free text («ТО-4: масло, фильтры»).
    pub work: String,
    /// The payment of the service, linked to the car, when it was paid here.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub transaction_id: Option<String>,
}

/// The compulsory insurance of a car (ADR 09).
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(default)]
pub struct Osago {
    #[cfg_attr(feature = "ts", ts(optional))]
    pub amount: Option<kopek_base::Amount>,
    pub currency: String,
    /// `YYYY-MM-DD` it ends.
    #[cfg_attr(feature = "ts", ts(optional))]
    pub valid_to: Option<String>,
}

impl CarInfo {
    /// Kilometres before the service is due by mileage counts as «due».
    pub const SERVICE_KM_AHEAD: u32 = 1000;

    /// Whether the mileage alone says the service is due now.
    pub fn service_due_by_km(&self) -> bool {
        match (self.service_due_km, self.mileage_km) {
            (Some(due), Some(now)) => due.saturating_sub(now) < Self::SERVICE_KM_AHEAD,
            _ => false,
        }
    }
}

/// What a programme's points are called on screen: "1 240 points", "2 coupons".
#[derive(Default, Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum LoyaltyUnit {
    #[default]
    Points,
    Miles,
    Coupons,
}

/// A bonus programme: its points and what one point is worth.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct LoyaltyInfo {
    /// Ticker of the points, unique among the user's programmes (`СПАСИБО`, `МИЛИ`).
    pub points_symbol: String,
    /// What one point is worth in `currency`.
    pub point_value: kopek_base::Amount,
    pub currency: String,
    /// `YYYY-MM-DD` the next batch of points burns, if the programme has one.
    #[serde(default)]
    pub expires_at: Option<String>,
    #[serde(default)]
    pub expiring_points: Option<kopek_base::Amount>,
    /// What the programme knows the user by: a phone, a card number, an account.
    #[serde(default)]
    pub login: Option<String>,
    /// Cards whose purchases earn the points; the first is the default source.
    #[serde(default)]
    pub source_store_ids: Vec<String>,
    /// How the points are named; older programmes read as points.
    #[serde(default)]
    pub unit: LoyaltyUnit,
}

impl LoyaltyInfo {
    /// The asset the programme's points are booked as.
    pub fn asset(&self, programme: &str) -> AssetRef {
        let symbol = self.points_symbol.trim().to_uppercase();
        AssetRef {
            symbol: symbol.clone(),
            name: programme.to_string(),
            coingecko_id: None,
            chain: None,
            contract: None,
            quote: symbol,
        }
    }
}

/// What a property is. Its value comes from manual prices; expenses
/// (utilities) point at it through `UtilityItem.property_id`.
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct PropertyInfo {
    pub category: PropertyCategory,
    pub address: String,
    /// Square metres, informational.
    pub area: Option<kopek_base::Amount>,
    /// YYYY-MM-DD.
    pub purchased_at: Option<String>,
    pub purchase_price: Option<kopek_base::Amount>,
    pub currency: String,
    /// Day of the month the utilities are usually paid (1–31), all at once.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub utilities_pay_day: Option<u8>,
    /// A car's papers, insurance and service; only for [`PropertyCategory::Car`].
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub car: Option<CarInfo>,
    /// How the value moves after the last valuation (plan G3); none = it stays.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub revalue: Option<RevalueRule>,
    /// A home the user rents (owner Q100): not an asset, so no purchase,
    /// valuation or revaluation; only a home can be rented.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    #[cfg_attr(feature = "ts", ts(as = "Option<bool>", optional))]
    pub rented: bool,
}

impl PropertyInfo {
    /// A rented home (only a home can be one).
    pub fn is_rented(&self) -> bool {
        self.rented && self.category.is_home()
    }

    /// What is kept of the facts as saved: a rented home drops its purchase
    /// and revaluation, any other kind is never rented.
    pub fn normalized(mut self) -> Self {
        if self.is_rented() {
            self.purchase_price = None;
            self.purchased_at = None;
            self.revalue = None;
        } else {
            self.rented = false;
        }
        self
    }
}

/// Automatic revaluation from the last valuation onwards, month by month.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct RevalueRule {
    /// Percent a year; none = the inflation of the valuation's currency.
    #[serde(default)]
    pub pct_per_year: Option<kopek_base::Amount>,
    /// The value the rule stops at; required when the percent is negative.
    #[serde(default)]
    pub floor: Option<RevalueFloor>,
}

/// Where depreciation stops.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(tag = "kind", rename_all = "snake_case")]
pub enum RevalueFloor {
    /// A unit price in the property's currency.
    Amount { amount: kopek_base::Amount },
    /// Percent of the purchase price.
    PctOfPurchase { pct: kopek_base::Amount },
}

impl RevalueRule {
    /// The rule a new object of a type starts with (decision 45): a car loses
    /// 10% a year down to a fifth of its price, a home and land follow
    /// inflation, anything else keeps its value.
    pub fn default_for(category: PropertyCategory) -> Option<Self> {
        match category {
            PropertyCategory::Car => Some(Self {
                pct_per_year: Some(kopek_base::Amount::new(rust_decimal::Decimal::from(-10))),
                floor: Some(RevalueFloor::PctOfPurchase {
                    pct: kopek_base::Amount::new(rust_decimal::Decimal::from(20)),
                }),
            }),
            PropertyCategory::Flat | PropertyCategory::House | PropertyCategory::Land => {
                Some(Self {
                    pct_per_year: None,
                    floor: None,
                })
            }
            PropertyCategory::Other => None,
        }
    }
}

#[derive(Default, Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
#[serde(rename_all = "snake_case")]
pub enum ExchangeProvider {
    #[default]
    Bybit,
    Binance,
    Okx,
}

impl ExchangeProvider {
    /// Whether the app can talk to this exchange yet (others show as «soon»).
    pub fn supported(self) -> bool {
        matches!(self, Self::Bybit)
    }
}

/// One indicator on the terminal chart.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct IndicatorCfg {
    /// e.g. `ema`, `sma`, `rsi`.
    pub kind: String,
    pub period: u32,
}

/// Terminal panels' layout, as the UI left it.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct TerminalLayout {
    pub show_watchlist: bool,
    /// Watchlist width in pixels.
    pub watchlist_width: u32,
}

impl Default for TerminalLayout {
    fn default() -> Self {
        Self {
            show_watchlist: true,
            watchlist_width: 240,
        }
    }
}

/// Everything the trading terminal of one exchange remembers. It lives in the
/// exchange wallet, so two exchanges keep two independent terminals.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct TerminalState {
    pub watchlist: Vec<String>,
    pub active_symbol: Option<String>,
    pub timeframe: String,
    pub indicators: Vec<IndicatorCfg>,
    /// Symbol → the drawing manager's JSON export.
    pub drawings: std::collections::BTreeMap<String, String>,
    pub layout: TerminalLayout,
}

impl Default for TerminalState {
    fn default() -> Self {
        Self {
            watchlist: vec!["BTCUSDT".into(), "ETHUSDT".into()],
            active_symbol: None,
            timeframe: "1h".into(),
            indicators: Vec::new(),
            drawings: std::collections::BTreeMap::new(),
            layout: TerminalLayout::default(),
        }
    }
}

/// Upper bound on one symbol's drawings JSON; the vault is re-encrypted on
/// every save, so a runaway chart must not bloat it.
pub const MAX_DRAWINGS_JSON: usize = 256 * 1024;

/// The exchange a wallet stands for, plus its terminal. Keys are kept apart in
/// `VaultDoc.exchange_keys` so secrets never travel with the store.
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct ExchangeProfile {
    pub provider: ExchangeProvider,
    /// Background import interval; 0 = off.
    pub import_interval_sec: u32,
    #[serde(default)]
    pub terminal: TerminalState,
    /// What an import brings in and where it books it.
    #[serde(default)]
    pub import: ImportSettings,
}

fn yes() -> bool {
    true
}

/// What an exchange import brings in and where it books it: set up after the
/// key is saved. The defaults are what the import did before these settings.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct ImportSettings {
    /// Spot and futures fills.
    #[serde(default = "yes")]
    pub trades: bool,
    /// Moves between the exchange's own accounts.
    #[serde(default = "yes")]
    pub transfers: bool,
    /// Earn payouts.
    #[serde(default = "yes")]
    pub earn: bool,
    /// Book new operations at once instead of staging them for confirmation.
    #[serde(default)]
    pub auto_confirm: bool,
    /// When the ledger and the exchange disagree after everything is booked,
    /// a correction sets the exchange's live balance.
    #[serde(default = "yes")]
    pub auto_reconcile: bool,
    /// Only these coins (upper case); empty = every coin.
    #[serde(default)]
    pub coins: Vec<String>,
    /// Nothing older than this moment (RFC3339) is imported.
    #[serde(default)]
    pub since: Option<String>,
    /// Category of each kind of operation; `None` = the built-in one.
    #[serde(default)]
    pub categories: ImportCategories,
    /// Where each exchange account books; an account not listed goes to the
    /// sub-account bound to it (as before).
    #[serde(default)]
    pub accounts: Vec<ImportAccountRoute>,
}

impl Default for ImportSettings {
    fn default() -> Self {
        Self {
            trades: true,
            transfers: true,
            earn: true,
            auto_confirm: false,
            auto_reconcile: true,
            coins: Vec::new(),
            since: None,
            categories: ImportCategories::default(),
            accounts: Vec::new(),
        }
    }
}

#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct ImportCategories {
    #[serde(default)]
    pub trades: Option<String>,
    #[serde(default)]
    pub transfers: Option<String>,
    #[serde(default)]
    pub earn: Option<String>,
}

/// One exchange account (Bybit `FUND`, `UNIFIED`, `EARN`) and the wallet it
/// books in; `store_id: None` = this account is not imported at all.
#[derive(Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct ImportAccountRoute {
    pub account: String,
    #[serde(default)]
    pub store_id: Option<String>,
}

pub use kopek_base::limits::MAX_STORE_DEPTH;

/// A "store"/"platform" (a vault-level container) — a portfolio container.
/// Important: a store is NOT an asset — it holds holdings (`Holding`).
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct Store {
    pub id: String,
    pub name: String,
    pub kind: StoreKind,
    /// CSS-friendly accent color for the UI (hex, e.g. `#0ea5e9`).
    pub color: String,
    pub archived: bool,
    /// Free-form description shown in the UI.
    pub note: String,
    /// Parent store ID for sub-accounts; `None` for a top-level wallet. A
    /// sub-account has its parent's kind, see `MAX_STORE_DEPTH`.
    #[serde(default)]
    pub parent_id: Option<String>,
    /// Sub-account template; `None` on a top-level wallet.
    #[serde(default)]
    pub sub_type: Option<SubType>,
    /// What a sub-account may hold; `Any` on a top-level wallet.
    #[serde(default)]
    pub binding: Binding,
    #[serde(default)]
    pub purpose: Purpose,
    /// Saved contact this wallet belongs to (an exchanger, a bank). Top-level only.
    pub contact_id: Option<String>,
    /// Loan terms; on `liability` stores and credit cards.
    pub liability: Option<LiabilityTerms>,
    /// Crypto wallets only.
    #[serde(default)]
    pub custody: Option<Custody>,
    /// Property wallets only.
    #[serde(default)]
    pub property: Option<PropertyInfo>,
    /// A loan secured by a property (mortgage → flat).
    #[serde(default)]
    pub secured_by: Option<String>,
    /// Exchange wallets only (top level).
    #[serde(default)]
    pub exchange: Option<ExchangeProfile>,
    /// An exchange's futures sub-account: the coin its margin is kept in
    /// (USDT for linear contracts, the coin itself for inverse ones).
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub margin: Option<AssetRef>,
    /// Loyalty wallets: the programme's points and what a point is worth.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub loyalty: Option<LoyaltyInfo>,
    /// Savings accounts, term deposits and ПДС: rate history and terms.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub deposit: Option<crate::deposit::DepositTerms>,
    /// Portfolio basket of everything held here unless an asset has its own (plan F).
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub asset_class: Option<String>,
    /// The crypto module's account this wallet shows, when the wallet is driven
    /// by the engine: a connected public address (`StoreKind::Crypto`) or an
    /// exchange read through its API key (`StoreKind::Exchange`).
    ///
    /// A wallet with this set holds no hand-made operations at all: the engine
    /// reads the chain and writes `crypto_events`, and the interface switches
    /// off everything that would create, edit or delete an operation here. The
    /// field is what tells every screen and check which wallets those are
    /// (decision P5 of 2026-11-11).
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub crypto_account_id: Option<String>,
    /// A parent that holds no money of its own, only its sub-accounts do (the
    /// «Основной» line switched off, Q61). The default `false` keeps the money
    /// a wallet has always held on itself. While set, no operation is booked
    /// on the wallet itself (V17); it is set only on an own balance of zero.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(as = "Option<bool>", optional))]
    pub group_only: bool,
    /// Q72: the currency the account is kept in (an upper-case code, `THB`),
    /// chosen when it was made or in its settings. It is what an empty account
    /// reads in until money lands on it; `None` on wallets made before it.
    #[serde(default)]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub currency: Option<String>,
    /// A business account (redesign v3.5, ADR 07, v35-q1): its money is out of «Можно потратить» until a transfer
    /// to a personal account («Вывод на личные») brings it in, and that transfer reads as income there.
    #[serde(default, skip_serializing_if = "std::ops::Not::not")]
    #[cfg_attr(feature = "ts", ts(as = "Option<bool>", optional))]
    pub business: bool,
    /// Where the account is kept, an ISO code (`AE`); `None` reads as the user's tax country (v35-q7: foreign accounts).
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub country: Option<String>,
    /// The cashback rule of a card or account (receipt-tax-cashback D6); `None` = the card earns nothing proposed.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub cashback: Option<crate::cashback::CashbackRule>,
    /// Paying in another currency (card-fx D4): the currency Quick add opens in and the card's conversion fee;
    /// `None` = nothing set. Inherited from the parent account like the cashback rule.
    #[serde(default, skip_serializing_if = "Option::is_none")]
    #[cfg_attr(feature = "ts", ts(optional))]
    pub foreign_spend: Option<crate::foreign_spend::ForeignSpend>,
}

impl Store {
    pub fn new(name: &str, kind: StoreKind, color: &str) -> Self {
        Self {
            id: uuid::Uuid::new_v4().to_string(),
            name: name.trim().to_string(),
            kind,
            color: color.to_string(),
            purpose: kind.default_purpose(),
            custody: (kind == StoreKind::Crypto).then_some(Custody::Hot),
            ..Self::default()
        }
    }

    pub fn with_parent(mut self, parent_id: String) -> Self {
        self.parent_id = Some(parent_id);
        self
    }

    /// Whether this store's income and spending count in the daily budget.
    /// A loan never does: paying it off is a cost, its balance is not money.
    /// A business account never does either (v35-q1): its money is the business's.
    pub fn in_budget(&self) -> bool {
        self.purpose == Purpose::Everyday && self.kind != StoreKind::Liability && !self.business
    }

    /// Whether the balance may go below zero by design.
    pub fn is_debt(&self) -> bool {
        self.kind == StoreKind::Liability || self.liability.is_some()
    }
}

/// Which stores a query covers. The one way every report filters by wallet.
#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct StoreScope {
    /// Empty = every store.
    pub store_ids: Vec<String>,
    /// Expand each id to its whole subtree.
    pub include_children: bool,
}

impl Default for StoreScope {
    fn default() -> Self {
        Self {
            store_ids: Vec::new(),
            include_children: true,
        }
    }
}

impl StoreScope {
    pub fn store(id: &str, include_children: bool) -> Self {
        Self {
            store_ids: vec![id.to_string()],
            include_children,
        }
    }
}

/// A position of one asset inside one store (a store is not an asset).
#[derive(Default, Debug, Clone, PartialEq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct Holding {
    pub id: String,
    pub store_id: String,
    pub asset: AssetRef,
    pub quantity: kopek_base::Amount,
    /// Optional manual average cost basis per unit (in base currency).
    pub avg_cost: Option<kopek_base::Amount>,
}

#[derive(Default, Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[cfg_attr(feature = "ts", derive(ts_rs::TS))]
#[cfg_attr(feature = "schema", derive(schemars::JsonSchema))]
pub struct AssetRef {
    pub symbol: String,
    pub name: String,
    /// e.g. `bitcoin` — used by CoinGecko.
    pub coingecko_id: Option<String>,
    pub chain: Option<Chain>,
    /// Token contract address (for tokens on EVM/Solana-like networks).
    pub contract: Option<String>,
    /// `base` quote currency symbol for FX peers (e.g. `usd`, `eur`).
    /// For crypto this is the network quote (e.g. `btc`, `eth`).
    /// Kept authoritative for display only.
    pub quote: String,
}

impl AssetRef {
    pub fn crypto(symbol: &str, name: &str, coingecko_id: Option<&str>, chain: Chain) -> Self {
        Self {
            symbol: symbol.to_uppercase(),
            name: name.to_string(),
            coingecko_id: coingecko_id.map(|id| id.to_string()),
            chain: Some(chain),
            contract: None,
            quote: symbol.to_uppercase(),
        }
    }

    pub fn fiat(symbol: &str, name: &str) -> Self {
        Self {
            symbol: symbol.to_uppercase(),
            name: name.to_string(),
            coingecko_id: None,
            chain: Some(Chain::Fiat),
            contract: None,
            quote: symbol.to_uppercase(),
        }
    }

    pub fn is_fiat(&self) -> bool {
        self.chain == Some(Chain::Fiat)
    }

    /// Minor-unit digits an amount of this asset is rounded to: 2 for fiat, 8 otherwise.
    pub fn minor_places(&self) -> u32 {
        if self.is_fiat() { 2 } else { 8 }
    }

    pub fn is_crypto(&self) -> bool {
        !self.is_fiat()
    }

    /// A perpetual futures contract. It is held like an asset (the open
    /// position), but its notional is not the user's money, so it never counts
    /// in portfolio value.
    pub fn perp(exchange: &str, symbol: &str) -> Self {
        Self {
            symbol: symbol.to_uppercase(),
            name: symbol.to_uppercase(),
            coingecko_id: None,
            chain: None,
            contract: Some(format!("{PERP_PREFIX}{}", exchange.to_lowercase())),
            quote: symbol.to_uppercase(),
        }
    }

    /// The same asset as `other`: one cache key, or one ticker on the same (or
    /// an unnamed) network. A derivative is never the same as its coin.
    pub fn same_as(&self, other: &AssetRef) -> bool {
        same_asset(self, other)
    }

    pub fn is_derivative(&self) -> bool {
        self.contract
            .as_deref()
            .is_some_and(|contract| contract.starts_with(PERP_PREFIX))
    }

    /// Stable key used for price cache lookups.
    pub fn key(&self) -> String {
        if self.is_derivative() {
            // perp:{exchange}:{symbol}
            return format!(
                "{}:{}",
                self.contract.as_deref().unwrap_or_default(),
                self.symbol
            );
        }
        match (&self.coingecko_id, &self.chain, &self.contract) {
            (Some(_), Some(chain), Some(contract)) => {
                format!("token:{}:{}:{}", chain_key(chain), self.symbol, contract)
            }
            (Some(id), _, _) => format!("coin:{id}"),
            (None, Some(chain), Some(contract)) => {
                format!("token:{}:{}:{}", chain_key(chain), self.symbol, contract)
            }
            _ => format!(
                "{}:{}",
                if self.is_fiat() { "fiat" } else { "asset" },
                self.symbol
            ),
        }
    }
}

const PERP_PREFIX: &str = "perp:";

fn chain_key(chain: &Chain) -> &'static str {
    match chain {
        Chain::Fiat => "fiat",
        _ => chain.label(),
    }
}

#[cfg(test)]
mod group_only_tests {
    use super::Store;

    /// Rule 5: a wallet written before `group_only` existed keeps its own
    /// money (JSON in debug, MessagePack with field names in release).
    #[test]
    fn a_wallet_stored_without_the_flag_holds_its_own_money() {
        let old = serde_json::json!({
            "id": "bank", "name": "Bank", "kind": "bank", "color": "#000",
            "archived": false, "note": "", "contact_id": null, "liability": null,
        });
        let read: Store = serde_json::from_value(old.clone()).unwrap();
        assert!(!read.group_only);
        let packed = rmp_serde::to_vec_named(&old).unwrap();
        let unpacked: Store = rmp_serde::from_slice(&packed).unwrap();
        assert!(!unpacked.group_only);
    }
}

#[cfg(test)]
mod currency_tests {
    use super::Store;

    /// Rule 5: a wallet written before `currency` existed opens without one
    /// (JSON in debug, MessagePack with field names in release).
    #[test]
    fn a_wallet_stored_without_a_currency_has_none() {
        let old = serde_json::json!({
            "id": "bank", "name": "Bank", "kind": "bank", "color": "#000",
            "archived": false, "note": "", "contact_id": null, "liability": null,
        });
        let read: Store = serde_json::from_value(old.clone()).unwrap();
        assert_eq!(read.currency, None);
        let packed = rmp_serde::to_vec_named(&old).unwrap();
        let unpacked: Store = rmp_serde::from_slice(&packed).unwrap();
        assert_eq!(unpacked.currency, None);
    }
}
