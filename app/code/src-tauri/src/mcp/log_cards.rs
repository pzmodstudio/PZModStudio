use crate::sandbox::{CardMaker, TranslatedErrorPayload};
use serde_json::{json, Value};
use std::collections::HashMap;
use std::io::BufRead;

fn error_shape(line: &str) -> String {
    let body = line.split_once('>').map(|(_, rest)| rest).unwrap_or(line);
    crate::sandbox::card_tally::signature(body)
}

#[derive(Default)]
struct Grouped {
    cards: Vec<TranslatedErrorPayload>,
    times: Vec<usize>,
    slots: HashMap<String, (usize, usize)>,
}

impl Grouped {
    fn take(&mut self, card: TranslatedErrorPayload) {
        let counted: Option<usize> = card.params.get("times").and_then(|t| t.parse().ok());
        if let Some((at, so_far)) = self.slots.get(&card.id).copied() {
            let now = counted.unwrap_or(so_far + 1).max(so_far);
            self.times[at] += now - so_far;
            self.slots.insert(card.id.clone(), (at, now));
            if self.cards[at].id == card.id {
                self.cards[at] = card;
            }
            return;
        }
        let n = counted.unwrap_or(1);
        let shape = error_shape(&card.raw_error);
        let at = match self.cards.iter().position(|c| c.mod_name == card.mod_name && c.title == card.title && error_shape(&c.raw_error) == shape) {
            Some(at) => {
                self.times[at] += n;
                at
            }
            None => {
                self.cards.push(card.clone());
                self.times.push(n);
                self.cards.len() - 1
            }
        };
        self.slots.insert(card.id, (at, n));
    }
}

pub fn cards_of<R: BufRead>(mut reader: R) -> Value {
    let mut maker = CardMaker::new();
    maker.repeats = true;
    let mut grouped = Grouped::default();
    let mut samples: Vec<String> = Vec::new();
    let mut buf: Vec<u8> = Vec::new();
    while reader.read_until(b'\n', &mut buf).unwrap_or(0) > 0 {
        let line = String::from_utf8_lossy(&buf).trim_end().to_string();
        buf.clear();
        let made = maker.line(&line);
        if made.is_empty() && (line.contains("Exception") || line.contains("ERROR:")) && samples.len() < 30 {
            samples.push(line.clone());
        }
        for card in made {
            grouped.take(card);
        }
    }
    while let Some(card) = maker.flush() {
        grouped.take(card);
    }
    let cards: Vec<Value> = grouped
        .cards
        .iter()
        .zip(&grouped.times)
        .map(|(card, n)| {
            let mut value = serde_json::to_value(card).unwrap_or_else(|_| json!({}));
            if let Some(o) = value.as_object_mut() {
                o.insert("occurrences".to_string(), json!(n));
            }
            value
        })
        .collect();
    json!({
        "diagnosed_error_cards_count": cards.len(),
        "diagnosed_error_lines": grouped.times.iter().sum::<usize>(),
        "diagnosed_error_cards": cards,
        "raw_error_sample_lines": samples
    })
}

pub fn cards_from_log(path: &str) -> Result<Value, String> {
    let p = std::path::Path::new(path.trim());
    if path.trim().is_empty() {
        return Err("path is required: a saved DebugLog or console file".to_string());
    }
    if !p.is_file() {
        return Err(format!("No log file at {}", p.display()));
    }
    let file = std::fs::File::open(p).map_err(|e| format!("Could not read {}: {}", p.display(), e))?;
    let mut v = cards_of(std::io::BufReader::new(file));
    v["path"] = json!(p.to_string_lossy());
    Ok(v)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn a_saved_log_gives_the_monitors_cards() {
        let dir = std::env::temp_dir().join(format!("pzms-cards-from-log-{}", std::process::id()));
        std::fs::create_dir_all(&dir).unwrap();
        let log = dir.join("DebugLog.txt");
        let lines: Vec<String> = ["Shaders", "GlProgram", "IrisLibrary"]
            .iter()
            .map(|c| format!("[16-11-26 05:10:11.733] LOG  : General      f:0> [ImmersiveWeathers] snow shader interface viewpoint.platform.{c}: java.lang.ClassNotFoundException: viewpoint.platform.{c}."))
            .collect();
        std::fs::write(&log, lines.join("\n")).unwrap();
        let v = cards_from_log(&log.to_string_lossy()).unwrap();
        let _ = std::fs::remove_dir_all(&dir);
        let cards = v["diagnosed_error_cards"].as_array().unwrap();
        assert_eq!(cards.len(), 1, "{:#?}", cards);
        assert_eq!(cards[0]["params"]["variant"], "many");
        assert!(cards[0]["explanation"].as_str().unwrap().contains("IrisLibrary"));
        assert!(cards_from_log("").is_err());
        assert!(cards_from_log("Z:/no/such/DebugLog.txt").is_err());
    }
}
