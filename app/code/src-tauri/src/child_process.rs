use std::io::Read;
use std::process::{Child, Command, ExitStatus, Output, Stdio};
use std::sync::mpsc;
use std::time::{Duration, Instant};

pub const QUICK_TOOL: Duration = Duration::from_secs(15);
pub const SLOW_TOOL: Duration = Duration::from_secs(30);

const POLL: Duration = Duration::from_millis(10);
const PIPES_AFTER_EXIT: Duration = Duration::from_secs(2);

pub fn run_with_deadline(command: &mut Command, limit: Duration) -> Result<Output, String> {
    let name = command.get_program().to_string_lossy().to_string();
    command.stdin(Stdio::null()).stdout(Stdio::piped()).stderr(Stdio::piped());
    let mut child = command.spawn().map_err(|e| format!("{name} could not start: {e}"))?;
    let stdout = drain(child.stdout.take());
    let stderr = drain(child.stderr.take());
    let status = wait_with_deadline(&mut child, &name, limit)?;
    Ok(Output { status, stdout: stdout.recv_timeout(PIPES_AFTER_EXIT).unwrap_or_default(), stderr: stderr.recv_timeout(PIPES_AFTER_EXIT).unwrap_or_default() })
}

pub fn wait_with_deadline(child: &mut Child, name: &str, limit: Duration) -> Result<ExitStatus, String> {
    let started = Instant::now();
    loop {
        match child.try_wait() {
            Ok(Some(status)) => return Ok(status),
            Ok(None) if started.elapsed() < limit => std::thread::sleep(POLL),
            outcome => {
                let _ = child.kill();
                let _ = child.wait();
                let why = match outcome {
                    Err(e) => format!("{name} could not be watched: {e}"),
                    _ => format!("{name} did not finish in {} seconds and was stopped", limit.as_secs()),
                };
                crate::diagnostics::log("WARN", &why);
                return Err(why);
            }
        }
    }
}

fn drain(pipe: Option<impl Read + Send + 'static>) -> mpsc::Receiver<Vec<u8>> {
    let (tx, rx) = mpsc::channel();
    std::thread::spawn(move || {
        let mut bytes = Vec::new();
        if let Some(mut pipe) = pipe {
            let _ = pipe.read_to_end(&mut bytes);
        }
        let _ = tx.send(bytes);
    });
    rx
}

#[cfg(all(test, windows))]
mod tests {
    use super::*;

    fn timed(command: &mut Command, limit: Duration) -> (Result<Output, String>, Duration) {
        let started = Instant::now();
        let outcome = run_with_deadline(command, limit);
        (outcome, started.elapsed())
    }

    #[test]
    fn a_child_past_its_deadline_is_stopped_at_the_deadline() {
        let (outcome, took) = timed(Command::new("ping").args(["-n", "8", "127.0.0.1"]), Duration::from_millis(500));
        assert!(outcome.unwrap_err().contains("did not finish in 0 seconds"));
        assert!(took < Duration::from_secs(3), "waited {took:?}");
    }

    #[test]
    fn a_grandchild_holding_the_pipes_does_not_hold_the_caller() {
        let (outcome, took) = timed(Command::new("cmd").args(["/c", "ping -n 8 127.0.0.1"]), Duration::from_millis(500));
        assert!(outcome.is_err());
        assert!(took < Duration::from_secs(3), "waited {took:?}");
    }

    #[test]
    fn a_quick_child_gives_its_output_and_status() {
        let (outcome, took) = timed(Command::new("cmd").args(["/c", "echo hello & echo oops 1>&2 & exit 3"]), QUICK_TOOL);
        let out = outcome.unwrap();
        assert_eq!(String::from_utf8_lossy(&out.stdout).trim(), "hello");
        assert_eq!(String::from_utf8_lossy(&out.stderr).trim(), "oops");
        assert_eq!(out.status.code(), Some(3));
        assert!(took < Duration::from_secs(5));
    }

    #[test]
    fn more_output_than_a_pipe_holds_is_read_while_waiting() {
        let (outcome, _) = timed(Command::new("cmd").args(["/c", "for /L %i in (1,1,8000) do @echo line number %i of the long output"]), Duration::from_secs(60));
        let out = outcome.unwrap();
        assert_eq!(String::from_utf8_lossy(&out.stdout).lines().count(), 8000);
    }

    #[test]
    fn a_program_that_is_not_there_says_so() {
        let outcome = run_with_deadline(&mut Command::new("no-such-program-pzms"), QUICK_TOOL);
        assert!(outcome.unwrap_err().contains("could not start"));
    }
}
