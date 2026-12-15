use super::{Case, ErrSpec, SessionSpec};
use chrono::{Duration, NaiveDateTime, TimeZone};

pub struct Built {
    pub text: String,
    pub server: bool,
    pub bad: Option<bool>,
    pub label: String,
}

pub fn parse_at(at: &str) -> NaiveDateTime {
    NaiveDateTime::parse_from_str(at, "%Y-%m-%d %H:%M").unwrap_or_else(|e| panic!("time {:?}: {}", at, e))
}

pub fn unix(at: &str) -> u64 {
    chrono::Local.from_local_datetime(&parse_at(at)).earliest().map(|t| t.timestamp().max(0) as u64).unwrap_or(0)
}

pub fn expand_list(case: &Case, entries: &[String]) -> Vec<String> {
    let mut out: Vec<String> = Vec::new();
    for e in entries {
        if let Some(name) = e.strip_prefix('@') {
            for m in case.lists.get(name).unwrap_or_else(|| panic!("{}: no list {}", case.id, name)) {
                if !out.contains(m) {
                    out.push(m.clone());
                }
            }
        } else if let Some(gone) = e.strip_prefix('!') {
            out.retain(|m| m != gone);
        } else if !out.contains(e) {
            out.push(e.clone());
        }
    }
    out
}

fn stamp(t: NaiveDateTime) -> String {
    format!("[{}]", t.format("%d-%m-%y %H:%M:%S%.3f"))
}

fn log(out: &mut String, t: NaiveDateTime, tag: &str, text: &str) {
    out.push_str(&format!("{} LOG  : {:<12} f:0> {}\n", stamp(t), tag, text));
}

fn name_of(case: &Case, id: &str) -> String {
    case.mods.get(id).and_then(|m| m.name.clone()).unwrap_or_else(|| id.to_string())
}

fn error_block(out: &mut String, t: NaiveDateTime, name: &str, e: &ErrSpec) {
    let func = if e.func.is_empty() { "update" } else { &e.func };
    let file = if e.file.is_empty() { "Main.lua" } else { &e.file };
    let msg = if e.msg.is_empty() { "attempted index: x of non-table: null" } else { &e.msg };
    out.push_str(&format!("{} ERROR: General      f:3> Lua((MOD:{})).{}> Exception thrown\n", stamp(t), name, func));
    out.push_str(&format!("\tjava.lang.RuntimeException: {} at KahluaUtil.fail(KahluaUtil.java:100).\n\tStack trace:\n", msg));
    out.push_str("\t\tse.krka.kahlua.vm.KahluaUtil.fail(KahluaUtil.java:100)\n");
    out.push_str(&format!("\t\tLua((MOD:{})).{}({}:{})\n", name, func, file, e.line.max(1)));
}

fn fatal_block(out: &mut String, t: NaiveDateTime) {
    out.push_str(&format!("{} ERROR: General      f:0 at GameWindow.uncaughtException        > Unhandled java.lang.NoClassDefFoundError thrown by thread MainThread..\n", stamp(t)));
    out.push_str(&format!("{} ERROR: General      f:0> GameWindow.uncaughtException> Exception thrown\n", stamp(t)));
    out.push_str("\tjava.lang.NoClassDefFoundError: viewpoint/core/Frame at Class.getDeclaredMethods0 (Native Method). Message: Unhandled java.lang.NoClassDefFoundError thrown by thread MainThread.\n");
    out.push_str("\tStack trace:\n\tCaused by: java.lang.ClassNotFoundException: viewpoint.core.Frame\n");
    out.push_str("\t\tse.krka.kahlua.integration.expose.LuaJavaClassExposer.exposeMethods(LuaJavaClassExposer.java:394)\n");
    out.push_str("\t\tme.zed_0xff.zombie_buddy.Exposer.exposeClassNow(Exposer.java:103)\n");
    out.push_str("\t\tzombie.Lua.LuaManager.init(LuaManager.java:1131)\n");
}

pub fn session_text(case: &Case, s: &SessionSpec, start: NaiveDateTime, with_errors: bool) -> String {
    let build = s.build.clone().unwrap_or_else(|| format!("{}.2", case.build));
    let mut out = String::new();
    let mut t = start;
    log(&mut out, t, "General", &format!("{}.", t.format("%d-%m-%Y %H:%M:%S")));
    log(&mut out, t, "General", &format!("version={} 3d39148846 integrity=pending demo=false.", build));
    for m in expand_list(case, &s.mods) {
        log(&mut out, t, "Mod", &format!("loading {}.", m));
    }
    t += Duration::seconds(30);
    let reached = s.reached.as_str();
    if s.server && reached == "started" {
        log(&mut out, t, "Network", "*** SERVER STARTED ****.");
    } else if reached == "menu" || reached == "game" {
        log(&mut out, t, "General", "STATE: exit zombie.gameStates.TermsOfServiceState.");
    }
    if reached == "game" {
        t += Duration::seconds(40);
        log(&mut out, t, "General", "game loading took 40 seconds.");
    }
    if with_errors {
        t += Duration::seconds(5);
        for e in &s.errors {
            error_block(&mut out, t, &name_of(case, &e.mod_id), e);
        }
    }
    if s.oom {
        log(&mut out, t, "General", "java.lang.OutOfMemoryError: Java heap space.");
    }
    if s.fatal {
        fatal_block(&mut out, t);
    }
    let end = start + Duration::minutes(s.minutes.max(1) as i64);
    if s.exit {
        log(&mut out, end.max(t), "General", "GameThread exited..");
    } else {
        log(&mut out, end.max(t), "General", "[ZB] Transformed: zombie.characters.IsoPlayer (retransformed).");
    }
    out
}

pub fn build(case: &Case) -> Vec<Built> {
    let mut out = Vec::new();
    for (i, s) in case.sessions.iter().enumerate() {
        if let Some(file) = &s.log {
            let bytes = std::fs::read(case.dir.join(file)).unwrap_or_else(|e| panic!("{}: {}: {}", case.id, file, e));
            out.push(Built { text: String::from_utf8_lossy(&bytes).into_owned(), server: s.server, bad: s.bad, label: file.clone() });
            continue;
        }
        let start = parse_at(&s.at);
        let step = Duration::hours(s.every_hours.unwrap_or(6) as i64);
        let marks: Vec<bool> = match &s.pattern {
            Some(p) => p.chars().map(|c| c == 'X').collect(),
            None => vec![!s.errors.is_empty(); s.repeat.unwrap_or(1) as usize],
        };
        for (n, with_errors) in marks.iter().enumerate() {
            let at = start + step * n as i32;
            out.push(Built { text: session_text(case, s, at, *with_errors), server: s.server, bad: s.bad, label: format!("#{} {}", i, at.format("%m-%d %H:%M")) });
        }
    }
    out
}
