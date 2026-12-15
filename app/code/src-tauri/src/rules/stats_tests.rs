use super::*;

#[test]
fn gamma_and_beta_match_known_values() {
    assert!((ln_gamma(5.0) - 24f64.ln()).abs() < 1e-9);
    assert!((ln_gamma(0.5) - std::f64::consts::PI.sqrt().ln()).abs() < 1e-9);
    assert!((ln_beta(2.0, 3.0) - (1.0f64 / 12.0).ln()).abs() < 1e-9);
}

#[test]
fn clean_sessions_needed_grow_as_the_error_gets_rarer() {
    assert!((still_there_after(2, 2, 3) - 0.05).abs() < 1e-9);
    assert_eq!(clean_needed(2, 2, 3, 0.05), 3);
    assert_eq!(clean_needed(5, 5, 5, 0.05), 5);
    assert_eq!(clean_needed(6, 16, 5, 0.05), 8);
    assert_eq!(clean_needed(0, 10, 5, 0.05), 5);
}

#[test]
fn prob_greater_is_symmetric_and_sharp() {
    assert!((prob_greater(3.0, 3.0, 3.0, 3.0) - 0.5).abs() < 1e-3);
    assert!(prob_greater(20.0, 2.0, 2.0, 20.0) > 0.999);
    let p = prob_greater(2.0, 1.0, 1.0, 1.0);
    assert!((p - 2.0 / 3.0).abs() < 1e-3, "{}", p);
}

#[test]
fn culprit_chance_needs_evidence_and_respects_many_mods() {
    let strong = culprit_chance(5, 6, 0, 30, 0.05);
    let thin = culprit_chance(1, 1, 2, 30, 0.05);
    let flat = culprit_chance(2, 20, 2, 20, 0.05);
    assert!(strong > 0.95, "{}", strong);
    assert!(thin < 0.5, "{}", thin);
    assert!(flat < 0.05, "{}", flat);
    assert!(culprit_chance(5, 6, 0, 30, 0.005) < strong);
}

#[test]
fn logistic_fit_separates_a_culprit_from_a_bystander_and_flags_twins() {
    let mut rows = Vec::new();
    let mut y = Vec::new();
    let mut rng = Replay::new(0, 7).rng(1);
    for i in 0..120 {
        let a = i % 2 == 0;
        let b = i % 3 == 0;
        let c = a;
        let mut row = Vec::new();
        if a {
            row.push(0);
        }
        if b {
            row.push(1);
        }
        if c && i % 12 != 0 {
            row.push(2);
        }
        let bad = rng.unit() < if a { 0.6 } else { 0.05 };
        rows.push(row);
        y.push(bad);
    }
    let fit = logistic_fit(&rows, &y, 3, 0.25).unwrap();
    assert!(fit.above_zero(0) + fit.above_zero(2) > 1.4);
    assert!(fit.above_zero(1) < 0.9);
    assert!(fit.corr(0, 2) < -0.4, "{}", fit.corr(0, 2));
}

#[test]
fn the_same_seed_gives_the_same_draws() {
    let r = Replay::new(5, 42);
    let (mut a, mut b) = (r.rng(3), r.rng(3));
    for _ in 0..10 {
        assert_eq!(a.next_u64(), b.next_u64());
    }
    assert!(entropy(0.5) > 0.999 && entropy(1.0) == 0.0);
    assert!((normal_cdf(1.96) - 0.975).abs() < 1e-3);
}
