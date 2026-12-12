//! Only programs of our own OS user may talk to the socket: the peer's uid
//! is read from the kernel (`SO_PEERCRED` on Linux, `getpeereid` on macOS).

use std::io;
use std::os::fd::AsRawFd;
use std::os::unix::net::UnixStream;

/// Our own uid.
pub fn own_uid() -> u32 {
    // SAFETY: `getuid` cannot fail and touches no memory.
    unsafe { libc::getuid() }
}

/// The uid of the process at the other end of `stream`.
#[cfg(any(target_os = "linux", target_os = "android"))]
pub fn peer_uid(stream: &UnixStream) -> io::Result<u32> {
    let mut credentials = libc::ucred {
        pid: 0,
        uid: u32::MAX,
        gid: u32::MAX,
    };
    let mut length = libc::socklen_t::try_from(std::mem::size_of::<libc::ucred>())
        .map_err(|_| io::Error::other("ucred size"))?;
    // SAFETY: the buffer and its length describe a valid `ucred`.
    let result = unsafe {
        libc::getsockopt(
            stream.as_raw_fd(),
            libc::SOL_SOCKET,
            libc::SO_PEERCRED,
            (&raw mut credentials).cast(),
            &mut length,
        )
    };
    if result != 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(credentials.uid)
}

/// The uid of the process at the other end of `stream`.
#[cfg(not(any(target_os = "linux", target_os = "android")))]
pub fn peer_uid(stream: &UnixStream) -> io::Result<u32> {
    let mut uid: libc::uid_t = libc::uid_t::MAX;
    let mut gid: libc::gid_t = libc::gid_t::MAX;
    // SAFETY: both pointers are valid for writing.
    let result = unsafe { libc::getpeereid(stream.as_raw_fd(), &mut uid, &mut gid) };
    if result != 0 {
        return Err(io::Error::last_os_error());
    }
    Ok(uid)
}

/// Whether the peer may go on: its uid is known and equals ours.
pub fn same_user(peer: io::Result<u32>, own: u32) -> bool {
    matches!(peer, Ok(uid) if uid == own)
}

/// Whether the other end of `stream` closed: a peek that does not wait
/// reads the end of the stream. Unread bytes or nothing yet: still there.
pub fn hung_up(stream: &UnixStream) -> bool {
    let mut byte = 0_u8;
    // SAFETY: the buffer is one valid byte; MSG_PEEK leaves it in the socket.
    let read = unsafe {
        libc::recv(
            stream.as_raw_fd(),
            (&raw mut byte).cast(),
            1,
            libc::MSG_PEEK | libc::MSG_DONTWAIT,
        )
    };
    if read == 0 {
        return true;
    }
    read < 0
        && !matches!(
            io::Error::last_os_error().kind(),
            io::ErrorKind::WouldBlock | io::ErrorKind::Interrupted
        )
}

#[cfg(test)]
mod tests {
    use std::io::{Read, Write};

    use super::*;

    #[test]
    fn a_peer_of_our_own_process_is_our_user() {
        let (left, _right) = UnixStream::pair().unwrap();
        assert_eq!(peer_uid(&left).unwrap(), own_uid());
        assert!(same_user(peer_uid(&left), own_uid()));
    }

    #[test]
    fn a_closed_peer_is_hung_up_and_unread_bytes_are_not() {
        let (left, right) = UnixStream::pair().unwrap();
        assert!(!hung_up(&left), "open, nothing sent");
        (&right).write_all(b"x").unwrap();
        assert!(!hung_up(&left), "a byte waits");
        let mut byte = [0_u8];
        (&left).read_exact(&mut byte).unwrap();
        drop(right);
        assert!(hung_up(&left));
    }

    #[test]
    fn another_user_or_an_unknown_peer_is_refused() {
        let own = own_uid();
        assert!(!same_user(Ok(own.wrapping_add(1)), own));
        assert!(!same_user(Err(io::Error::other("no credentials")), own));
    }
}
