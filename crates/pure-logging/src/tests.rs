use std::sync::{Mutex, OnceLock};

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
