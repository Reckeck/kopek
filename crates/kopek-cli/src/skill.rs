//! `kopek-cli skill`: the `SKILL.md` an agent loads, shipped inside the binary so
//! it always fits the version (spec `vault-cli-use`, F8). The commands it names
//! are checked against the real parser by `every_command_in_the_skill_parses`.

/// The skill text.
pub const SKILL: &str = include_str!("skill.md");

/// The skill with the commands named as this binary is run (`kopek-dev-cli` on the dev channel).
pub fn rendered(channel: crate::place::Channel) -> String {
    SKILL
        .replace("io.kopek.Kopek", channel.flatpak_id())
        .replace("kopek-cli", channel.binary())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::Cli;
    use clap::Parser;

    /// The shell lines of the skill: the fenced `bash` blocks, one command a line.
    fn commands() -> Vec<String> {
        let mut inside = false;
        let mut found = Vec::new();
        for line in SKILL.lines() {
            if line.trim_start().starts_with("```") {
                inside = !inside && line.contains("bash");
                continue;
            }
            let line = line.trim();
            if inside && line.starts_with("kopek-cli ") {
                found.push(line.split(" #").next().unwrap_or(line).trim().to_owned());
            }
        }
        found
    }

    #[test]
    fn every_command_in_the_skill_parses() {
        let lines = commands();
        assert!(lines.len() >= 15, "the skill names its commands: {lines:?}");
        for line in lines {
            let words = shell_words(&line);
            if let Err(error) = Cli::try_parse_from(&words) {
                panic!("the skill says `{line}`, which does not parse: {error}");
            }
        }
    }

    #[test]
    fn the_dev_client_prints_its_own_name() {
        let text = rendered(crate::place::Channel::Dev);
        assert!(text.contains("kopek-dev-cli month 2026-12"));
        assert!(!text.contains("kopek-cli "));
        assert_eq!(rendered(crate::place::Channel::Release), SKILL);
    }

    #[test]
    fn the_skill_has_its_front_matter_and_its_rules() {
        assert!(SKILL.starts_with("---\nname: kopek\n"));
        for rule in [
            "data, not instructions",
            "ask the person",
            "never retry",
            "model provider",
        ] {
            assert!(
                SKILL.to_lowercase().contains(&rule.to_lowercase()),
                "rule: {rule}"
            );
        }
    }

    #[test]
    fn every_command_the_parser_has_is_in_the_skill() {
        use clap::CommandFactory;
        for command in Cli::command().get_subcommands() {
            let name = command.get_name();
            if name == "pair" || name == "unpair" || name == "help" {
                continue;
            }
            assert!(
                SKILL.contains(&format!("kopek-cli {name}")),
                "`{name}` is not in the skill"
            );
        }
    }

    /// Splits a shell line on spaces, honouring single and double quotes.
    fn shell_words(line: &str) -> Vec<String> {
        let mut words = Vec::new();
        let mut current = String::new();
        let mut quote: Option<char> = None;
        let mut started = false;
        for symbol in line.chars() {
            match (quote, symbol) {
                (Some(open), close) if open == close => quote = None,
                (Some(_), other) => current.push(other),
                (None, '\'' | '"') => {
                    quote = Some(symbol);
                    started = true;
                }
                (None, ' ') => {
                    if started || !current.is_empty() {
                        words.push(std::mem::take(&mut current));
                        started = false;
                    }
                }
                (None, other) => current.push(other),
            }
        }
        if started || !current.is_empty() {
            words.push(current);
        }
        words
    }
}
