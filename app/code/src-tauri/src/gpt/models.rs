use super::{Result, Server};
use serde_json::{json, Value};

pub fn list(server: &mut Server) -> Result<Vec<Value>> {
    let mut result = Vec::new();
    let mut cursor = Value::Null;
    for _ in 0..8 {
        let page = server.call(
            "model/list",
            json!({"limit":100,"includeHidden":false,"cursor":cursor}),
        )?;
        for m in page["data"].as_array().ok_or("failed")? {
            let Some(id) = m["model"].as_str().filter(|s| !s.is_empty()) else {
                continue;
            };
            if m["hidden"] != false
                || !m["inputModalities"]
                    .as_array()
                    .is_some_and(|v| v.iter().any(|x| x == "text"))
            {
                continue;
            }
            let efforts: Vec<_> = m["supportedReasoningEfforts"]
                .as_array()
                .into_iter()
                .flatten()
                .filter_map(|v| v["reasoningEffort"].as_str())
                .collect();
            result.push(json!({"id":id,"name":m["displayName"].as_str().unwrap_or(id),"efforts":efforts,"defaultEffort":m["defaultReasoningEffort"],"primary":m["isDefault"]==true}));
        }
        cursor = page["nextCursor"].clone();
        if !cursor.is_string() {
            break;
        }
    }
    Ok(result)
}

pub fn attach(server: &mut Server, mut info: Value) -> Value {
    if let Ok(items) = list(server) {
        info["models"] = json!(items);
    }
    info
}

pub fn validate(items: &[Value], model: Option<&str>, effort: Option<&str>) -> Result<()> {
    let id = model.ok_or("selection")?;
    let item = items.iter().find(|v| v["id"] == id).ok_or("selection")?;
    if let Some(e) = effort {
        if !item["efforts"]
            .as_array()
            .is_some_and(|list| list.iter().any(|x| x == e))
        {
            return Err("selection");
        }
    }
    Ok(())
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn valid_pairs_only() {
        let items = [
            json!({"id":"a","efforts":["low","high"]}),
            json!({"id":"b","efforts":[]}),
        ];
        assert!(validate(&items, Some("a"), Some("high")).is_ok());
        assert!(validate(&items, Some("b"), None).is_ok());
        assert!(validate(&items, Some("b"), Some("high")).is_err());
        assert!(validate(&items, Some("other"), None).is_err());
        assert!(validate(&items, None, Some("low")).is_err());
    }

    #[test]
    #[ignore]
    fn signed_in_catalog() {
        let data = super::super::run("status", "", false).unwrap();
        println!("{}", data["models"]);
        assert!(!data["models"].as_array().unwrap().is_empty());
    }
}
