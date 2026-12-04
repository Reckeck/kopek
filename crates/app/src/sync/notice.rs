//! What the Android background notification says and whether it exists at all.
//! Pure, so it is tested on every platform; only `background.rs` applies it.

/// What the sync does right now, as far as the notification cares.
#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct Activity {
    /// Sync runs here.
    pub armed: bool,
    /// Devices this vault trusts (paired), the app's own one not counted.
    pub paired: usize,
    /// Links that are live.
    pub live: usize,
    /// Links that are exchanging records right now.
    pub exchanging: usize,
}

/// The foreground service (and its notification) exists only with a device to
/// sync with: without one there is nothing to keep alive in the background.
pub fn service_wanted(activity: &Activity) -> bool {
    activity.armed && activity.paired > 0
}

/// The CPU stays awake only while a link is live.
pub fn keeps_cpu_awake(activity: &Activity) -> bool {
    service_wanted(activity) && activity.live > 0
}

/// The notification's text: "ready" while idle, "syncing" during an exchange.
pub fn text(activity: &Activity, russian: bool) -> String {
    if activity.exchanging > 0 {
        return if russian {
            "Синхронизация…"
        } else {
            "Syncing…"
        }
        .to_string();
    }
    let ready = if russian {
        "Готов синхронизироваться с устройствами: "
    } else {
        "Ready to sync with devices: "
    };
    format!("{ready}{}", activity.paired)
}

#[cfg(test)]
mod tests {
    use super::*;

    fn activity(armed: bool, paired: usize, live: usize, exchanging: usize) -> Activity {
        Activity {
            armed,
            paired,
            live,
            exchanging,
        }
    }

    #[test]
    fn no_paired_device_means_no_service() {
        assert!(!service_wanted(&activity(true, 0, 0, 0)));
        assert!(!service_wanted(&activity(true, 0, 1, 0)));
    }

    #[test]
    fn a_paired_device_and_a_running_sync_keep_the_service() {
        assert!(service_wanted(&activity(true, 1, 0, 0)));
        assert!(!service_wanted(&activity(false, 2, 1, 0)));
    }

    #[test]
    fn the_cpu_is_held_only_with_a_live_link() {
        assert!(keeps_cpu_awake(&activity(true, 1, 1, 0)));
        assert!(!keeps_cpu_awake(&activity(true, 1, 0, 0)));
        assert!(!keeps_cpu_awake(&activity(true, 0, 1, 0)));
    }

    #[test]
    fn idle_text_counts_paired_devices() {
        assert_eq!(
            text(&activity(true, 2, 0, 0), true),
            "Готов синхронизироваться с устройствами: 2"
        );
        assert_eq!(
            text(&activity(true, 2, 1, 0), false),
            "Ready to sync with devices: 2"
        );
    }

    #[test]
    fn an_exchange_says_syncing() {
        assert_eq!(text(&activity(true, 1, 1, 1), true), "Синхронизация…");
        assert_eq!(text(&activity(true, 1, 1, 1), false), "Syncing…");
    }
}
