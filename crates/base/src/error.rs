use thiserror::Error;

/// Errors surfaced across core (and mapped into Tauri errors by the app).
#[derive(Debug, Error)]
pub enum Error {
    #[error("wrong password or corrupted vault file")]
    Secret,

    #[error("vault file already exists: {0}")]
    AlreadyExists(String),

    #[error("vault file not found: {0}")]
    NotFound(String),

    /// The text is a contract with `src/shared/lib/vault-error.ts`, which tells
    /// this generic error from `LegacyVault` by it; a test pins it.
    #[error("unsupported vault file/version")]
    Unsupported,

    /// A vault file of a format this build no longer reads; the text says
    /// which format it is and what to do.
    #[error("{0}")]
    LegacyVault(String),

    #[error("serialization error: {0}")]
    Serialize(String),

    #[error("deserialization error: {0}")]
    Deserialize(String),

    #[error("crypto error: {0}")]
    Crypto(String),

    #[error("io error: {0}")]
    Io(String),

    #[error("network error: {0}")]
    Network(String),

    #[error("invalid input: {0}")]
    InvalidInput(String),

    #[error("tx hash malformed: {0}")]
    TxHashMalformed(String),

    #[error("tx hash network mismatch: {0}")]
    TxHashNetworkMismatch(String),

    #[error("pricing: {0}")]
    Pricing(String),

    #[error("not found: {0}")]
    Missing(String),

    #[error("store is archived: {0}")]
    Archived(String),

    /// A contact that operations, wallets or shared events still refer to
    /// cannot be deleted (archive it, or unlink it first).
    #[error(
        "the contact is used by operations, wallets or shared events; archive it, or unlink it first"
    )]
    ContactInUse,

    /// An account that operations or other records still name cannot be
    /// deleted; the user is offered to archive it instead.
    #[error("store is still used by other records; archive it instead")]
    StoreInUse,

    #[error("vault is locked")]
    RequiresUnlock,

    #[error("{0}")]
    StoreTree(StoreTreeViolation),

    #[error("{0}")]
    WalletRule(WalletRule),

    #[error("{0}")]
    CategoryTree(CategoryTreeViolation),

    /// A filled requisite of a company contact fails its country's check
    /// (spec «Typed contacts»); the message starts with the field.
    #[error("{0}")]
    Requisite(crate::requisite::RequisiteViolation),

    /// The file is from before the transaction-model schema break; there is no converter.
    #[error("vault was written by an earlier version of the app: {0}")]
    IncompatibleVault(String),

    /// An automation would overdraw its source (plan D26); the text names the
    /// store, the asset and both amounts.
    #[error("insufficient funds: {0}")]
    InsufficientFunds(String),

    /// A query would return more than the UI can draw; narrow the filter.
    #[error("too large: {0}")]
    TooLarge(String),

    /// No exchange rate of this currency is known for the moment asked; the
    /// UI fetches one (`ensure_fx`) or asks for the price in another currency.
    #[error("no exchange rate for {0}")]
    FxMissing(String),

    /// The vault is open in another app instance (see `storage::VaultLock`).
    #[error("vault is open in another window: {0}")]
    VaultBusy(String),

    /// The vault and its external copy both changed since the last sync
    /// (see `vault_io::mirror`); the user picks which one to keep.
    #[error("the vault and its external copy both changed: {0}")]
    SyncConflict(String),

    /// Device-to-device sync could not go on (the reason is the code).
    #[error("device sync: {0:?}")]
    PeerSync(PeerSyncFailure),

    /// The sandbox refused: a path outside its folder, or something that is
    /// switched off in it (sync, handing the vault over, cloud sources).
    #[error("sandbox: {0}")]
    Sandbox(String),

    /// The vault asks for more memory to derive its key than this device can
    /// give. The file is not damaged and the password was not tried: the
    /// vault opens on a device with more memory.
    #[error("this device does not have enough memory to open the vault: {0}")]
    VaultTooHeavy(String),

    /// Q99: money comes into a term deposit after its top-up window closed;
    /// `until` is the window's last day (`YYYY-MM-DD`), `store` the deposit's name.
    #[error("the deposit takes top-ups only until {until}: {store}")]
    DepositTopupClosed { store: String, until: String },

    /// The action needs security level 3 (exchange API keys live only there).
    #[error("this needs security level 3")]
    SecurityLevelRequired,

    /// The exchange key may trade or withdraw; only a read-only key is kept.
    #[error("the exchange key has trade or withdraw permissions")]
    ExchangeKeyNotReadOnly,

    /// The exchange refused the key itself (invalid key, wrong secret, no
    /// permission, IP not whitelisted); the message keeps the exchange code.
    #[error("the exchange rejected the key: {0}")]
    ExchangeKeyRejected(String),

    /// Too many wrong PINs in a row: the next try is allowed in `secs`
    /// seconds. This only slows guessing in the app; it does not protect a
    /// copied file.
    #[error("too many wrong PINs, try again in {secs} s")]
    PinRetryLater { secs: u32 },

    /// A new level-2 PIN must be at least six digits and digits only.
    #[error("the PIN must be at least {} digits", crate::limits::MIN_PIN_DIGITS)]
    PinFormat,

    /// A level-3 password must be at least 16 characters and not weak.
    #[error("the password is too short or too weak for level 3")]
    PasswordTooWeak,

    /// The change would protect the vault more cheaply than it may be: it
    /// holds crypto-module data (stage 1: exchange keys on this device), or a
    /// copy from elsewhere is at a lower level than the vault here.
    #[error("this would lower the vault's protection")]
    SecurityDowngradeRefused,
}

/// A wallet-tree rule a write would break. Each one has its own IPC code so
/// the UI can say *which* rule, in the user's language.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Error)]
pub enum StoreTreeViolation {
    #[error("a store cannot be nested inside itself or its own sub-accounts")]
    Cycle,
    #[error("the tree is limited to {} levels", crate::limits::MAX_STORE_DEPTH + 1)]
    TooDeep,
    #[error("a sub-account cannot be added to an archived store")]
    ParentArchived,
    #[error("this name is already taken at this level")]
    NameTaken,
    #[error("a top-level store cannot become a sub-account")]
    RootMove,
    #[error("restore the parent store first")]
    RestoreParentFirst,
}

/// A category-tree rule a write would break (one level of subcategories).
/// Each one has its own IPC code.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Error)]
pub enum CategoryTreeViolation {
    #[error("a subcategory cannot have subcategories of its own")]
    TooDeep,
    #[error("a category cannot be its own parent")]
    Cycle,
    #[error("a subcategory must be in the same group as its parent")]
    GroupMismatch,
    #[error("restore the parent category first")]
    ParentArchived,
    #[error("the category has subcategories: lift them to the top level or merge them into it")]
    HasChildren,
    #[error("the category's own operations need a category to move to")]
    ReassignRequired,
    #[error("an automation uses the category; change the automation first")]
    InAutomation,
}

impl CategoryTreeViolation {
    pub fn code(&self) -> &'static str {
        match self {
            CategoryTreeViolation::TooDeep => "CATEGORY_TOO_DEEP",
            CategoryTreeViolation::Cycle => "CATEGORY_CYCLE",
            CategoryTreeViolation::GroupMismatch => "CATEGORY_GROUP_MISMATCH",
            CategoryTreeViolation::ParentArchived => "CATEGORY_PARENT_ARCHIVED",
            CategoryTreeViolation::HasChildren => "CATEGORY_HAS_CHILDREN",
            CategoryTreeViolation::ReassignRequired => "CATEGORY_REASSIGN_REQUIRED",
            CategoryTreeViolation::InAutomation => "CATEGORY_IN_AUTOMATION",
        }
    }
}

/// A wallet-type rule a write would break (what a kind allows, bindings, the
/// single cash wallet). Each one has its own IPC code.
#[derive(Debug, Clone, Copy, PartialEq, Eq, Error)]
pub enum WalletRule {
    #[error("there is only one cash wallet")]
    CashSingleton,
    #[error("the cash wallet cannot be archived or deleted")]
    CashLocked,
    #[error("this kind of wallet is created automatically")]
    NotCreatable,
    #[error("this sub-account type is not available for this wallet")]
    SubTypeNotAllowed,
    #[error("a sub-account needs a type and a binding")]
    BindingRequired,
    #[error("the operation does not match the sub-account binding")]
    BindingMismatch,
    #[error("choose the exchange first")]
    ProviderRequired,
    #[error("this setting does not apply to this wallet")]
    NotApplicable,
    /// V17: the wallet is only a group of its sub-accounts (`Store::group_only`).
    #[error("this account is only a group of its sub-accounts and holds no money itself")]
    GroupOnly,
    /// V16: the crypto module reads this wallet and writes its operations.
    #[error("this wallet is read by the crypto module and takes no hand-made operations")]
    EngineWallet,
    /// Switching a wallet's own balance off while money still lies on it.
    #[error("move the money on the account itself to a sub-account first")]
    OwnBalanceNotEmpty,
    /// A rent or utility item switched on while its property is archived (it would bill for a home
    /// that is not there).
    #[error("restore the property from the archive first")]
    PropertyArchived,
}

impl WalletRule {
    pub fn code(&self) -> &'static str {
        match self {
            WalletRule::CashSingleton => "CASH_SINGLETON",
            WalletRule::CashLocked => "CASH_LOCKED",
            WalletRule::NotCreatable => "WALLET_NOT_CREATABLE",
            WalletRule::SubTypeNotAllowed => "SUB_TYPE_NOT_ALLOWED",
            WalletRule::BindingRequired => "BINDING_REQUIRED",
            WalletRule::BindingMismatch => "BINDING_MISMATCH",
            WalletRule::ProviderRequired => "PROVIDER_REQUIRED",
            WalletRule::NotApplicable => "WALLET_NOT_APPLICABLE",
            WalletRule::GroupOnly => "STORE_GROUP_ONLY",
            WalletRule::EngineWallet => "STORE_READ_BY_CRYPTO",
            WalletRule::OwnBalanceNotEmpty => "OWN_BALANCE_NOT_EMPTY",
            WalletRule::PropertyArchived => "PROPERTY_ARCHIVED",
        }
    }
}

impl StoreTreeViolation {
    pub fn code(&self) -> &'static str {
        match self {
            StoreTreeViolation::Cycle => "STORE_CYCLE",
            StoreTreeViolation::TooDeep => "STORE_TOO_DEEP",
            StoreTreeViolation::ParentArchived => "STORE_PARENT_ARCHIVED",
            StoreTreeViolation::NameTaken => "STORE_NAME_TAKEN",
            StoreTreeViolation::RootMove => "STORE_ROOT_MOVE",
            StoreTreeViolation::RestoreParentFirst => "STORE_RESTORE_PARENT_FIRST",
        }
    }
}

/// Why a device-to-device sync stopped.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum PeerSyncFailure {
    /// The encrypted channel broke: tampering, a bad frame, a dropped link.
    Channel,
    /// The other device has a different vault open.
    OtherVault,
    /// The other device runs an app with another sync protocol or vault format.
    VersionMismatch,
    /// The clocks differ by more than a day.
    ClockSkew,
    /// This device was forgotten on the other one (or the other way round).
    Revoked,
    /// The user declined the pairing on one of the devices.
    Rejected,
    /// The firewall could not be opened here (cancelled, or no supported one).
    Firewall,
    /// Vault transfer: the code typed on the sending device is not the one shown.
    BadCode,
    /// Vault transfer: the receiving device declined, or the code was wrong too often.
    TransferDeclined,
    /// Vault transfer: the five minutes to receive ran out.
    TransferExpired,
    /// Vault transfer: what arrived is not a whole vault file.
    NotAVault,
    /// The other device paused the exchange with this one on purpose.
    PausedByPeer,
    /// The other device forgot this one.
    ForgottenByPeer,
    /// A scanned QR is not a Kopek pairing code (or is for the other flow).
    QrInvalid,
    /// A scanned QR comes from a format this build does not know.
    QrVersion,
    /// The QR window is closed, spent or cancelled.
    QrExpired,
    /// The key behind the address is not the one the QR names.
    QrKeyMismatch,
    /// No address in the QR answered and the device was not found nearby.
    QrUnreachable,
    /// The devices cannot take the roles a QR pairing needs right now (one
    /// leads or follows others, or they are already paired).
    QrRole,
}

impl PeerSyncFailure {
    pub fn code(self) -> &'static str {
        match self {
            Self::Channel => "SYNC_CHANNEL",
            Self::OtherVault => "SYNC_OTHER_VAULT",
            Self::VersionMismatch => "SYNC_VERSION_MISMATCH",
            Self::ClockSkew => "SYNC_CLOCK_SKEW",
            Self::Revoked => "SYNC_REVOKED",
            Self::Rejected => "SYNC_REJECTED",
            Self::Firewall => "SYNC_FIREWALL",
            Self::BadCode => "SYNC_BAD_CODE",
            Self::TransferDeclined => "SYNC_TRANSFER_DECLINED",
            Self::TransferExpired => "SYNC_TRANSFER_EXPIRED",
            Self::NotAVault => "SYNC_NOT_A_VAULT",
            Self::PausedByPeer => "SYNC_PAUSED_BY_PEER",
            Self::ForgottenByPeer => "SYNC_FORGOTTEN_BY_PEER",
            Self::QrInvalid => "SYNC_QR_INVALID",
            Self::QrVersion => "SYNC_QR_VERSION",
            Self::QrExpired => "SYNC_QR_EXPIRED",
            Self::QrKeyMismatch => "SYNC_QR_KEY_MISMATCH",
            Self::QrUnreachable => "SYNC_QR_UNREACHABLE",
            Self::QrRole => "SYNC_QR_ROLE",
        }
    }
}

impl Error {
    /// Stable machine-friendly code for IPC (`err.code` on the JS side).
    pub fn code(&self) -> &'static str {
        match self {
            Error::Secret => "SECRET",
            Error::AlreadyExists(_) => "ALREADY_EXISTS",
            Error::NotFound(_) => "NOT_FOUND",
            Error::Unsupported | Error::LegacyVault(_) => "UNSUPPORTED",
            Error::Serialize(_) => "SERIALIZE",
            Error::Deserialize(_) => "DESERIALIZE",
            Error::Crypto(_) => "CRYPTO",
            Error::Io(_) => "IO",
            Error::Network(_) => "NETWORK",
            Error::InvalidInput(_) => "INVALID_INPUT",
            Error::TxHashMalformed(_) => "TX_HASH_MALFORMED",
            Error::TxHashNetworkMismatch(_) => "TX_HASH_NETWORK_MISMATCH",
            Error::Pricing(_) => "PRICING",
            Error::Missing(_) => "MISSING",
            Error::Archived(_) => "ARCHIVED",
            Error::ContactInUse => "CONTACT_IN_USE",
            Error::StoreInUse => "STORE_IN_USE",
            Error::RequiresUnlock => "REQUIRES_UNLOCK",
            Error::StoreTree(violation) => violation.code(),
            Error::WalletRule(rule) => rule.code(),
            Error::CategoryTree(violation) => violation.code(),
            Error::Requisite(violation) => violation.problem.code(),
            Error::IncompatibleVault(_) => "INCOMPATIBLE_VAULT",
            Error::InsufficientFunds(_) => "INSUFFICIENT_FUNDS",
            Error::TooLarge(_) => "TOO_LARGE",
            Error::FxMissing(_) => "FX_MISSING",
            Error::VaultBusy(_) => "VAULT_BUSY",
            Error::SyncConflict(_) => "SYNC_CONFLICT",
            Error::PeerSync(failure) => failure.code(),
            Error::Sandbox(_) => "SANDBOX",
            Error::VaultTooHeavy(_) => "VAULT_TOO_HEAVY",
            Error::SecurityLevelRequired => "SECURITY_LEVEL_REQUIRED",
            Error::ExchangeKeyNotReadOnly => "EXCHANGE_KEY_NOT_READ_ONLY",
            Error::ExchangeKeyRejected(_) => "EXCHANGE_KEY_REJECTED",
            Error::PinRetryLater { .. } => "PIN_RETRY_LATER",
            Error::DepositTopupClosed { .. } => "DEPOSIT_TOPUP_CLOSED",
            Error::PinFormat => "PIN_FORMAT",
            Error::PasswordTooWeak => "PASSWORD_TOO_WEAK",
            Error::SecurityDowngradeRefused => "SECURITY_DOWNGRADE_REFUSED",
        }
    }

    /// A network error for an endpoint that did not answer at all (refused,
    /// unreachable, timed out): not an HTTP status and not a bad answer. The
    /// kind is kept in the text, so the variant and its IPC code stay as they are.
    pub fn unreachable(reason: &str) -> Self {
        Error::Network(format!("{UNREACHABLE_MARK}{reason}"))
    }

    /// Whether this is an [`Error::unreachable`].
    pub fn is_unreachable(&self) -> bool {
        matches!(self, Error::Network(text) if text.starts_with(UNREACHABLE_MARK))
    }
}

const UNREACHABLE_MARK: &str = "endpoint did not answer: ";

impl From<std::io::Error> for Error {
    fn from(source: std::io::Error) -> Self {
        Error::Io(source.to_string())
    }
}

impl From<serde_json::Error> for Error {
    fn from(source: serde_json::Error) -> Self {
        Error::Serialize(source.to_string())
    }
}

pub type Result<T> = std::result::Result<T, Error>;

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn unsupported_text_is_the_frontend_marker() {
        // src/shared/lib/vault-error.ts compares against this exact text.
        assert_eq!(
            Error::Unsupported.to_string(),
            "unsupported vault file/version"
        );
    }

    #[test]
    fn store_in_use_has_its_own_code() {
        assert_eq!(Error::StoreInUse.code(), "STORE_IN_USE");
    }

    #[test]
    fn qr_pairing_failures_have_their_own_codes() {
        let codes = [
            (PeerSyncFailure::QrInvalid, "SYNC_QR_INVALID"),
            (PeerSyncFailure::QrVersion, "SYNC_QR_VERSION"),
            (PeerSyncFailure::QrExpired, "SYNC_QR_EXPIRED"),
            (PeerSyncFailure::QrKeyMismatch, "SYNC_QR_KEY_MISMATCH"),
            (PeerSyncFailure::QrUnreachable, "SYNC_QR_UNREACHABLE"),
            (PeerSyncFailure::QrRole, "SYNC_QR_ROLE"),
        ];
        for (failure, code) in codes {
            assert_eq!(Error::PeerSync(failure).code(), code);
        }
    }

    #[test]
    fn legacy_vault_shares_the_unsupported_code_but_not_the_text() {
        let legacy = Error::LegacyVault("use build 1.2".into());
        assert_eq!(legacy.to_string(), "use build 1.2");
        assert_eq!(legacy.code(), Error::Unsupported.code());
    }
}
