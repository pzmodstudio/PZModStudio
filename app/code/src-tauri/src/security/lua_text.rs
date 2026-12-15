fn escape_at(b: &[u8], i: usize) -> Option<(u8, usize)> {
    if b.get(i) != Some(&b'\\') {
        return None;
    }
    if matches!(b.get(i + 1), Some(b'x') | Some(b'X')) {
        let hex = std::str::from_utf8(b.get(i + 2..i + 4)?).ok()?;
        return u8::from_str_radix(hex, 16).ok().map(|v| (v, i + 4));
    }
    let digits = b[i + 1..].iter().take(3).take_while(|c| c.is_ascii_digit()).count();
    if digits == 0 {
        return None;
    }
    let n: u32 = std::str::from_utf8(&b[i + 1..i + 1 + digits]).ok()?.parse().ok()?;
    u8::try_from(n).ok().map(|v| (v, i + 1 + digits))
}

pub fn opaque_escapes(text: &str) -> usize {
    let b = text.as_bytes();
    let mut count = 0;
    let mut i = 0;
    while i < b.len() {
        let Some((first, mut next)) = escape_at(b, i) else {
            i += 1;
            continue;
        };
        let mut run = vec![first];
        while let Some((v, n)) = escape_at(b, next) {
            run.push(v);
            next = n;
        }
        let text_bytes = run.iter().any(|v| *v >= 0x80) && std::str::from_utf8(&run).is_ok();
        if !text_bytes {
            count += run.len();
        }
        i = next;
    }
    count
}

pub fn literals_with_join(code: &str) -> Vec<(String, bool)> {
    let mut out = Vec::new();
    let chars: Vec<char> = code.chars().collect();
    let mut i = 0;
    while i < chars.len() {
        let c = chars[i];
        if c != '"' && c != '\'' {
            i += 1;
            continue;
        }
        let before: String = chars[..i].iter().collect();
        let joined = before.trim_end().ends_with("..");
        let mut lit = String::new();
        let mut escaped = false;
        i += 1;
        while i < chars.len() {
            let d = chars[i];
            i += 1;
            if escaped {
                lit.push(d);
                escaped = false;
            } else if d == '\\' {
                escaped = true;
            } else if d == c {
                break;
            } else {
                lit.push(d);
            }
        }
        out.push((lit, joined));
    }
    out
}

pub fn escapes_folder(lit: &str, joined: bool) -> bool {
    let l = lit.replace('\\', "/");
    let climbs = l.starts_with("../") || l.contains("/../") || l == "..";
    if joined || l.chars().all(|c| c == '/') {
        return climbs;
    }
    climbs || l.contains(":/") || l.starts_with('/')
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn utf8_text_written_as_escapes_hides_nothing() {
        let words = "\\230\\156\\168\\229\\183\\165".repeat(60);
        assert_eq!(opaque_escapes(&format!("local k = \"{}\"", words)), 0);
        let bytes = "\\27\\76\\117\\97\\81\\0\\1\\4".repeat(40);
        assert_eq!(opaque_escapes(&format!("local c = \"{}\"", bytes)), 320);
    }

    #[test]
    fn a_slash_joined_into_a_path_stays_inside() {
        let lits = literals_with_join("(ModName, \"media/lua/Translate/\" .. Language .. \"/\" .. fileName, false)");
        assert!(lits.iter().all(|(l, j)| !escapes_folder(l, *j)), "{:?}", lits);
        assert!(escapes_folder("../../Windows/run.bat", false));
        assert!(escapes_folder("/etc/passwd", false));
        assert!(escapes_folder("x/../../y", true));
    }
}
