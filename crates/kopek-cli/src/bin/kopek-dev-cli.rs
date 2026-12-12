//! `kopek-dev-cli`: the dev channel's client (sockets of `kopek-dev`, `dev.kopek.Kopek`).

fn main() {
    std::process::exit(kopek_cli::run(kopek_cli::place::Channel::Dev));
}
