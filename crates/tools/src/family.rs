//! Which sites yt-dlp has to be kept on IPv4 for. A browser tries IPv6 and IPv4 side by side and
//! takes the one that answers; yt-dlp tries the IPv6 address first and waits for its whole
//! timeout before the next. Where a network gives a computer IPv6 that doesn't reach a site
//! (YouTube over some providers and VPNs), every request of a look-up lost 20 s that way: one of
//! 8 s took over three minutes, past the time a look-up gets. The site is tried both ways here
//! first, once in a while, and yt-dlp is told `--force-ipv4` when only IPv4 answers.

use std::collections::HashMap;
use std::net::{SocketAddr, TcpStream, ToSocketAddrs};
use std::sync::Mutex;
use std::sync::mpsc::channel;
use std::time::{Duration, Instant};

/// The most the check may take (name look-up, connections).
const WAIT: Duration = Duration::from_secs(3);
/// How long IPv6 may still answer once IPv4 has.
const GRACE: Duration = Duration::from_millis(500);
/// A site kept on IPv4 stays so for longer than a looked-up page serves its download
/// (`resolve::PAGE_FRESH`): YouTube's links are good only from the address that asked for them.
const KEEP_IPV4: Duration = Duration::from_secs(30 * 60);
/// A site IPv6 reaches is tried again soon: the network may change under a running MyNoX.
const KEEP_FINE: Duration = Duration::from_secs(60);

/// What was found for a host and port, and when.
type Found = HashMap<(String, u16), (bool, Instant)>;
static FOUND: Mutex<Option<Found>> = Mutex::new(None);

/// Must yt-dlp be kept on IPv4 for `url`? True when its site has both kinds of address and only
/// the IPv4 one answers. Waits up to [`WAIT`] twice when it isn't known yet: not for the UI's
/// thread.
pub fn ipv4_only(url: &str) -> bool {
    let Some((host, port)) = site(url) else {
        return false;
    };
    let key = (host, port);
    if let Some((ipv4, at)) = kept(&key)
        && at.elapsed() < if ipv4 { KEEP_IPV4 } else { KEEP_FINE }
    {
        return ipv4;
    }
    let (v4, v6) = addresses(&key.0, key.1);
    let ipv4 = match (v4, v6) {
        (Some(v4), Some(v6)) => only_ipv4_answers(v4, v6),
        _ => false,
    };
    FOUND
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .get_or_insert_default()
        .insert(key, (ipv4, Instant::now()));
    ipv4
}

fn kept(key: &(String, u16)) -> Option<(bool, Instant)> {
    FOUND
        .lock()
        .unwrap_or_else(|e| e.into_inner())
        .as_ref()?
        .get(key)
        .copied()
}

/// The host name and port of a web address (an IP address has one kind only).
fn site(url: &str) -> Option<(String, u16)> {
    let url = url::Url::parse(url.trim()).ok()?;
    let url::Host::Domain(host) = url.host()? else {
        return None;
    };
    Some((host.to_ascii_lowercase(), url.port_or_known_default()?))
}

/// The host's first IPv4 and first IPv6 address (none: no such address, or no answer in time).
fn addresses(host: &str, port: u16) -> (Option<SocketAddr>, Option<SocketAddr>) {
    let (tx, rx) = channel();
    let host = host.to_owned();
    std::thread::spawn(move || {
        let found: Vec<SocketAddr> = (host.as_str(), port)
            .to_socket_addrs()
            .map(Iterator::collect)
            .unwrap_or_default();
        let _ = tx.send(found);
    });
    let found = rx.recv_timeout(WAIT).unwrap_or_default();
    (
        found.iter().find(|a| a.is_ipv4()).copied(),
        found.iter().find(|a| a.is_ipv6()).copied(),
    )
}

/// Both tried at once: true when `v4` answers and `v6` doesn't, soon after it at the latest.
/// False when IPv6 answers, and when neither does (nothing is known then).
fn only_ipv4_answers(v4: SocketAddr, v6: SocketAddr) -> bool {
    let (tx, rx) = channel();
    for addr in [v4, v6] {
        let tx = tx.clone();
        std::thread::spawn(move || {
            let up = TcpStream::connect_timeout(&addr, WAIT).is_ok();
            let _ = tx.send((addr.is_ipv6(), up));
        });
    }
    let mut until = Instant::now() + WAIT;
    let (mut v4_up, mut v6_down) = (false, false);
    while !(v4_up && v6_down) {
        match rx.recv_timeout(until.saturating_duration_since(Instant::now())) {
            Ok((true, true)) | Ok((false, false)) => return false,
            Ok((true, false)) => v6_down = true,
            Ok((false, true)) => {
                v4_up = true;
                until = until.min(Instant::now() + GRACE);
            }
            Err(_) => return v4_up,
        }
    }
    true
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::net::TcpListener;

    #[test]
    fn a_site_is_a_host_name_and_its_port() {
        assert_eq!(
            site("http://YouTube.com/shorts/x"),
            Some(("youtube.com".into(), 80))
        );
        assert_eq!(site("https://a.test:8443/v"), Some(("a.test".into(), 8443)));
        // One kind of address only: nothing to choose.
        assert_eq!(site("https://127.0.0.1/v"), None);
        assert_eq!(site("https://[::1]/v"), None);
        assert_eq!(site("not an address"), None);
    }

    /// IPv6 that leads nowhere (the discard prefix, RFC 6666: no answer, or no route at all)
    /// beside IPv4 that answers: IPv4 only, without waiting for the whole timeout.
    #[test]
    fn ipv6_that_leads_nowhere_leaves_ipv4() {
        let l = TcpListener::bind("127.0.0.1:0").unwrap();
        let start = Instant::now();
        assert!(only_ipv4_answers(
            l.local_addr().unwrap(),
            "[100::1]:443".parse().unwrap()
        ));
        assert!(start.elapsed() < WAIT, "{:?}", start.elapsed());
    }

    #[test]
    fn working_ipv6_is_left_alone() {
        let v4 = TcpListener::bind("127.0.0.1:0").unwrap();
        // A computer without IPv6 at all has nothing to check here.
        let Ok(v6) = TcpListener::bind("[::1]:0") else {
            return;
        };
        assert!(!only_ipv4_answers(
            v4.local_addr().unwrap(),
            v6.local_addr().unwrap()
        ));
    }

    /// Neither answers: nothing is known, yt-dlp says what is wrong itself.
    #[test]
    fn a_site_that_is_down_is_not_put_on_ipv4() {
        let closed = {
            let l = TcpListener::bind("127.0.0.1:0").unwrap();
            l.local_addr().unwrap()
        };
        assert!(!only_ipv4_answers(closed, "[100::1]:443".parse().unwrap()));
    }
}
