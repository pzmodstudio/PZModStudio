use super::polite::Refusal;
use std::time::Duration;

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Lane {
    Api,
    Community,
}

impl Lane {
    pub fn of(url: &str) -> Lane {
        if url.contains("steamcommunity.com") { Lane::Community } else { Lane::Api }
    }
    pub(super) fn spacing_ms(self) -> u64 {
        match self {
            Lane::Api => 250,
            Lane::Community => 700,
        }
    }
    fn cap(self) -> Option<usize> {
        match self {
            Lane::Api => None,
            Lane::Community => Some(CAP_PER_MINUTE),
        }
    }
}

pub const BACKOFF_FIRST: u64 = 10;
pub const BACKOFF_MAX: u64 = 300;
pub const BLOCK_FIRST: u64 = 60;
pub const BLOCK_MAX: u64 = 1800;
pub const WAIT_AT_MOST: u64 = 10;
pub const CAP_PER_MINUTE: usize = 20;
const WINDOW_MS: u64 = 60_000;

#[derive(Debug, Default, Clone, serde::Serialize, serde::Deserialize)]
pub struct LaneState {
    last_sent: u64,
    cool_until: u64,
    #[serde(default)]
    status: u16,
    next_backoff: u64,
    next_block: u64,
    sent: Vec<u64>,
}

#[derive(Debug, Default, Clone, serde::Serialize, serde::Deserialize)]
pub struct Pace {
    api: LaneState,
    community: LaneState,
}

impl LaneState {
    fn pause(&self, secs: u64) -> Refusal {
        match self.status {
            503 => Refusal::Unavailable(secs),
            403 => Refusal::Blocked(secs),
            _ => Refusal::Busy(secs),
        }
    }
}

impl Pace {
    fn lane(&mut self, lane: Lane) -> &mut LaneState {
        match lane {
            Lane::Api => &mut self.api,
            Lane::Community => &mut self.community,
        }
    }

    pub fn check_pause(&mut self, lane: Lane, now: u64) -> Result<(), Refusal> {
        let left = self.lane(lane).cool_until.saturating_sub(now);
        if left > 0 { Err(self.lane(lane).pause(left.div_ceil(1000))) } else { Ok(()) }
    }

    pub fn before_send(&mut self, lane: Lane, now: u64) -> Result<Duration, Refusal> {
        let state = self.lane(lane);
        let mut at = now;
        if state.cool_until > now {
            let left = state.cool_until - now;
            if left.div_ceil(1000) > WAIT_AT_MOST {
                return Err(state.pause(left.div_ceil(1000)));
            }
            at = state.cool_until;
        }
        at = at.max(state.last_sent + lane.spacing_ms());
        state.sent.retain(|s| *s + WINDOW_MS > now);
        if let Some(cap) = lane.cap() {
            let mut inside: Vec<u64> = state.sent.iter().copied().filter(|s| *s + WINDOW_MS > at).collect();
            inside.sort_unstable();
            if inside.len() >= cap {
                at = at.max(inside[inside.len() - cap] + WINDOW_MS);
            }
            if at - now > WAIT_AT_MOST * 1000 {
                return Err(Refusal::Pacing((at - now).div_ceil(1000)));
            }
        }
        state.last_sent = at;
        state.sent.push(at);
        Ok(Duration::from_millis(at - now))
    }

    pub fn refused_status(&mut self, lane: Lane, now: u64, retry_after: Option<u64>, status: u16) -> Refusal {
        let secs = self.refused(lane, now, retry_after);
        let state = self.lane(lane);
        state.status = status;
        state.pause(secs)
    }

    pub fn refused(&mut self, lane: Lane, now: u64, retry_after: Option<u64>) -> u64 {
        let state = self.lane(lane);
        let backoff = if state.next_backoff == 0 { BACKOFF_FIRST } else { state.next_backoff };
        let secs = retry_after.unwrap_or(backoff).max(1);
        state.next_backoff = (backoff * 2).min(BACKOFF_MAX);
        state.cool_until = state.cool_until.max(now.saturating_add(secs.saturating_mul(1000)));
        secs
    }

    pub fn blocked(&mut self, lane: Lane, now: u64) -> u64 {
        let state = self.lane(lane);
        let secs = if state.next_block == 0 { BLOCK_FIRST } else { state.next_block };
        state.status = 403;
        state.next_block = (secs * 2).min(BLOCK_MAX);
        state.cool_until = state.cool_until.max(now + secs * 1000);
        secs
    }


    pub fn answered(&mut self, lane: Lane) {
        let state = self.lane(lane);
        state.next_backoff = 0;
        state.next_block = 0;
        state.cool_until = 0;
    }

    pub fn describe(&self, now: u64) -> String {
        let mut parts = Vec::new();
        for (name, s) in [("Api", &self.api), ("Community", &self.community)] {
            if s.cool_until > now {
                parts.push(format!("{} limiting us for {} s more", name, (s.cool_until - now) / 1000));
            }
        }
        if parts.is_empty() { "answering normally".to_string() } else { parts.join("; ") }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    const T0: u64 = 1_000_000;

    #[test]
    fn pauses_keep_their_original_reason() {
        let mut p = Pace::default();
        assert_eq!(p.refused_status(Lane::Community,T0,Some(30),503), Refusal::Unavailable(30));
        assert_eq!(p.check_pause(Lane::Community,T0+2000), Err(Refusal::Unavailable(28)));
        assert!(p.check_pause(Lane::Api,T0+2000).is_ok());
        p.blocked(Lane::Community,T0+30000);
        assert!(matches!(p.check_pause(Lane::Community,T0+30001),Err(Refusal::Blocked(_))));
    }

    #[test]
    fn a_refused_host_waits_the_time_it_asked_or_doubles_and_comes_back_on_an_answer() {
        let mut p = Pace::default();
        assert_eq!(p.before_send(Lane::Api, T0).unwrap(), Duration::ZERO);
        assert_eq!(p.before_send(Lane::Api, T0).unwrap(), Duration::from_millis(250));
        assert_eq!(p.before_send(Lane::Community, T0).unwrap(), Duration::ZERO);

        assert_eq!(p.refused(Lane::Community, T0, Some(4)), 4);
        let w = p.before_send(Lane::Community, T0).unwrap();
        assert!(w >= Duration::from_secs(3) && w <= Duration::from_secs(4));
        assert_eq!(p.refused(Lane::Community, T0, Some(60)), 60);
        assert!(matches!(p.before_send(Lane::Community, T0), Err(Refusal::Busy(s)) if s >= 59));
        assert!(p.before_send(Lane::Api, T0 + 1000).is_ok());

        let mut q = Pace::default();
        assert_eq!(q.refused(Lane::Api, T0, None), 10);
        assert_eq!(q.refused(Lane::Api, T0, None), 20);
        assert_eq!(q.refused(Lane::Api, T0, None), 40);
        for _ in 0..10 {
            q.refused(Lane::Api, T0, None);
        }
        assert_eq!(q.refused(Lane::Api, T0, None), BACKOFF_MAX);
        q.answered(Lane::Api);
        assert_eq!(q.before_send(Lane::Api, T0 + 400_000).unwrap(), Duration::ZERO);
        assert_eq!(q.refused(Lane::Api, T0, None), 10);
    }

    #[test]
    fn a_403_cools_the_community_lane_for_a_minute_then_doubles_to_half_an_hour() {
        let mut p = Pace::default();
        assert_eq!(p.blocked(Lane::Community, T0), 60);
        assert!(matches!(p.before_send(Lane::Community, T0 + 1000), Err(Refusal::Blocked(s)) if s >= 58));
        assert_eq!(p.blocked(Lane::Community, T0 + 61_000), 120);
        assert_eq!(p.blocked(Lane::Community, T0), 240);
        for _ in 0..10 {
            p.blocked(Lane::Community, T0);
        }
        assert_eq!(p.blocked(Lane::Community, T0), BLOCK_MAX);
        p.answered(Lane::Community);
        assert_eq!(p.blocked(Lane::Community, T0), 60);
        assert!(p.before_send(Lane::Api, T0).is_ok());
    }

    #[test]
    fn a_blocked_refusal_says_the_wait_in_plain_words() {
        assert_eq!(Refusal::Blocked(60).say(), "Steam is not answering this PC for now (403); the Studio will not ask again for 60 seconds.");
        assert!(Refusal::Blocked(1800).say().contains("30 minutes"));
    }

    #[test]
    fn requested_wait_outlives_local_backoff_and_restart() {
        let mut p = Pace::default();
        assert_eq!(p.refused(Lane::Community, T0, Some(3600)), 3600);
        let mut restored: Pace = serde_json::from_str(&serde_json::to_string(&p).unwrap()).unwrap();
        assert!(matches!(restored.before_send(Lane::Community, T0 + 600000), Err(Refusal::Busy(3000))));
    }

    #[test]
    fn the_community_lane_sends_at_most_twenty_a_minute() {
        let mut p = Pace::default();
        let mut now = T0;
        let mut sent = Vec::new();
        for _ in 0..60 {
            match p.before_send(Lane::Community, now) {
                Ok(w) => {
                    now += w.as_millis() as u64;
                    sent.push(now);
                }
                Err(_) => now += 5_000,
            }
        }
        for (i, t) in sent.iter().enumerate() {
            let inside = sent.iter().filter(|s| **s <= *t && **s + 60_000 > *t).count();
            assert!(inside <= CAP_PER_MINUTE, "{} sends in a minute at {}", inside, i);
        }
        assert!(sent.len() > 40);
        let mut api = Pace::default();
        let mut n = T0;
        for _ in 0..30 {
            n += api.before_send(Lane::Api, n).unwrap().as_millis() as u64;
        }
        assert_eq!(n - T0, 29 * 250);
    }
}
