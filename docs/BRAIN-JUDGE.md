# The brain judge

A fixed set of recorded cases with known answers, and a scorer that runs the app's real code on them. It
measures whether the brain, the Monitor cards and the mod checks tell the truth, so a change can be judged
before a release. Today's numbers are the baseline; the waves of the Doctor audit
(`work/ops/feedback/2026-12-14-doctor-audit.md`) should raise them.

## Run it

- `npm run brain:judge`: every case; prints the scorecard and writes `work/ops/brain-scorecard.md`.
- `npm run brain:judge -- --tune` runs the tuning half only and writes nothing. Use this while changing the brain.
- `npm run brain:judge -- --held`: the held-out half only. Look at it once per release, never while tuning.
- `--show`: also prints each case's Monitor cards, session facts and findings (to write expectations).
- The scorecard's `## Runs` section is kept when it is written again: add one row per change measured.

It is a cargo test (`cargo test --lib brain_judge -- --nocapture` in `app/code/src-tauri`), test build only:
nothing it runs can write to the PC's Zomboid folder, the Studio folder or app-data. Same input, same score:
the test runs every case twice and fails if the two results differ. A broken case file fails the test.
Wrong answers appear on the scorecard. Set `BRAIN_JUDGE_STRICT=1` to fail on baseline regressions
before writing the scorecard. For a local check in PowerShell from `app/code/src-tauri`, run

```powershell
$env:BRAIN_JUDGE_SET = 'tune'
$env:BRAIN_JUDGE_STRICT = '1'
cargo test --lib brain_judge -- --nocapture
Remove-Item Env:BRAIN_JUDGE_SET, Env:BRAIN_JUDGE_STRICT
```

## Comparing versions

`brain-judge/baseline.json` records the 40 cases that passed all 71 checks in the 2.0.0 scorecard
on 2026-12-14. The judge compares each selected split and case ID separately. A missing case,
fewer checks than recorded or any wrong answer in a previously perfect case counts as a regression.
New cases contribute to current scores and appear separately in the comparison. They cannot offset
a regression. Updating the baseline is a manual review after a release. Record only cases that
passed every check, with their check counts. Replacing a check with a different one while keeping
the same count still requires review.

Correct and incorrect answers count individual checks. False alarms can overlap other errors.
Unnecessary recommendations count extra actions against an explicit expected list, including
duplicates and substitutions. Changing only the order fails the order check without adding extras.
Abstention measures cases where the expected suspect was `none` and the Doctor named nobody.
Effective fixes recognised measures how many known successful replays earned a successful verdict.
It measures detection in recorded cases. It cannot establish real-world effectiveness for players.
A dash means no eligible examples.

## The cases

`app/code/src-tauri/brain-judge/tune/<id>/` and `.../held/<id>/`, each with a `case.json`. Keep the two halves
about the same size and mix of kinds. A new case goes to whichever half is smaller of its kind; never move a
case from held to tune after looking at its result.

Kinds:
- **brain** (default): `sessions` are real logs (`{"log": "log.txt"}`) or synthetic ones written in the game's
  own line format (`at`, `build`, `mods`, `reached` "game"/"menu"/"started"/"", `exit`, `minutes`, `errors`,
  `fatal`, `oom`, `server`; `repeat` + `every_hours`, or `pattern` like `"..X.XX"` where X sessions have the
  errors). They go through the real `session_facts` and `record`. `mods` gives a mod's `name`, `version`,
  `changed` (its files rewritten then) and `requires`; `lists` names mod lists (`"@base"`, `"!Mod"` removes).
- **mods**: a folder tree under `files/` (`workshop/`, `Zomboid/`, `game/`) checked by the real health check,
  plus the real API check with a game API made of `api` names (`g:`, `m:`, `e:` or plain).
- **perf**: `perf` sessions of the Mod Profiler (`at`, `build`, `versions` {mod: version}, `top` {mod: ms/s},
  `vanilla`, `repeat` + `every_hours`) through the real drift test (`brain_kit::perf_drift`). Expect `drifts`
  (`mod`, `direction` slower/faster, `cause`) and `no_drifts` (mods; a drift there is a false alarm).
- **graph**: `graph.sessions` (load orders), `repeat`, `requires` through the real mod graph
  (`brain_kit::mod_graph`). Expect `neighbours`: `from` (mods), `first`, `near`, `not_near` (a false alarm).

Expectations (`expect`, each optional):

| Field | Score | Right when |
|---|---|---|
| a session's `bad` | Bad sessions | the brain's "went wrong" (failed to start, out of memory, crash) matches |
| `suspect` | Suspects | the first suspect (or one tied with it) is this mod; `"none"`: no suspect at all |
| `onset` | Onset | the first change named is `first` (`build`, `added:X`, `updated:X`, `""` any) and at most `max_changes` |
| `issues` | Learned errors | the mod's learned error is found (`found`) and `closed` as given |
| `fixes[].worked` | Fix verdicts | the fix verdict is "worked" exactly when `worked` is true |
| `game_update` | Game update | the insight names exactly these mods (`[]`: must not fire) |
| `block_play` | Blocked Play | the pre-launch warning shows exactly when true |
| `cards`, `no_cards` | Monitor cards | a card with that `mod` (`null`: none) and `text` (`a&&b`: both) is there / is not |
| a card's `count` | Card counts | the card's count equals it |
| `findings`, `no_findings` | Mod check findings | a finding with that `code`, `mod`, `severity`, `state` is there / is not |
| a finding's `actions` | Buttons offered | the finding offers exactly these fix actions, in order (`[]`: no button); more than wanted is a false alarm |

**Calibration**: a seeded simulator (`brain_judge/calibrate.rs`, 300 made-up PCs, some with one culprit mod, some
with mods nearly always on together) runs the real `suspects` and counts how often each word was right: "sure"
should be right about 90% of the time, "likely" more often than not. It replays the same every run.

Extra lines on the card: **false alarms** (something said that is not so: a good session called bad, a suspect
where there is none, a Play warning not due, a forbidden card or finding), **closed too early** (an error called
gone that is not) and **fix called "worked" too early**.

## Add a real log

1. Copy nothing by hand. Trim and anonymise: `npm run brain:trim -- <DebugLog.txt> <case folder>/log.txt`
   (absolute paths; keeps the version, loaded mods, how far it got, error blocks up to 12 of each shape and the end;
   replaces user names, paths and Steam ids). `--per-shape N` keeps more of one repeated error.
2. Check with `--show` that the trimmed copy gives the same cards and session facts as the whole log would.
   Names of Java mods differ: the whole log on this PC finds them in the mod folders, the copy cannot.
3. Write `case.json`: `about` (what the audit or the player found), `source`, and what is true, never what the
   app says today.

Not covered yet: the Diagnostics Play gate in the app's screen (TypeScript), Java crash reports (hs_err files),
the Doctor chat's words.
