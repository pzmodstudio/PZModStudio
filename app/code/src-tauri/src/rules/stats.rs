use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, Copy, PartialEq, Eq, Serialize, Deserialize)]
pub struct Replay {
    pub now: u64,
    pub seed: u64,
}

impl Replay {
    pub fn new(now: u64, seed: u64) -> Replay {
        Replay { now, seed }
    }

    pub fn rng(&self, salt: u64) -> Rng {
        Rng(self.seed ^ salt.wrapping_mul(0x9E37_79B9_7F4A_7C15))
    }
}

pub struct Rng(u64);

impl Rng {
    pub fn next_u64(&mut self) -> u64 {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        z ^ (z >> 31)
    }

    pub fn unit(&mut self) -> f64 {
        (self.next_u64() >> 11) as f64 / (1u64 << 53) as f64
    }

    pub fn below(&mut self, n: usize) -> usize {
        if n == 0 {
            0
        } else {
            (self.next_u64() % n as u64) as usize
        }
    }
}

pub fn ln_gamma(x: f64) -> f64 {
    const G: [f64; 9] = [
        0.999_999_999_999_809_9,
        676.520_368_121_885_1,
        -1_259.139_216_722_402_8,
        771.323_428_777_653_1,
        -176.615_029_162_140_6,
        12.507_343_278_686_905,
        -0.138_571_095_265_720_12,
        9.984_369_578_019_572e-6,
        1.505_632_735_149_311_6e-7,
    ];
    if x < 0.5 {
        return (std::f64::consts::PI / (std::f64::consts::PI * x).sin()).ln() - ln_gamma(1.0 - x);
    }
    let x = x - 1.0;
    let t = x + 7.5;
    let s = G.iter().enumerate().skip(1).fold(G[0], |acc, (i, g)| acc + g / (x + i as f64));
    0.5 * (2.0 * std::f64::consts::PI).ln() + (x + 0.5) * t.ln() - t + s.ln()
}

pub fn ln_beta(a: f64, b: f64) -> f64 {
    ln_gamma(a) + ln_gamma(b) - ln_gamma(a + b)
}

pub fn still_there_after(seen: usize, of: usize, clean: usize) -> f64 {
    let (a, b) = (1.0 + seen as f64, 1.0 + of.saturating_sub(seen) as f64);
    (ln_beta(a, b + clean as f64) - ln_beta(a, b)).exp()
}

pub fn clean_needed(seen: usize, of: usize, least: usize, still: f64) -> usize {
    if seen == 0 {
        return least;
    }
    (1..=500).find(|n| still_there_after(seen, of, *n) <= still).unwrap_or(500).max(least)
}

fn beta_pdf_ln(x: f64, a: f64, b: f64, lb: f64) -> f64 {
    (a - 1.0) * x.ln() + (b - 1.0) * (1.0 - x).ln() - lb
}

pub fn prob_greater(a1: f64, b1: f64, a2: f64, b2: f64) -> f64 {
    const N: usize = 800;
    let (l1, l2) = (ln_beta(a1, b1), ln_beta(a2, b2));
    let h = 1.0 / N as f64;
    let (mut cdf2, mut out) = (0.0, 0.0);
    for i in 0..N {
        let x = (i as f64 + 0.5) * h;
        let p2 = beta_pdf_ln(x, a2, b2, l2).exp() * h;
        out += beta_pdf_ln(x, a1, b1, l1).exp() * h * (cdf2 + p2 / 2.0);
        cdf2 += p2;
    }
    out.clamp(0.0, 1.0)
}

pub fn culprit_chance(with_bad: u32, with: u32, without_bad: u32, without: u32, prior: f64) -> f64 {
    let f = |x: u32| x as f64;
    let (wg, og) = (f(with - with_bad), f(without - without_bad));
    let h0 = ln_beta(1.0 + f(with_bad + without_bad), 1.0 + wg + og);
    let h1 = ln_beta(1.0 + f(with_bad), 1.0 + wg) + ln_beta(1.0 + f(without_bad), 1.0 + og);
    let up = 2.0 * prob_greater(1.0 + f(with_bad), 1.0 + wg, 1.0 + f(without_bad), 1.0 + og);
    if up <= 0.0 {
        return 0.0;
    }
    let ln_odds = h1 + up.ln() - h0 + (prior / (1.0 - prior)).ln();
    1.0 / (1.0 + (-ln_odds).exp())
}

pub fn entropy(p: f64) -> f64 {
    let h = |x: f64| if x <= 0.0 || x >= 1.0 { 0.0 } else { -x * x.log2() };
    h(p) + h(1.0 - p)
}

pub struct Fit {
    pub mean: Vec<f64>,
    pub cov: Vec<Vec<f64>>,
}

impl Fit {
    pub fn sd(&self, i: usize) -> f64 {
        self.cov[i][i].max(0.0).sqrt()
    }

    pub fn corr(&self, i: usize, j: usize) -> f64 {
        let d = self.sd(i) * self.sd(j);
        if d <= 0.0 {
            0.0
        } else {
            self.cov[i][j] / d
        }
    }

    pub fn above_zero(&self, i: usize) -> f64 {
        let sd = self.sd(i);
        if sd <= 0.0 {
            return 0.5;
        }
        normal_cdf(self.mean[i] / sd)
    }
}

pub fn normal_cdf(z: f64) -> f64 {
    let t = 1.0 / (1.0 + 0.231_641_9 * z.abs());
    let poly = t * (0.319_381_530 + t * (-0.356_563_782 + t * (1.781_477_937 + t * (-1.821_255_978 + t * 1.330_274_429))));
    let tail = (-z * z / 2.0).exp() / (2.0 * std::f64::consts::PI).sqrt() * poly;
    if z >= 0.0 {
        1.0 - tail
    } else {
        tail
    }
}

fn cholesky(m: &[Vec<f64>]) -> Option<Vec<Vec<f64>>> {
    let n = m.len();
    let mut l = vec![vec![0.0; n]; n];
    for i in 0..n {
        for j in 0..=i {
            let s: f64 = (0..j).map(|k| l[i][k] * l[j][k]).sum();
            if i == j {
                let d = m[i][i] - s;
                if d <= 0.0 {
                    return None;
                }
                l[i][i] = d.sqrt();
            } else {
                l[i][j] = (m[i][j] - s) / l[j][j];
            }
        }
    }
    Some(l)
}

fn solve(l: &[Vec<f64>], b: &[f64]) -> Vec<f64> {
    let n = l.len();
    let mut y = vec![0.0; n];
    for i in 0..n {
        y[i] = (b[i] - (0..i).map(|k| l[i][k] * y[k]).sum::<f64>()) / l[i][i];
    }
    let mut x = vec![0.0; n];
    for i in (0..n).rev() {
        x[i] = (y[i] - (i + 1..n).map(|k| l[k][i] * x[k]).sum::<f64>()) / l[i][i];
    }
    x
}

pub fn logistic_fit(rows: &[Vec<usize>], y: &[bool], d: usize, precision: f64) -> Option<Fit> {
    let n = d + 1;
    let prec = |i: usize| if i == d { 0.01 } else { precision };
    let mut w = vec![0.0; n];
    let mut chol = None;
    for _ in 0..40 {
        let mut grad: Vec<f64> = (0..n).map(|i| -prec(i) * w[i]).collect();
        let mut hess = vec![vec![0.0; n]; n];
        for (i, h) in hess.iter_mut().enumerate() {
            h[i] = prec(i);
        }
        for (row, yi) in rows.iter().zip(y) {
            let z = w[d] + row.iter().map(|j| w[*j]).sum::<f64>();
            let p = 1.0 / (1.0 + (-z).exp());
            let r = if *yi { 1.0 } else { 0.0 } - p;
            let s = p * (1.0 - p);
            let feats: Vec<usize> = row.iter().copied().chain(std::iter::once(d)).collect();
            for a in &feats {
                grad[*a] += r;
                for b in &feats {
                    hess[*a][*b] += s;
                }
            }
        }
        let l = cholesky(&hess)?;
        let mut step = solve(&l, &grad);
        let norm = step.iter().map(|x| x * x).sum::<f64>().sqrt();
        if norm > 4.0 {
            step.iter_mut().for_each(|x| *x *= 4.0 / norm);
        }
        w.iter_mut().zip(&step).for_each(|(a, b)| *a += b);
        chol = Some(l);
        if norm < 1e-8 {
            break;
        }
    }
    let l = chol?;
    let cov = (0..n)
        .map(|i| {
            let e: Vec<f64> = (0..n).map(|k| if k == i { 1.0 } else { 0.0 }).collect();
            solve(&l, &e)
        })
        .collect();
    Some(Fit { mean: w, cov })
}

#[cfg(test)]
mod tests {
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
}
