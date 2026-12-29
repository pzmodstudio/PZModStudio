use super::*;
use crate::security::tests::{class_with, jar_with};

#[test]
fn hosts_are_data_not_connections_and_never_include_credentials() {
    let mut s = Scan {
        complete: true,
        ..Scan::default()
    };
    s.examine(
        "Example",
        "demo.lua",
        "lua",
        b"-- http.get(\"https://ignore.example\")\n--[==[ local x='https://hidden.example' ]==]\nlocal url = [=[https://Test.Example:8090/path?k=x#tail]=]\nhttp.get(\"https://person:userpwd@test.example/secret\")\nhttp.get(\"http://127.0.0.1/secret\")\nhttp.get(\"https://second.example/\")\n",
    );
    assert!(s.complete);
    assert_eq!(
        s.hosts,
        BTreeSet::from(["test.example".to_owned(), "second.example".to_owned()])
    );
    assert_eq!(s.evidence.len(), 3);
    assert_eq!(s.evidence[0].line, Some(4));
    assert!(!serde_json::to_string(&s.evidence)
        .unwrap()
        .contains("secret"));
}

#[test]
fn bounded_java_scan_collects_indicators_and_calls_out_unreadable_parts() {
    let mut s = Scan {
        complete: true,
        ..Scan::default()
    };
    let jar = jar_with(&[
        (
            "pkg/Read.class",
            class_with(&["java/net/Socket", "https://api.example.org/public?omit"]),
        ),
        ("bad.class", vec![0, 1, 2]),
    ]);
    s.examine("Example", "Demo.jar", "jar", &jar);
    assert!(!s.complete);
    assert!(s.capabilities.contains("java_network"));
    assert!(s.evidence.iter().any(|e| e.rule == "java_unreadable"));
    assert_eq!(s.hosts, BTreeSet::from(["api.example.org".to_owned()]));
}
