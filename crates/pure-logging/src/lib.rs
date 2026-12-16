use std::path::{Path, PathBuf};
use std::sync::OnceLock;

use chrono::{Datelike, Local, Timelike};
use tauri::{AppHandle, Manager, Runtime};
use tauri_plugin_log::{RotationStrategy, Target, TargetKind};

pub use tauri_plugin_log::fern::FormatCallback;

pub type LineFormat = fn(FormatCallback, &std::fmt::Arguments, &log::Record);

const MAX_FILE_SIZE: u128 = 50_000_000;

pub const MAX_HISTORY_RECORDS: usize = 1000;

const LEVEL_TOKEN_GROUPS: usize = 4;
const DEFAULT_RECORD_LEVEL: u8 = 3;

static LAUNCH_LOG: OnceLock<PathBuf> = OnceLock::new();

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct LogRecord {
    pub message: String,
    pub level: u8,
}

pub struct LogConfig {
    pub app_name: &'static str,
    pub target: &'static str,
    pub debug_targets: &'static [&'static str],
    pub format: Option<LineFormat>,
}

impl LogConfig {
    pub const fn new(app_name: &'static str, target: &'static str) -> Self {
        Self {
            app_name,
            target,
            debug_targets: &[],
            format: None,
        }
    }

    pub const fn with_debug_targets(self, debug_targets: &'static [&'static str]) -> Self {
        Self {
            debug_targets,
            ..self
        }
    }

    pub const fn with_format(self, format: LineFormat) -> Self {
        Self {
            format: Some(format),
            ..self
        }
    }
}

pub fn launch_log_name(
    app_name: &str,
    year: i32,
    month: u32,
    day: u32,
    hour: u32,
    minute: u32,
    second: u32,
) -> String {
    format!("{app_name}-{year:04}{month:02}{day:02}{hour:02}{minute:02}{second:02}")
}

pub fn current_launch_log_name(app_name: &str) -> String {
    let now = Local::now();
    launch_log_name(
        app_name,
        now.year(),
        now.month(),
        now.day(),
        now.hour(),
        now.minute(),
        now.second(),
    )
}

pub fn log_level(level: &str) -> log::Level {
    match level {
        "trace" => log::Level::Trace,
        "debug" => log::Level::Debug,
        "warn" => log::Level::Warn,
        "error" => log::Level::Error,
        _ => log::Level::Info,
    }
}

pub fn log_message(config: &LogConfig, level: &str, message: &str) {
    log::log!(target: config.target, log_level(level), "{message}");
}

pub fn debug_filters(config: &LogConfig) -> Vec<&'static str> {
    std::iter::once(
        config
            .target
            .split_once("::")
            .map_or(config.target, |(root, _)| root),
    )
    .chain(config.debug_targets.iter().copied())
    .collect()
}

fn level_token(line: &str) -> u8 {
    let groups: Vec<&str> = line.split(']').take(LEVEL_TOKEN_GROUPS).collect();
    if groups.len() < LEVEL_TOKEN_GROUPS || !groups.iter().all(|group| group.starts_with('[')) {
        return DEFAULT_RECORD_LEVEL;
    }
    match &groups[LEVEL_TOKEN_GROUPS - 1][1..] {
        "TRACE" => 1,
        "DEBUG" => 2,
        "WARN" => 4,
        "ERROR" => 5,
        _ => DEFAULT_RECORD_LEVEL,
    }
}

pub fn parse_launch_log(text: &str, max: usize) -> Vec<LogRecord> {
    let mut records = text.lines().filter(|line| !line.is_empty()).fold(
        Vec::<LogRecord>::new(),
        |mut records, line| {
            match records.last_mut() {
                Some(last) if !line.starts_with('[') => {
                    last.message.push('\n');
                    last.message.push_str(line);
                }
                _ => records.push(LogRecord {
                    message: line.to_string(),
                    level: level_token(line),
                }),
            }
            records
        },
    );
    records.split_off(records.len().saturating_sub(max))
}

fn read_log_at(config: &LogConfig, path: Option<&Path>) -> Result<Vec<LogRecord>, String> {
    let result = path
        .ok_or_else(|| "launch log path unknown".to_string())
        .and_then(|path| std::fs::read(path).map_err(|error| error.to_string()))
        .map(|bytes| parse_launch_log(&String::from_utf8_lossy(&bytes), MAX_HISTORY_RECORDS));
    match &result {
        Ok(records) => log::debug!(
            target: config.target,
            "log history read records={}",
            records.len()
        ),
        Err(reason) => log::warn!(target: config.target, "log history read failed: {reason}"),
    }
    result
}

pub fn read_launch_log(config: &LogConfig) -> Result<Vec<LogRecord>, String> {
    read_log_at(config, LAUNCH_LOG.get().map(PathBuf::as_path))
}

pub fn init<R: Runtime>(app: &AppHandle<R>, config: &LogConfig) {
    let log_name = current_launch_log_name(config.app_name);
    let targets = [
        TargetKind::Stdout,
        TargetKind::LogDir {
            file_name: Some(log_name.clone()),
        },
        TargetKind::Webview,
    ]
    .map(|kind| match config.format {
        Some(format) => Target::new(kind).format(format),
        None => Target::new(kind),
    });
    let plugin = debug_filters(config)
        .into_iter()
        .fold(
            tauri_plugin_log::Builder::new()
                .targets(targets)
                .level(log::LevelFilter::Info),
            |builder, module| builder.level_for(module, log::LevelFilter::Debug),
        )
        .rotation_strategy(RotationStrategy::KeepAll)
        .max_file_size(MAX_FILE_SIZE)
        .build();

    if app.plugin(plugin).is_err() {
        eprintln!(
            "{}: file logging disabled (log dir unwritable)",
            config.app_name
        );
        return;
    }
    if let Ok(dir) = app.path().app_log_dir() {
        let _ = LAUNCH_LOG.set(dir.join(format!("{log_name}.log")));
    }
    log::info!(
        target: config.target,
        "{} starting (log file {log_name}.log)",
        config.app_name
    );
}

#[cfg(test)]
mod tests;
