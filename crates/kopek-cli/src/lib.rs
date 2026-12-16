//! `kopek-cli`: the client an AI agent runs to call the open Kopek app over
//! its agent socket (spec `vault-cli`, E3, E4, E10). No Kopek crates: the
//! wire, the places and the signature are written down here and checked
//! against shared test vectors.
//!
//! Results go to stdout as JSON; errors go to stderr as `{"code", "message"}`
//! with the exit codes of [`error`].

pub mod auth;
pub mod builtin;
pub mod calls;
pub mod catalog;
pub mod client;
pub mod error;
pub mod frame;
pub mod key;
pub mod localtime;
pub mod mcp;
mod mcp_tools;
pub mod month;
pub mod names;
pub mod place;
pub mod reading;
pub mod skill;
pub mod writing;

use std::io::{Read, Write};
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use clap::{Parser, Subcommand, ValueEnum};
use serde_json::{Value, json};

use client::{Connection, Welcome};
use error::{CliError, EXIT_OK};
use key::AgentKey;
use place::{Channel, Env};

static BINARY: std::sync::OnceLock<&'static str> = std::sync::OnceLock::new();

/// The name this process is run as (`kopek-cli` or `kopek-dev-cli`), for messages and the skill.
pub fn binary_name() -> &'static str {
    BINARY.get().copied().unwrap_or("kopek-cli")
}

/// A write may wait for the owner's «Разрешить» for two minutes; wait longer.
pub const DEFAULT_TIMEOUT_SECS: u64 = 150;
const _: () = assert!(
    DEFAULT_TIMEOUT_SECS >= 130,
    "the owner may take two minutes"
);

#[derive(Debug, Parser)]
#[command(version, about = "Call the open Kopek app as a paired agent")]
pub struct Cli {
    /// The agent's name (its key file). Default: the only key there is.
    #[arg(long, global = true)]
    pub name: Option<String>,
    /// The pid of the Kopek instance, when several run.
    #[arg(long, global = true)]
    pub instance: Option<u32>,
    /// The language of messages for the owner. Default: from LANG, else Russian.
    #[arg(long, global = true, value_enum)]
    pub lang: Option<Lang>,
    /// Seconds to wait for an answer (a change the owner is asked about waits up to two minutes).
    #[arg(long, global = true, default_value_t = DEFAULT_TIMEOUT_SECS)]
    pub timeout: u64,
    /// Milliseconds between checks while pairing waits for the owner.
    #[arg(long, global = true, default_value_t = 2000, hide = true)]
    pub poll_ms: u64,
    #[command(subcommand)]
    pub command: Command,
}

#[derive(Debug, Subcommand)]
pub enum Command {
    /// Make a key and ask the app to pair it; prints the code the owner confirms.
    Pair,
    /// Call an app command; prints its JSON result.
    Call {
        /// The command's name, e.g. `list_contacts`.
        command: String,
        /// The arguments as a JSON object.
        #[arg(long, conflicts_with = "args_file")]
        args: Option<String>,
        /// A file with the arguments, `-` for stdin.
        #[arg(long)]
        args_file: Option<PathBuf>,
    },
    /// Paired? App found? Vault open? Which areas may the agent read and write?
    Status,
    /// The commands this agent may call now.
    Commands {
        /// Only this area, e.g. `contacts`.
        #[arg(long)]
        area: Option<String>,
        /// Only names with this text.
        #[arg(long)]
        search: Option<String>,
    },
    /// One command: its area, access and flags.
    Describe { command: String },
    /// Delete the local key (the owner revokes the agent in the app).
    Unpair,
    /// The accounts with their balances (as the app gives them) and the app's net worth.
    Accounts {
        /// Archived accounts too.
        #[arg(long)]
        archived: bool,
    },
    /// The categories, by name (built-in ones in English and Russian).
    Categories,
    /// Operations, newest first, with the total and whether more is left.
    Operations(OperationsFlags),
    /// The month's limits (the running month) and plan.
    Budget {
        /// `YYYY-MM`; default: this month.
        #[arg(long)]
        month: Option<String>,
    },
    /// Regular payments and what falls due.
    Regular {
        /// Days ahead for what falls due (default 30).
        #[arg(long)]
        days: Option<u32>,
    },
    /// The product directory, or one product (a name or an id) with its price history.
    Products {
        /// A product's name or id; left out, the directory is listed. (Not called `name`: that is the global `--name`.)
        product: Option<String>,
        /// Rows or history points to show.
        #[arg(long)]
        limit: Option<u32>,
        /// List archived products too.
        #[arg(long)]
        archived: bool,
    },
    /// One compact answer to analyse a month: figures, categories, limits, plan.
    Month {
        /// `YYYY-MM`; default: this month.
        month: Option<String>,
        /// Spending categories to show (default 12).
        #[arg(long, default_value_t = month::DEFAULT_TOP)]
        top: usize,
    },
    /// Add an operation.
    Add {
        #[command(subcommand)]
        kind: AddKind,
    },
    /// Put an operation in one category.
    Categorize {
        /// The operation's id (see `operations`).
        operation: String,
        /// The category: its exact name or its key.
        category: String,
        /// Print the call without sending it.
        #[arg(long)]
        dry: bool,
    },
    /// Print the SKILL.md for an agent.
    Skill,
    /// Serve the same commands as MCP tools over stdio, for an assistant that starts this program itself.
    Mcp,
}

#[derive(Debug, clap::Args)]
pub struct OperationsFlags {
    /// `YYYY-MM`.
    #[arg(long)]
    pub month: Option<String>,
    /// First day, `YYYY-MM-DD`.
    #[arg(long)]
    pub from: Option<String>,
    /// Last day, `YYYY-MM-DD`.
    #[arg(long)]
    pub to: Option<String>,
    /// An account by name or id.
    #[arg(long)]
    pub account: Option<String>,
    /// A category by name or key (its subcategories count).
    #[arg(long)]
    pub category: Option<String>,
    /// Words in the note, categories, accounts or contacts.
    #[arg(long)]
    pub search: Option<String>,
    /// `expense`, `income`, `transfer` or `convert`.
    #[arg(long)]
    pub kind: Option<String>,
    /// Rows to show (default 20, at most 100).
    #[arg(long)]
    pub limit: Option<u32>,
    /// Rows to skip.
    #[arg(long, default_value_t = 0)]
    pub offset: u32,
    /// Match --month (or --from/--to) by the operation's period, as `month` does, not by its money date.
    #[arg(long)]
    pub by_period: bool,
}

#[derive(Debug, Subcommand)]
pub enum AddKind {
    /// Money out of an account.
    Expense(AddFlags),
    /// Money into an account.
    Income(AddFlags),
    /// Money between two own accounts.
    Transfer(AddFlags),
}

#[derive(Debug, clap::Args)]
pub struct AddFlags {
    /// A positive amount, for example 12.50.
    #[arg(long, allow_hyphen_values = true)]
    pub amount: String,
    /// The account, by exact name or id (a transfer: the one money leaves).
    #[arg(long, visible_alias = "from")]
    pub account: Option<String>,
    /// A transfer's receiving account, by exact name or id.
    #[arg(long)]
    pub to: Option<String>,
    /// An ISO code such as USD; may be left out for an account bound to one currency.
    #[arg(long)]
    pub currency: Option<String>,
    /// The category, by exact name or key.
    #[arg(long)]
    pub category: Option<String>,
    /// The day, `YYYY-MM-DD`; default: now.
    #[arg(long)]
    pub date: Option<String>,
    /// A note.
    #[arg(long)]
    pub note: Option<String>,
    /// The shop or the payer, as text.
    #[arg(long)]
    pub counterparty: Option<String>,
    /// A purchase line `title=total` or `title=total for quantity` (the TOTAL of the whole line); repeatable (an expense).
    #[arg(long = "item")]
    pub items: Vec<String>,
    /// Print the call without sending it.
    #[arg(long)]
    pub dry: bool,
}

impl AddFlags {
    fn to_args(&self) -> writing::AddArgs {
        writing::AddArgs {
            amount: self.amount.clone(),
            currency: self.currency.clone(),
            account: self.account.clone(),
            to: self.to.clone(),
            category: self.category.clone(),
            date: self.date.clone(),
            note: self.note.clone(),
            counterparty: self.counterparty.clone(),
            items: self.items.clone(),
            dry: self.dry,
        }
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, ValueEnum)]
pub enum Lang {
    Ru,
    En,
}

impl Lang {
    /// `--lang`, else English when the locale is English, else Russian.
    pub fn resolve(flag: Option<Self>, locale: Option<&str>) -> Self {
        flag.unwrap_or_else(|| match locale {
            Some(locale) if locale.starts_with("en") => Self::En,
            _ => Self::Ru,
        })
    }
}

/// What the owner reads while pairing.
pub fn pairing_prompt(lang: Lang, code: &str) -> String {
    match lang {
        Lang::Ru => {
            format!("Код: {code}\nПодтвердите код в Kopek: Настройки › Безопасность › Агенты")
        }
        Lang::En => {
            format!("Code: {code}\nConfirm the code in Kopek: Settings › Security › Agents")
        }
    }
}

/// The arguments of a command line (without the program name), parsed as the binary parses them.
pub fn parse_args(args: &[&str]) -> Result<Cli, CliError> {
    Cli::try_parse_from(std::iter::once("kopek-cli").chain(args.iter().copied()))
        .map_err(|error| CliError::new("USAGE", error.to_string()))
}

/// Parse the process arguments, run, print; the exit code.
pub fn run(channel: Channel) -> i32 {
    let cli = Cli::parse();
    let env = Env::current();
    if let Command::Mcp = &cli.command {
        serve_mcp(&cli, channel, env);
        return EXIT_OK;
    }
    match execute(&cli, channel, &env) {
        Ok(value) => {
            let mut stdout = std::io::stdout().lock();
            match &value {
                Value::String(text) => {
                    let _ = write!(stdout, "{text}");
                }
                _ => {
                    let _ = writeln!(stdout, "{}", pretty(&value));
                }
            }
            EXIT_OK
        }
        Err(error) => {
            let _ = writeln!(std::io::stderr().lock(), "{}", error.to_json());
            error.exit_code()
        }
    }
}

/// The client's commands, run for the tools of the MCP server.
struct ToolRunner {
    name: Option<String>,
    instance: Option<u32>,
    timeout: u64,
    channel: Channel,
    env: Env,
}

impl mcp::Runner for ToolRunner {
    fn run(&self, command: Command, cancel: &mcp::Cancel) -> Result<Value, CliError> {
        let cli = Cli {
            name: self.name.clone(),
            instance: self.instance,
            lang: None,
            timeout: self.timeout,
            poll_ms: 2000,
            command,
        };
        execute_watched(&cli, self.channel, &self.env, &|connection| {
            if let Some(stop) = connection.stopper() {
                cancel.on_cancel(stop);
            }
        })
    }
}

fn serve_mcp(cli: &Cli, channel: Channel, env: Env) {
    let _ = BINARY.set(channel.binary());
    let runner = ToolRunner {
        name: cli.name.clone(),
        instance: cli.instance,
        timeout: cli.timeout,
        channel,
        env,
    };
    mcp::serve(
        std::io::stdin().lock(),
        std::io::stdout(),
        channel.binary(),
        std::sync::Arc::new(runner),
    );
}

fn pretty(value: &Value) -> String {
    serde_json::to_string_pretty(value).unwrap_or_default()
}

fn keys_dir(env: &Env) -> Result<PathBuf, CliError> {
    env.keys_dir()
        .ok_or_else(|| CliError::new("NO_CONFIG_DIR", "neither XDG_CONFIG_HOME nor HOME is set"))
}

fn find_instance(cli: &Cli, channel: Channel, env: &Env) -> Result<place::Instance, CliError> {
    let found = place::instances(&place::candidate_dirs(channel, env), |instance| {
        place::live(instance, channel)
    });
    place::choose(&found, cli.instance)
}

/// Run one command of the client; the JSON it prints.
pub fn execute(cli: &Cli, channel: Channel, env: &Env) -> Result<Value, CliError> {
    execute_watched(cli, channel, env, &|_| {})
}

/// Sees each connection as it opens, so a running call can be stopped.
type Watch<'watch> = &'watch dyn Fn(&Connection);

fn execute_watched(
    cli: &Cli,
    channel: Channel,
    env: &Env,
    watch: Watch<'_>,
) -> Result<Value, CliError> {
    let timeout = Duration::from_secs(cli.timeout.max(1));
    let _ = BINARY.set(channel.binary());
    if let Command::Skill = &cli.command {
        return Ok(Value::String(skill::rendered(channel)));
    }
    if is_everyday(&cli.command) {
        let (mut connection, _, _) = connect(cli, channel, env, timeout, watch)?;
        return everyday(&cli.command, &mut connection);
    }
    match &cli.command {
        Command::Pair => pair(cli, channel, env, timeout),
        Command::Call {
            command,
            args,
            args_file,
        } => {
            let args = read_args(args.as_deref(), args_file.as_deref())?;
            let (mut connection, _, _) = connect(cli, channel, env, timeout, watch)?;
            connection.call(command, &args)
        }
        Command::Status => Ok(status(cli, channel, env, timeout, watch)),
        Command::Commands { area, search } => {
            let (mut connection, _, _) = connect(cli, channel, env, timeout, watch)?;
            let mut answer = connection.commands()?;
            filter_commands(&mut answer, area.as_deref(), search.as_deref());
            Ok(answer)
        }
        Command::Describe { command } => {
            let (mut connection, _, _) = connect(cli, channel, env, timeout, watch)?;
            describe(&connection.commands()?, command)
        }
        Command::Unpair => {
            let dir = keys_dir(env)?;
            let name = key::pick(&dir, cli.name.as_deref())?;
            let path = key::remove(&dir, &name)?;
            Ok(json!({
                "removed": place::display(&path),
                "name": name,
                "note": "the app still lists the agent: revoke it in Kopek, Settings › Security › Agents",
            }))
        }
        Command::Mcp => Err(CliError::new("USAGE", "`mcp` is run on its own")),
        _ => unreachable!("the everyday commands and `skill` are handled above"),
    }
}

fn is_everyday(command: &Command) -> bool {
    !matches!(
        command,
        Command::Pair
            | Command::Call { .. }
            | Command::Status
            | Command::Commands { .. }
            | Command::Describe { .. }
            | Command::Unpair
            | Command::Skill
            | Command::Mcp
    )
}

/// The everyday commands run on one connection: every read and write of one command shares it.
fn everyday(command: &Command, calls: &mut impl calls::Calls) -> Result<Value, CliError> {
    match command {
        Command::Accounts { archived } => reading::accounts(calls, *archived),
        Command::Categories => reading::categories(calls),
        Command::Operations(flags) => reading::operations(
            calls,
            &reading::OperationsArgs {
                month: flags.month.clone(),
                from: flags.from.clone(),
                to: flags.to.clone(),
                account: flags.account.clone(),
                category: flags.category.clone(),
                search: flags.search.clone(),
                kind: flags.kind.clone(),
                limit: flags.limit,
                offset: flags.offset,
                by_period: flags.by_period,
            },
        ),
        Command::Budget { month } => reading::budget(calls, month.as_deref()),
        Command::Regular { days } => reading::regular(calls, *days),
        Command::Products {
            product,
            limit,
            archived,
        } => reading::products(calls, product.as_deref(), *limit, *archived),
        Command::Month { month, top } => month::month(calls, month.as_deref(), *top),
        Command::Add { kind } => {
            let (direction, flags) = match kind {
                AddKind::Expense(flags) => (writing::Direction::Expense, flags),
                AddKind::Income(flags) => (writing::Direction::Income, flags),
                AddKind::Transfer(flags) => (writing::Direction::Transfer, flags),
            };
            writing::add(calls, direction, &flags.to_args())
        }
        Command::Categorize {
            operation,
            category,
            dry,
        } => writing::categorize(calls, operation, category, *dry),
        _ => unreachable!("only the everyday commands come here"),
    }
}

/// The arguments: `--args`, `--args-file` (`-` is stdin), or `{}`. Always a JSON object.
pub fn read_args(inline: Option<&str>, file: Option<&Path>) -> Result<Value, CliError> {
    let text = match (inline, file) {
        (Some(text), _) => text.to_owned(),
        (None, Some(path)) if path == Path::new("-") => {
            let mut text = String::new();
            std::io::stdin()
                .read_to_string(&mut text)
                .map_err(|error| CliError::new("BAD_ARGS", format!("stdin: {error}")))?;
            text
        }
        (None, Some(path)) => std::fs::read_to_string(path)
            .map_err(|error| CliError::new("BAD_ARGS", format!("{}: {error}", path.display())))?,
        (None, None) => return Ok(json!({})),
    };
    let value: Value = serde_json::from_str(&text).map_err(|error| {
        CliError::new("BAD_ARGS", format!("the arguments are not JSON: {error}"))
    })?;
    if !value.is_object() {
        return Err(CliError::new("BAD_ARGS", "the arguments are a JSON object"));
    }
    Ok(value)
}

/// Connect as the paired agent; the id the app gave is stored on first use.
fn connect(
    cli: &Cli,
    channel: Channel,
    env: &Env,
    timeout: Duration,
    watch: Watch<'_>,
) -> Result<(Connection, Welcome, AgentKey), CliError> {
    let dir = keys_dir(env)?;
    let name = key::pick(&dir, cli.name.as_deref())?;
    let mut agent_key = key::load(&dir, &name)?;
    let instance = find_instance(cli, channel, env)?;
    let mut connection = Connection::open(&instance.path, timeout)?;
    watch(&connection);
    let welcome = connection.hello(&agent_key)?;
    remember_id(&dir, &mut agent_key, &welcome)?;
    Ok((connection, welcome, agent_key))
}

fn remember_id(dir: &Path, agent_key: &mut AgentKey, welcome: &Welcome) -> Result<(), CliError> {
    if !welcome.agent.is_empty() && agent_key.agent.as_deref() != Some(welcome.agent.as_str()) {
        agent_key.agent = Some(welcome.agent.clone());
        key::save(dir, agent_key)?;
    }
    Ok(())
}

fn pair(cli: &Cli, channel: Channel, env: &Env, timeout: Duration) -> Result<Value, CliError> {
    let name = cli
        .name
        .clone()
        .ok_or_else(|| CliError::new("USAGE", "pair needs --name <name>"))?;
    key::check_name(&name)?;
    let dir = keys_dir(env)?;
    let mut agent_key = match key::load(&dir, &name) {
        Ok(existing) if existing.agent.is_some() => {
            return Err(CliError::new(
                "ALREADY_PAIRED",
                format!("agent `{name}` already has a paired key; `unpair --name {name}` first"),
            ));
        }
        Ok(unconfirmed) => unconfirmed,
        Err(error) if error.code == "NOT_PAIRED" => {
            let fresh = AgentKey::generate(&name)?;
            key::save(&dir, &fresh)?;
            fresh
        }
        Err(error) => return Err(error),
    };
    let instance = find_instance(cli, channel, env)?;
    let offer = Connection::open(&instance.path, timeout)?.pair(&name, &agent_key)?;
    let lang = Lang::resolve(cli.lang, env.lang.as_deref());
    let _ = writeln!(
        std::io::stderr().lock(),
        "{}",
        pairing_prompt(lang, &offer.code)
    );
    let deadline = Instant::now() + Duration::from_secs(offer.expires_in) + Duration::from_secs(2);
    let poll = Duration::from_millis(cli.poll_ms.max(10));
    while Instant::now() < deadline {
        std::thread::sleep(poll);
        let attempt = Connection::open(&instance.path, timeout)
            .and_then(|mut connection| connection.hello(&agent_key));
        match attempt {
            Ok(welcome) => {
                remember_id(&dir, &mut agent_key, &welcome)?;
                return Ok(json!({
                    "paired": true,
                    "name": name,
                    "agent": welcome.agent,
                    "code": offer.code,
                }));
            }
            Err(error)
                if matches!(
                    error.code.as_str(),
                    "AGENT_UNKNOWN" | "REQUIRES_UNLOCK" | "AGENT_VAULT_CHANGED" | "AGENT_BUSY"
                ) => {}
            Err(error) => return Err(error),
        }
    }
    Err(CliError::new(
        "AGENT_PAIRING_TIMEOUT",
        "the owner did not confirm the code before the pairing window closed; run pair again",
    ))
}

fn status(cli: &Cli, channel: Channel, env: &Env, timeout: Duration, watch: Watch<'_>) -> Value {
    let dir = env.keys_dir();
    let name = dir
        .as_deref()
        .and_then(|dir| key::pick(dir, cli.name.as_deref()).ok());
    let has_key = match (&dir, &name) {
        (Some(dir), Some(name)) => key::load(dir, name).map(|_| true),
        _ => Ok(false),
    };
    let instance = find_instance(cli, channel, env);
    let mut report = json!({
        "name": name,
        "key": has_key.as_ref().ok() == Some(&true),
        "app_found": instance.is_ok(),
        "instance": instance.as_ref().ok().map(|found| found.pid),
        "paired": Value::Null,
        "vault_open": Value::Null,
        "areas": Value::Null,
    });
    if let Err(error) = &has_key {
        report["error"] = error.to_json();
        return report;
    }
    if let Err(error) = &instance {
        report["error"] = error.to_json();
        return report;
    }
    if report["key"] != json!(true) {
        report["paired"] = json!(false);
        return report;
    }
    match connect(cli, channel, env, timeout, watch) {
        Ok((mut connection, welcome, _)) => {
            report["paired"] = json!(true);
            report["vault_open"] = json!(true);
            report["agent"] = json!(welcome.agent);
            match connection.commands() {
                Ok(commands) => report["areas"] = commands["areas"].clone(),
                Err(error) => report["error"] = error.to_json(),
            }
        }
        Err(error) => {
            match error.code.as_str() {
                "AGENT_UNKNOWN" => {
                    report["paired"] = json!(false);
                    report["vault_open"] = json!(true);
                }
                "REQUIRES_UNLOCK" | "AGENT_VAULT_CHANGED" => report["vault_open"] = json!(false),
                _ => {}
            }
            report["error"] = error.to_json();
        }
    }
    report
}

/// Keep the rows of one area and with `search` in the name.
fn filter_commands(answer: &mut Value, area: Option<&str>, search: Option<&str>) {
    if let Some(rows) = answer["commands"].as_array_mut() {
        rows.retain(|row| {
            area.is_none_or(|area| {
                row["area"]
                    .as_str()
                    .is_some_and(|own| own.eq_ignore_ascii_case(area))
            }) && search.is_none_or(|text| {
                row["name"]
                    .as_str()
                    .is_some_and(|name| name.contains(&text.to_ascii_lowercase()))
            })
        });
    }
}

/// The row of `command` in the `commands` answer.
pub fn describe(commands: &Value, command: &str) -> Result<Value, CliError> {
    commands["commands"]
        .as_array()
        .into_iter()
        .flatten()
        .find(|row| row["name"] == command)
        .cloned()
        .ok_or_else(|| {
            CliError::new(
                "UNKNOWN_COMMAND",
                format!(
                    "`{command}` is not among the commands this agent may call now (see `commands`)"
                ),
            )
        })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn the_language_follows_the_flag_then_the_locale() {
        assert_eq!(Lang::resolve(None, None), Lang::Ru);
        assert_eq!(Lang::resolve(None, Some("ru_RU.UTF-8")), Lang::Ru);
        assert_eq!(Lang::resolve(None, Some("en_US.UTF-8")), Lang::En);
        assert_eq!(Lang::resolve(Some(Lang::Ru), Some("en_US.UTF-8")), Lang::Ru);
        assert!(pairing_prompt(Lang::Ru, "123456").contains("Настройки › Безопасность › Агенты"));
        assert!(pairing_prompt(Lang::En, "123456").contains("Settings › Security › Agents"));
    }

    #[test]
    fn arguments_are_a_json_object() {
        assert_eq!(read_args(None, None).unwrap(), json!({}));
        assert_eq!(
            read_args(Some(r#"{"limit":5}"#), None).unwrap(),
            json!({ "limit": 5 })
        );
        assert_eq!(read_args(Some("[1]"), None).unwrap_err().code, "BAD_ARGS");
        assert_eq!(read_args(Some("{"), None).unwrap_err().code, "BAD_ARGS");
        let root = tempfile::tempdir().unwrap();
        let file = root.path().join("args.json");
        std::fs::write(&file, r#"{"input":{"name":"Shop"}}"#).unwrap();
        assert_eq!(
            read_args(None, Some(&file)).unwrap()["input"]["name"],
            "Shop"
        );
        assert_eq!(
            read_args(None, Some(&root.path().join("none.json")))
                .unwrap_err()
                .code,
            "BAD_ARGS"
        );
    }

    #[test]
    fn describe_finds_a_row_or_says_it_is_not_callable() {
        let commands = json!({ "commands": [{ "name": "list_contacts", "area": "contacts", "access": "read" }] });
        assert_eq!(
            describe(&commands, "list_contacts").unwrap()["area"],
            "contacts"
        );
        assert_eq!(
            describe(&commands, "change_password").unwrap_err().code,
            "UNKNOWN_COMMAND"
        );
    }

    #[test]
    fn a_product_name_is_not_the_agents_name() {
        let cli = Cli::try_parse_from(["kopek-cli", "products", "Milk 1l"]).unwrap();
        assert_eq!(cli.name, None);
        assert!(
            matches!(&cli.command, Command::Products { product: Some(product), .. } if product == "Milk 1l")
        );
        let cli =
            Cli::try_parse_from(["kopek-cli", "--name", "claude", "month", "2026-12"]).unwrap();
        assert_eq!(cli.name.as_deref(), Some("claude"));
    }

    #[test]
    fn the_cli_parses() {
        use clap::CommandFactory;
        Cli::command().debug_assert();
        let cli = Cli::try_parse_from([
            "kopek-cli",
            "call",
            "list_contacts",
            "--args",
            "{}",
            "--instance",
            "42",
        ])
        .unwrap();
        assert_eq!(cli.instance, Some(42));
        assert_eq!(cli.timeout, DEFAULT_TIMEOUT_SECS);
    }
}
