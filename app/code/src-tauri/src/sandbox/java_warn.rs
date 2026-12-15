use super::{java_mod_tag_line, rule_card, Severity, TranslatedErrorPayload};

const LINES_SHOWN: usize = 6;

pub fn zb_method_missing(line: &str) -> Option<(String, String)> {
    let rest = line.split("[ZB] [!] Method ").nth(1)?;
    let (method, class) = rest.split_once(" not found in ")?;
    let class = class.trim().trim_end_matches('.');
    let ok = !method.is_empty() && !method.contains(' ') && !class.is_empty() && !class.contains(' ');
    ok.then(|| (method.to_string(), class.to_string()))
}

pub fn zb_method_card(line: &str, counter: usize) -> Option<TranslatedErrorPayload> {
    let (method, class) = zb_method_missing(line)?;
    let short = class.rsplit('.').next().unwrap_or(&class).to_string();
    Some(rule_card(
        counter,
        line.trim(),
        "zb_method_missing",
        crate::catalog::issue_params(&[("method", &method), ("class", &class), ("short", &short)]),
        &format!("A Java patch was skipped: {} is not in {}", method, short),
        &format!(
            "ZombieBuddy did not apply a mod's Java patch to {}.{}: that method is not in the version loaded now, usually because the mod or game it patches was updated. What that patch did is missing; the game carries on.",
            class, method
        ),
        "Nothing to do to play. If a feature of a Java mod is missing, update that mod, or the mod it patches; its Workshop page often says which versions fit.",
        Severity::Warning,
    ))
}

pub fn zb_lua_class_skipped(line: &str) -> Option<(String, String)> {
    let rest = line.split("[ZB] [!] Class ").nth(1)?;
    let (class, tail) = rest.split_once(" is annotated with @LuaClass")?;
    let package = tail.split("exact package ").nth(1)?.split(',').next()?.trim();
    let ok = !class.is_empty() && !class.contains(' ') && !package.is_empty() && tail.contains("skipping exposure");
    ok.then(|| (class.to_string(), package.to_string()))
}

pub fn zb_lua_class_card(line: &str, counter: usize) -> Option<TranslatedErrorPayload> {
    let (class, package) = zb_lua_class_skipped(line)?;
    let short = class.rsplit('.').next().unwrap_or(&class).to_string();
    let card = rule_card(counter, line.trim(), "zb_lua_class_skipped", crate::catalog::issue_params(&[("mod", &package), ("package", &package)]), "", "", "", Severity::Warning);
    let mut group = WarnGroup { owner: None, lines: vec![short.clone()], count: 1, card };
    rewrite(&mut group);
    group.card.params.insert("what".to_string(), short);
    Some(group.card)
}

pub fn java_mod_warn(line: &str) -> Option<(String, String)> {
    let (tag, rest) = java_mod_tag_line(line)?;
    let lower = rest.to_ascii_lowercase();
    let what = rest.get(6..).filter(|_| lower.starts_with("[warn]"))?.trim();
    (!what.is_empty()).then(|| (tag, what.to_string()))
}

pub fn java_warn_card(line: &str, counter: usize) -> Option<TranslatedErrorPayload> {
    let (tag, what) = java_mod_warn(line)?;
    let mut card = rule_card(counter, line.trim(), "java_mod_warn", crate::catalog::issue_params(&[("mod", &tag), ("tag", &tag)]), "", "", "", Severity::Warning);
    card.mod_name = Some(tag);
    card.params.insert("what".to_string(), what);
    Some(card)
}

struct WarnGroup {
    owner: Option<String>,
    lines: Vec<String>,
    count: usize,
    card: TranslatedErrorPayload,
}

#[derive(Default)]
pub struct Warns {
    groups: Vec<WarnGroup>,
}

impl Warns {
    pub fn clear(&mut self) {
        self.groups.clear();
    }

    pub fn add(&mut self, card: TranslatedErrorPayload, repeats: bool) -> Option<TranslatedErrorPayload> {
        let what = card.params.get("what").cloned().unwrap_or_default();
        let at = match self.groups.iter().position(|g| g.owner == card.mod_name && g.card.code == card.code) {
            Some(at) => at,
            None => {
                self.groups.push(WarnGroup { owner: card.mod_name.clone(), lines: Vec::new(), count: 0, card });
                self.groups.len() - 1
            }
        };
        let group = &mut self.groups[at];
        group.count += 1;
        let new = !group.lines.contains(&what);
        if new {
            group.lines.push(what);
        }
        if !new && !(repeats && super::count_step(group.count)) {
            return None;
        }
        rewrite(group);
        Some(group.card.clone())
    }
}

fn listed(lines: &[String], quoted: bool) -> String {
    let shown: Vec<String> = lines.iter().take(LINES_SHOWN).map(|l| if quoted { format!("\"{}\"", l) } else { l.clone() }).collect();
    let more = lines.len().saturating_sub(LINES_SHOWN);
    format!("{}{}", shown.join(if quoted { "; " } else { ", " }), if more > 0 { format!(" and {} more", more) } else { String::new() })
}

fn rewrite(group: &mut WarnGroup) {
    let name = group.owner.clone().or_else(|| group.card.params.get("mod").cloned()).unwrap_or_default();
    match group.card.code.as_str() {
        "java_mod_error" => rewrite_error(group, &name),
        "zb_lua_class_skipped" => rewrite_lua_class(group, &name),
        _ => rewrite_warn(group, &name),
    }
    if group.count > 1 {
        group.card.params.insert("times".to_string(), group.count.to_string());
    }
}

fn rewrite_error(group: &mut WarnGroup, name: &str) {
    if group.lines.len() < 2 {
        return;
    }
    let said = listed(&group.lines, true);
    let card = &mut group.card;
    card.title = format!("{} wrote errors of its own to the log", name);
    card.explanation = format!(
        "{} wrote {} error lines itself: {}. It caught each one and went on. Lines that differ only in a name are usually one failure, often a mod it builds on being a version it does not know.",
        name,
        group.lines.len(),
        said
    );
    card.recommended_action = "Nothing to do: the mod handled it itself. If what the lines name is missing in game, Save report makes a text for its author (the Studio cannot change a mod's Java).".to_string();
    card.params.insert("variant".to_string(), "many".to_string());
    card.params.insert("what".to_string(), said);
    card.params.insert("lines".to_string(), group.lines.len().to_string());
}

fn rewrite_lua_class(group: &mut WarnGroup, name: &str) {
    let package = group.card.params.get("package").cloned().unwrap_or_default();
    let said = listed(&group.lines, false);
    let card = &mut group.card;
    card.title = format!("ZombieBuddy did not show {} of {}'s Java classes to Lua", group.lines.len(), name);
    card.explanation = format!(
        "ZombieBuddy skipped {}: they are marked for Lua but sit outside the package {} it expects. The mod's Lua cannot call them; often nothing shows in game.",
        said, package
    );
    card.recommended_action = format!("Nothing to do to play. It is for the author of {}; if a feature of it is missing, update it.", name);
    card.params.insert("mod".to_string(), name.to_string());
    card.params.insert("what".to_string(), said);
    card.params.insert("lines".to_string(), group.lines.len().to_string());
}

fn rewrite_warn(group: &mut WarnGroup, name: &str) {
    let said = listed(&group.lines, true);
    let card = &mut group.card;
    card.title = format!("{} turned part of itself off or down", name);
    card.explanation = format!(
        "{} warned in the log: {}. It went on; only what each line names is off or drawn another way, usually because a mod it builds on has a version it does not know.",
        name, said
    );
    card.recommended_action = format!("Nothing to do to play. If what a line names matters to you, update {} or the mod it names; its Workshop page often says which versions fit.", name);
    card.params.insert("mod".to_string(), name.to_string());
    card.params.insert("what".to_string(), said);
    card.params.insert("lines".to_string(), group.lines.len().to_string());
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn zombiebuddy_skipping_a_patch_and_a_java_mods_warning_are_read() {
        assert_eq!(zb_method_missing("LOG  : General      f:0> [ZB] [!] Method snapshot not found in viewpoint.FP."), Some(("snapshot".to_string(), "viewpoint.FP".to_string())));
        assert_eq!(
            java_mod_warn("LOG  : General      f:0> [TrueWeathers][warn] vehicle glass: Viewpoint's vehicle_glass.frag is not the one this version knows; rain on vehicle glass off."),
            Some(("TrueWeathers".to_string(), "vehicle glass: Viewpoint's vehicle_glass.frag is not the one this version knows; rain on vehicle glass off".to_string()))
        );
        assert!(java_mod_warn("LOG  : General      f:0> [TrueWeathers] ready.").is_none());
    }

    #[test]
    fn one_card_per_mod_lists_its_warnings_once_each() {
        let mut warns = Warns::default();
        let a = "LOG  : General f:0> [TrueWeathers][warn] vehicle glass: off.";
        let b = "LOG  : General f:0> [TrueWeathers][warn] shadows: off.";
        let first = warns.add(java_warn_card(a, 1).unwrap(), false).unwrap();
        assert!(warns.add(java_warn_card(a, 2).unwrap(), false).is_none());
        let second = warns.add(java_warn_card(b, 3).unwrap(), false).unwrap();
        assert_eq!(first.id, second.id);
        assert!(second.explanation.contains("vehicle glass") && second.explanation.contains("shadows"));
        assert_eq!(second.params.get("times").map(String::as_str), Some("3"));
    }
}
