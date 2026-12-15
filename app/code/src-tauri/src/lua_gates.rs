fn quoted_after(rest: &str) -> Option<String> {
    let rest = rest.trim_start();
    let q = rest.chars().next().filter(|c| *c == '"' || *c == '\'')?;
    let body = &rest[1..];
    body.find(q).map(|end| body[..end].to_string())
}

pub fn required_paths(raw: &str) -> Vec<String> {
    let mut out = Vec::new();
    for (at, _) in raw.match_indices("require") {
        let before = raw[..at].chars().next_back();
        if before.is_some_and(|c| c.is_alphanumeric() || c == '_' || c == '.' || c == ':') {
            continue;
        }
        let mut rest = raw[at + "require".len()..].trim_start();
        if let Some(r) = rest.strip_prefix('(').or_else(|| rest.strip_prefix(',')) {
            rest = r;
        }
        if let Some(path) = quoted_after(rest) {
            let p = module_of(&path);
            if !p.is_empty() && !out.contains(&p) {
                out.push(p);
            }
        }
    }
    out
}

pub fn module_of(path: &str) -> String {
    let p = path.replace('\\', "/").to_lowercase();
    let p = p.trim_start_matches('/');
    p.strip_suffix(".lua").unwrap_or(p).to_string()
}

pub fn module_of_file(rel: &str) -> String {
    let m = module_of(rel);
    for phase in ["shared/", "client/", "server/"] {
        if let Some(rest) = m.strip_prefix(phase) {
            return rest.to_string();
        }
    }
    m
}

fn strings_in(text: &str) -> Vec<String> {
    let mut out = Vec::new();
    let mut rest = text;
    while let Some(at) = rest.find(['"', '\'']) {
        let q = rest[at..].chars().next().unwrap_or('"');
        let body = &rest[at + 1..];
        let Some(end) = body.find(q) else { break };
        out.push(body[..end].to_string());
        rest = &body[end + 1..];
    }
    out
}

pub fn early_gate(raw: &str, if_line: u32, return_line: u32) -> Option<(bool, Vec<String>)> {
    let lines: Vec<&str> = raw.lines().skip(if_line.saturating_sub(1) as usize).take((return_line + 1).saturating_sub(if_line) as usize).collect();
    let test = lines.join(" ");
    let test = test.split(" then").next().unwrap_or(&test);
    if !(test.contains("isModActive") || test.contains("getActivatedMods")) {
        return None;
    }
    let negated = test.trim_start().trim_start_matches("if").trim_start().starts_with("not");
    let mods = strings_in(test);
    (!mods.is_empty()).then_some((negated, mods))
}

pub fn stops_with(gate: &(bool, Vec<String>), on: &dyn Fn(&str) -> bool) -> bool {
    let any_on = gate.1.iter().any(|m| on(m));
    if gate.0 {
        !any_on
    } else {
        any_on
    }
}

pub fn type_test(part: &str) -> Option<(String, bool)> {
    let t = part.trim().trim_start_matches('(').trim();
    let inner = t.strip_prefix("type(")?.trim_start();
    let close = inner.find(')')?;
    let name = inner[..close].trim();
    let ok = !name.is_empty() && name.chars().all(|c| c.is_alphanumeric() || c == '_' || c == '.');
    if !ok {
        return None;
    }
    let rest = inner[close + 1..].trim_start();
    if rest.starts_with("~=") {
        Some((name.to_string(), true))
    } else if rest.starts_with("==") {
        Some((name.to_string(), false))
    } else {
        None
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_requires_in_every_shape() {
        let raw = "require \"A/B\"\nlocal x = require('C.lua')\npcall(require, \"Neat_Building/Box\")\nfoo.require(\"no\")\n";
        assert_eq!(required_paths(raw), ["a/b", "c", "neat_building/box"]);
        assert_eq!(module_of_file("client/Neat_Building/Box.lua"), "neat_building/box");
    }

    #[test]
    fn a_gate_on_a_mod_that_is_off_stops_the_file() {
        let raw = "local x = 1\nif not isModActive({ \"SpnHairAPI\" }) then return end\n";
        let gate = early_gate(raw, 2, 2).expect("a gate");
        assert_eq!(gate, (true, vec!["SpnHairAPI".to_string()]));
        assert!(stops_with(&gate, &|_| false));
        assert!(!stops_with(&gate, &|m| m == "SpnHairAPI"));
        let on = early_gate("if getActivatedMods():contains(\"X\") then\n return\nend\n", 1, 2).expect("a gate");
        assert!(stops_with(&on, &|m| m == "X"));
        assert_eq!(early_gate("if not NBRL_Box then return end\n", 1, 1), None);
    }

    #[test]
    fn a_type_test_names_what_it_checks() {
        assert_eq!(type_test("type(GetData) ~= \"        \""), Some(("GetData".to_string(), true)));
        assert_eq!(type_test("type(a.b) == \"   \""), Some(("a.b".to_string(), false)));
        assert_eq!(type_test("type(x(1)) == \" \""), None);
        assert_eq!(type_test("tostring(x) == \" \""), None);
    }
}
