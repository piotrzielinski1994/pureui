use chrono::{Datelike, Local, Timelike};
use tauri::{AppHandle, Runtime};
use tauri_plugin_log::{RotationStrategy, Target, TargetKind};

pub use tauri_plugin_log::fern::FormatCallback;

pub type LineFormat = fn(FormatCallback, &std::fmt::Arguments, &log::Record);

const MAX_FILE_SIZE: u128 = 50_000_000;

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
    log::info!(
        target: config.target,
        "{} starting (log file {log_name}.log)",
        config.app_name
    );
}

#[cfg(test)]
mod tests;
