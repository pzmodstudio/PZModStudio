use std::collections::BTreeSet;

pub(super) fn url(s: &str, hosts: &mut BTreeSet<String>) {
    if hosts.len() > 64 {
        return;
    }
    let s = s.trim();
    if s.len() > 4096
        || !s
            .get(..7)
            .is_some_and(|p| p.eq_ignore_ascii_case("http://"))
            && !s
                .get(..8)
                .is_some_and(|p| p.eq_ignore_ascii_case("https://"))
    {
        return;
    }
    let Ok(parsed) = tauri::Url::parse(s) else {
        return;
    };
    let Some(host) = parsed.host_str() else {
        return;
    };
    let host = host.trim_end_matches('.');
    if host.len() > 253
        || !host.contains('.')
        || host.ends_with(".local")
        || host.ends_with(".localhost")
        || host.split('.').any(|part| {
            part.len() > 63
                || part.is_empty()
                || !part.bytes().all(|b| b.is_ascii_alphanumeric() || b == b'-')
        })
    {
        return;
    }
    if let Ok(ip) = host.parse::<std::net::Ipv4Addr>() {
        if ip.is_private() || ip.is_loopback() || ip.is_link_local() || ip.is_unspecified() {
            return;
        }
    }
    hosts.insert(host.to_owned());
}

fn block(text: &str, at: usize) -> Option<(usize, usize, usize)> {
    let rest = text.get(at..)?.strip_prefix('[')?;
    let level = rest.bytes().take_while(|&c| c == b'=').count();
    let body = rest.get(level..)?.strip_prefix('[')?;
    let start = at + level + 2;
    let close = format!("]{}]", "=".repeat(level));
    let end = body.find(&close).map_or(text.len(), |i| start + i);
    Some((start, end, (end + close.len()).min(text.len())))
}

pub(super) fn lua(text: &str, hosts: &mut BTreeSet<String>) -> String {
    let b = text.as_bytes();
    let mut out = b.to_owned();
    let mut i = 0;
    while i < b.len() {
        match b[i] {
            b'-' if b.get(i + 1) == Some(&b'-') => {
                let stop = block(text, i + 2).map_or_else(
                    || text[i..].find('\n').map_or(text.len(), |n| i + n),
                    |(_, _, after)| after,
                );
                for ch in &mut out[i..stop] {
                    if *ch != b'\n' {
                        *ch = b' '
                    }
                }
                i = stop;
            }
            b'[' => {
                if let Some((start, end, after)) = block(text, i) {
                    url(&text[start..end], hosts);
                    i = after
                } else {
                    i += 1
                }
            }
            quote @ (b'"' | b'\'') => {
                i += 1;
                let start = i;
                while i < b.len() && b[i] != quote && b[i] != b'\n' {
                    if b[i] == b'\\' && i + 1 < b.len() {
                        i += 1
                    }
                    i += 1;
                }
                if b.get(i) == Some(&quote) {
                    url(&text[start..i], hosts)
                }
                i += 1;
            }
            _ => i += 1,
        }
    }
    String::from_utf8(out).unwrap_or_default()
}
