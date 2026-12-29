use super::*;
use crate::studio_mods::{is_package, LINK};

pub(super) fn excluded(
    catalog: &ModCatalog,
    mods: &[String],
    report: &Value,
) -> Option<Vec<String>> {
    if report["complete"] != true {
        return None;
    }
    let mut excluded = BTreeSet::new();
    for row in report["rows"].as_array()? {
        match (row["kind"].as_str()?, row["state"].as_str()?) {
            ("loader", "initial" | "same") => (),
            ("loader", _) => return None,
            ("jar" | "native", "initial" | "new" | "changed" | "same") => {
                excluded.insert(row["id"].as_str()?.to_owned());
            }
            _ => (),
        }
    }
    if excluded.is_empty() {
        return None;
    }
    let resolve = |id: &str| catalog.resolve(id.trim().trim_start_matches('\\'));
    let mut parents: BTreeMap<String, BTreeSet<String>> = BTreeMap::new();
    let mut seen = BTreeSet::new();
    let mut queue = Vec::new();
    let mut roots = Vec::new();
    for original in mods {
        let m = resolve(original)?;
        roots.push((original, &m.id));
        queue.push(m);
    }
    while let Some(m) = queue.pop() {
        if !seen.insert((&m.id, &m.root_dir)) {
            continue;
        }
        if is_package(&m.id) {
            excluded.insert(m.id.clone());
        }
        for requirement in &m.info.require {
            let dep = resolve(requirement)?;
            parents
                .entry(dep.id.clone())
                .or_default()
                .insert(m.id.clone());
            queue.push(dep);
        }
    }
    let mut affected: Vec<_> = excluded.iter().cloned().collect();
    while let Some(id) = affected.pop() {
        if id == LINK {
            return None;
        }
        for parent in parents.remove(&id).unwrap_or_default() {
            if excluded.insert(parent.clone()) {
                affected.push(parent);
            }
        }
    }
    let result: Vec<_> = roots
        .into_iter()
        .filter(|(_, id)| excluded.contains(*id))
        .map(|(id, _)| id.clone())
        .collect();
    (!result.is_empty()).then_some(result)
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::guardian::tests::Fixture;

    #[test]
    fn trial_omits_every_dependent_and_keeps_original_ids_and_order() {
        let _home = crate::zomboid_folder::empty_test_home();
        let f = Fixture::fresh();
        f.add("First", "require=Middle");
        f.add("Middle", "require=Library");
        f.add("Second", "require=Library");
        fs::write(f.add("Library", "").join("lib.jar"), "sample").unwrap();
        fs::write(f.add("Native", "").join("plugin.dll"), "sample").unwrap();
        f.add("Keep", "");
        f.add("Z_PZModStudio_TestPack", "");
        f.add(LINK, "");
        let mods = [
            "101/First",
            "Keep",
            "Native",
            "\\Second",
            "Z_PZModStudio_TestPack",
            LINK,
        ]
        .map(str::to_string);
        let cat = crate::catalog::build_catalog_readonly("", &f.0.to_string_lossy(), None);
        let files = collect(&cat, &mods, &f.0).unwrap();
        let path = f.0.join("state/one.json");
        let mut report = compare("one", &mods, files, &path, "review", None).unwrap();
        assert_eq!(
            excluded(&cat, &mods, &report).unwrap(),
            ["101/First", "Native", "\\Second", "Z_PZModStudio_TestPack"]
        );
        report["complete"] = json!(false);
        assert_eq!(excluded(&cat, &mods, &report), None);
        report["complete"] = json!(true);
        report["rows"]
            .as_array_mut()
            .unwrap()
            .push(json!({"kind":"loader","state":"changed"}));
        assert_eq!(excluded(&cat, &mods, &report), None);
        report["rows"].as_array_mut().unwrap().pop();
        report["rows"]
            .as_array_mut()
            .unwrap()
            .push(json!({"id":LINK,"kind":"jar","state":"new"}));
        assert_eq!(excluded(&cat, &mods, &report), None);
    }
}
