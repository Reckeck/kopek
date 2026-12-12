//! `kopek-cli`: the release channel's client.

fn main() {
    std::process::exit(kopek_cli::run(kopek_cli::place::Channel::Release));
}
