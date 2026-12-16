use std::path::PathBuf;
use std::sync::{Mutex, MutexGuard, OnceLock};

use chrono::{Datelike, Local, Timelike};
use log::{Level, LevelFilter, Log, Metadata, Record};

use super::*;

struct CaptureLogger {
    records: Mutex<Vec<(Level, String, String)>>,
}

impl Log for CaptureLogger {
    fn enabled(&self, _: &Metadata) -> bool {
        true
    }

    fn log(&self, record: &Record) {
        self.records.lock().unwrap().push((
            record.level(),
            record.target().to_string(),
            record.args().to_string(),
        ));
    }

    fn flush(&self) {}
}

fn logger() -> &'static CaptureLogger {
    static LOGGER: OnceLock<&'static CaptureLogger> = OnceLock::new();
    LOGGER.get_or_init(|| {
        let logger: &'static CaptureLogger = Box::leak(Box::new(CaptureLogger {
            records: Mutex::new(Vec::new()),
        }));
        let _ = log::set_logger(logger);
        log::set_max_level(LevelFilter::Trace);
        logger
    })
}

fn capture_lock() -> MutexGuard<'static, ()> {
    static LOCK: Mutex<()> = Mutex::new(());
    LOCK.lock().unwrap_or_else(|poisoned| poisoned.into_inner())
}

fn temp_log(case: &str, text: &str) -> PathBuf {
    let path =
        std::env::temp_dir().join(format!("pure-logging-f9-{}-{case}.log", std::process::id()));
    std::fs::write(&path, text).unwrap();
    path
}

fn desktop_line(level: &str, msg: &str) -> String {
    format!("[2026-12-15][13:02:01][purequery_lib::logging][{level}] {msg}")
}

fn record(message: &str, level: u8) -> LogRecord {
    LogRecord {
        message: message.to_string(),
        level,
    }
}

fn numbered_lines(count: usize) -> String {
    (1..=count)
        .map(|n| desktop_line("INFO", &format!("record {n}")) + "\n")
        .collect()
}

fn stamp_of(name: &str, app: &str) -> String {
    name.strip_prefix(&format!("{app}-"))
        .unwrap_or_else(|| panic!("{name} must start with {app}-"))
        .to_string()
}

#[test]
fn should_name_the_launch_log_as_app_plus_14_digit_timestamp_if_given_clock_fields() {
    assert_eq!(
        launch_log_name("puredeck", 2026, 6, 25, 22, 38, 47),
        "puredeck-20260625223847"
    );
}

#[test]
fn should_zero_pad_every_field_to_2_digits_if_it_has_a_single_digit() {
    assert_eq!(
        launch_log_name("x", 2026, 1, 2, 3, 4, 5),
        "x-20260102030405"
    );
}

#[test]
fn should_name_the_current_launch_log_from_the_local_clock_as_app_plus_14_digits() {
    let before = Local::now();
    let name = current_launch_log_name("purequery");
    let after = Local::now();

    let stamp = stamp_of(&name, "purequery");
    assert_eq!(stamp.len(), 14);
    assert!(stamp.chars().all(|c| c.is_ascii_digit()));

    let at = |t: chrono::DateTime<Local>| {
        launch_log_name(
            "purequery",
            t.year(),
            t.month(),
            t.day(),
            t.hour(),
            t.minute(),
            t.second(),
        )
    };
    assert!(
        name == at(before) || name == at(after),
        "{name} must be the local time of the call"
    );
}

#[test]
fn should_map_each_known_level_to_the_same_log_level_and_anything_else_to_info() {
    assert_eq!(log_level("trace"), Level::Trace);
    assert_eq!(log_level("debug"), Level::Debug);
    assert_eq!(log_level("info"), Level::Info);
    assert_eq!(log_level("warn"), Level::Warn);
    assert_eq!(log_level("error"), Level::Error);
    assert_eq!(log_level("verbose"), Level::Info);
    assert_eq!(log_level(""), Level::Info);
}

#[test]
fn should_emit_one_record_with_the_config_target_and_unchanged_message_if_a_frontend_line_is_logged(
) {
    const CONFIG: LogConfig = LogConfig::new("puredeck", "puredeck_lib::logging");
    let _guard = capture_lock();
    let logger = logger();
    logger.records.lock().unwrap().clear();

    log_message(&CONFIG, "debug", "spam");

    assert_eq!(
        logger.records.lock().unwrap().clone(),
        vec![(
            Level::Debug,
            "puredeck_lib::logging".to_string(),
            "spam".to_string()
        )]
    );
}

#[test]
fn should_raise_the_target_crate_root_and_each_debug_target_to_debug_if_debug_targets_are_set() {
    const CONFIG: LogConfig =
        LogConfig::new("pureplayer", "pureplayer_lib::logging").with_debug_targets(&["webview"]);

    assert_eq!(debug_filters(&CONFIG), vec!["pureplayer_lib", "webview"]);
}

#[test]
fn should_raise_the_whole_target_to_debug_if_it_has_no_path_separator() {
    const CONFIG: LogConfig = LogConfig::new("app", "app_lib");

    assert_eq!(debug_filters(&CONFIG), vec!["app_lib"]);
}

// behavior: TC-001
#[test]
fn should_return_one_record_per_desktop_line_with_the_whole_line_and_its_numeric_level_if_the_launch_log_has_desktop_lines(
) {
    let starting = desktop_line("INFO", "purequery starting (log file x.log)");
    let failed = "[2026-12-15][13:02:02][purequery_lib][ERROR] connect db failed".to_string();
    let warned = desktop_line("WARN", "a");
    let text = format!("{starting}\n{failed}\n{warned}\n");

    assert_eq!(
        parse_launch_log(&text, 1000),
        vec![record(&starting, 3), record(&failed, 5), record(&warned, 4)]
    );
}

// behavior: TC-001
#[test]
fn should_map_trace_to_1_and_debug_to_2_if_the_level_token_is_trace_or_debug() {
    let traced = desktop_line("TRACE", "t");
    let debugged = desktop_line("DEBUG", "d");
    let text = format!("{traced}\n{debugged}\n");

    assert_eq!(
        parse_launch_log(&text, 1000),
        vec![record(&traced, 1), record(&debugged, 2)]
    );
}

// behavior: TC-002
#[test]
fn should_append_a_line_without_a_leading_bracket_to_the_previous_record_if_one_exists() {
    let line = desktop_line("ERROR", "boom");
    let text = format!("{line}\n  at frame 1\n");

    assert_eq!(
        parse_launch_log(&text, 1000),
        vec![record(&format!("{line}\n  at frame 1"), 5)]
    );
}

// behavior: TC-002
#[test]
fn should_start_a_level_3_record_if_the_text_starts_with_a_line_without_a_bracket() {
    assert_eq!(
        parse_launch_log("no bracket\n", 1000),
        vec![record("no bracket", 3)]
    );
}

// behavior: TC-002
#[test]
fn should_give_level_3_to_an_android_line_if_it_has_no_level_token() {
    let line = "[puredeck_lib::logging] puredeck starting";
    let next = "[puredeck_lib] second";

    assert_eq!(
        parse_launch_log(&format!("{line}\n{next}"), 1000),
        vec![record(line, 3), record(next, 3)]
    );
}

// behavior: TC-002
#[test]
fn should_return_no_records_if_the_text_is_empty_or_only_a_line_break() {
    assert_eq!(parse_launch_log("", 1000), Vec::<LogRecord>::new());
    assert_eq!(parse_launch_log("\n", 1000), Vec::<LogRecord>::new());
}

// behavior: TC-002
#[test]
fn should_keep_no_carriage_return_and_no_empty_record_if_the_file_has_crlf_line_breaks() {
    let first = desktop_line("INFO", "one");
    let second = desktop_line("WARN", "two");
    let text = format!("{first}\r\n\r\n{second}\r\n  at frame 1\r\n");

    assert_eq!(
        parse_launch_log(&text, 1000),
        vec![
            record(&first, 3),
            record(&format!("{second}\n  at frame 1"), 4)
        ]
    );
}

// behavior: TC-003
#[test]
fn should_keep_only_the_last_max_records_in_file_order_if_the_file_has_more() {
    let records = parse_launch_log(&numbered_lines(1500), 1000);

    assert_eq!(records.len(), 1000);
    assert_eq!(records[0], record(&desktop_line("INFO", "record 501"), 3));
    assert_eq!(
        records[999],
        record(&desktop_line("INFO", "record 1500"), 3)
    );
}

// behavior: TC-003
#[test]
fn should_keep_every_record_if_the_file_has_exactly_max_records() {
    let records = parse_launch_log(&numbered_lines(1000), 1000);

    assert_eq!(records.len(), 1000);
    assert_eq!(records[0], record(&desktop_line("INFO", "record 1"), 3));
}

// behavior: TC-003
#[test]
fn should_return_no_records_if_max_is_0() {
    assert_eq!(
        parse_launch_log(&numbered_lines(3), 0),
        Vec::<LogRecord>::new()
    );
}

// behavior: TC-004
#[test]
fn should_serialize_a_log_record_as_message_and_level_if_returned_over_ipc() {
    let body = tauri::ipc::IpcResponse::body(record("m", 5)).unwrap();

    match body {
        tauri::ipc::InvokeResponseBody::Json(json) => {
            assert_eq!(json, r#"{"message":"m","level":5}"#)
        }
        other => panic!("expected a JSON body, got {other:?}"),
    }
}

// behavior: TC-004 (AC-001, AC-003)
#[test]
fn should_return_the_last_1000_records_of_the_launch_log_file_if_it_holds_1500() {
    const CONFIG: LogConfig = LogConfig::new("purequery", "purequery_lib::logging");
    let _guard = capture_lock();
    let path = temp_log("cap", &numbered_lines(1500));

    let records = read_log_at(&CONFIG, Some(path.as_path()));
    std::fs::remove_file(&path).unwrap();

    let records = records.unwrap();
    assert_eq!(records.len(), 1000);
    assert_eq!(records[0], record(&desktop_line("INFO", "record 501"), 3));
    assert_eq!(
        records[999],
        record(&desktop_line("INFO", "record 1500"), 3)
    );
}

// behavior + side-effect-contract: TC-004 (AC-004 success line)
#[test]
fn should_return_the_file_records_and_log_one_debug_line_with_the_count_if_the_read_succeeds() {
    const CONFIG: LogConfig = LogConfig::new("purequery", "purequery_lib::logging");
    let _guard = capture_lock();
    let first = desktop_line("INFO", "purequery starting (log file x.log)");
    let second = desktop_line("ERROR", "connect db failed");
    let path = temp_log("ok", &format!("{first}\n{second}\n"));
    let logger = logger();
    logger.records.lock().unwrap().clear();

    let records = read_log_at(&CONFIG, Some(path.as_path()));
    std::fs::remove_file(&path).unwrap();

    assert_eq!(records, Ok(vec![record(&first, 3), record(&second, 5)]));
    assert_eq!(
        logger.records.lock().unwrap().clone(),
        vec![(
            Level::Debug,
            "purequery_lib::logging".to_string(),
            "log history read records=2".to_string()
        )]
    );
}

fn assert_one_failed_warn(logger: &CaptureLogger, target: &str) {
    let records = logger.records.lock().unwrap().clone();
    assert_eq!(records.len(), 1, "{records:?}");
    let (level, logged_target, message) = &records[0];
    assert_eq!(*level, Level::Warn);
    assert_eq!(logged_target, target);
    let reason = message
        .strip_prefix("log history read failed: ")
        .unwrap_or_else(|| panic!("{message} must start with the failure prefix"));
    assert!(!reason.is_empty());
}

// behavior + side-effect-contract: TC-004 (AC-004 failure line)
#[test]
fn should_return_err_and_log_one_warn_line_if_the_launch_log_file_does_not_exist() {
    const CONFIG: LogConfig = LogConfig::new("purerequest", "purerequest_lib::logging");
    let _guard = capture_lock();
    let path = std::env::temp_dir().join(format!(
        "pure-logging-f9-{}-missing.log",
        std::process::id()
    ));
    let logger = logger();
    logger.records.lock().unwrap().clear();

    let result = read_log_at(&CONFIG, Some(path.as_path()));

    assert!(result.is_err(), "{result:?}");
    assert_one_failed_warn(logger, "purerequest_lib::logging");
}

// behavior + side-effect-contract: TC-004 (AC-004 no path remembered)
#[test]
fn should_return_err_and_log_one_warn_line_if_read_before_any_init() {
    const CONFIG: LogConfig = LogConfig::new("puredeck", "puredeck_lib::logging");
    let _guard = capture_lock();
    let logger = logger();
    logger.records.lock().unwrap().clear();

    let result = read_launch_log(&CONFIG);

    assert!(result.is_err(), "{result:?}");
    assert_one_failed_warn(logger, "puredeck_lib::logging");
}
