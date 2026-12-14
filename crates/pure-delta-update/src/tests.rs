use std::io::{Read, Write};
use std::net::TcpListener;
use std::sync::atomic::{AtomicUsize, Ordering};
use std::sync::{Arc, Mutex, OnceLock};
use std::time::Duration;

use log::{Level, LevelFilter, Log, Metadata, Record};
use sha2::{Digest, Sha256};
use wiremock::matchers::{method, path};
use wiremock::{Mock, MockServer, ResponseTemplate};

use super::*;

const CONFIG: UpdaterConfig = UpdaterConfig::new("pure-delta-update-tests", "update: ");
const FIXTURES: &str = concat!(env!("CARGO_MANIFEST_DIR"), "/test-fixtures/delta");
const MSI: &str = "app_0.1.4_x64_en-US.msi";
const NSIS: &str = "app_0.1.4_x64-setup.exe";
const FULL: &[u8] = b"bytes of the full download";

struct CaptureLogger {
    records: Mutex<Vec<(Level, String)>>,
}

impl Log for CaptureLogger {
    fn enabled(&self, _: &Metadata) -> bool {
        true
    }

    fn log(&self, record: &Record) {
        self.records
            .lock()
            .unwrap()
            .push((record.level(), record.args().to_string()));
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

fn capture() {
    logger();
}

fn records() -> Vec<(Level, String)> {
    logger().records.lock().unwrap().clone()
}

fn unique(label: &str) -> String {
    static NEXT: AtomicUsize = AtomicUsize::new(0);
    format!("{label}-{}", NEXT.fetch_add(1, Ordering::SeqCst))
}

fn is_update_line(message: &str) -> bool {
    message.starts_with("update: ")
}

fn fixture(name: &str) -> Vec<u8> {
    std::fs::read(format!("{FIXTURES}/{name}")).unwrap()
}

fn fixture_text(name: &str) -> String {
    String::from_utf8(fixture(name)).unwrap().trim().to_string()
}

fn hex_sha256(bytes: &[u8]) -> String {
    Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
}

fn bsdiff(old: &[u8], new: &[u8]) -> Vec<u8> {
    let mut patch = Vec::new();
    qbsdiff::Bsdiff::new(old, new).compare(&mut patch).unwrap();
    patch
}

fn client() -> reqwest::Client {
    delta_client(&CONFIG).expect("the delta client should build")
}

fn manifest(version: &str, from: &str, to: &str, artifact: &str) -> DeltaManifest {
    let json = serde_json::json!({
        "version": version,
        "patches": [{
            "from_version": from,
            "to_version": to,
            "artifact": artifact,
            "platforms": ["windows-x86_64", "windows-x86_64-msi"],
            "patch": format!("{artifact}.from-{from}.patch"),
            "sha256": "00",
            "artifact_sha256": "00"
        }]
    });
    DeltaManifest::from_json(&serde_json::to_vec(&json).unwrap()).expect("manifest should parse")
}

fn resolved(name: &str) -> String {
    format!("https://github.com/owner/app/releases/download/v0.1.4/{name}")
}

enum Base {
    Running,
    Tagged(&'static str),
    Empty,
}

struct Scenario {
    marker: String,
    server: MockServer,
    offer: UpdateOffer,
    pubkey: String,
    _cache_dir: tempfile::TempDir,
    cache: CacheLayout,
    new: Vec<u8>,
    patch: Vec<u8>,
}

impl Scenario {
    async fn new(label: &str, base: Base) -> Self {
        capture();
        let marker = unique(label);
        let server = MockServer::start().await;
        let running = format!("0.1.3-{marker}");
        let offered = format!("0.1.4-{marker}");
        let old = fixture("artifact-old.bin");
        let new = fixture("artifact-new.bin");
        let cache_dir = tempfile::tempdir().unwrap();
        let cache = CacheLayout::new(cache_dir.path().join("updates"));
        match base {
            Base::Running => cache.store(&running, &old).unwrap(),
            Base::Tagged(version) => cache.store(&format!("{version}-{marker}"), &old).unwrap(),
            Base::Empty => {}
        }
        let offer = UpdateOffer {
            running,
            download_url: format!("{}/releases/download/v{offered}/{NSIS}", server.uri()),
            offered,
            signature: fixture_text("artifact-new.bin.sig"),
        };
        let patch = bsdiff(&old, &new);
        Scenario {
            marker,
            server,
            offer,
            pubkey: fixture_text("test.pub"),
            _cache_dir: cache_dir,
            cache,
            new,
            patch,
        }
    }

    fn patch_name(&self) -> String {
        format!("{NSIS}.from-{}.patch", self.offer.running)
    }

    fn manifest_bytes(&self, patch: &[u8], artifact_sha256: &str) -> Vec<u8> {
        serde_json::to_vec(&serde_json::json!({
            "version": self.offer.offered,
            "patches": [{
                "from_version": self.offer.running,
                "to_version": self.offer.offered,
                "artifact": NSIS,
                "platforms": ["windows-x86_64-nsis"],
                "patch": self.patch_name(),
                "sha256": hex_sha256(patch),
                "artifact_sha256": artifact_sha256
            }]
        }))
        .unwrap()
    }

    fn valid_manifest(&self) -> Vec<u8> {
        self.manifest_bytes(&self.patch, &hex_sha256(&self.new))
    }

    async fn serve(&self, name: &str, response: ResponseTemplate, times: u64) {
        Mock::given(method("GET"))
            .and(path(format!("/releases/download/v{}/{name}", self.offer.offered)))
            .respond_with(response)
            .expect(times)
            .mount(&self.server)
            .await;
    }

    async fn serve_manifest(&self, body: Vec<u8>) {
        self.serve("deltas.json", ResponseTemplate::new(200).set_body_bytes(body), 1)
            .await;
    }

    async fn serve_patch(&self, body: Vec<u8>) {
        let name = self.patch_name();
        self.serve(&name, ResponseTemplate::new(200).set_body_bytes(body), 1)
            .await;
    }

    async fn serve_valid_delta(&self) {
        self.serve_manifest(self.valid_manifest()).await;
        self.serve_patch(self.patch.clone()).await;
    }

    async fn obtain_with(&self, config: &UpdaterConfig, client: &reqwest::Client) -> (Result<Vec<u8>, String>, usize) {
        let calls = Arc::new(AtomicUsize::new(0));
        let counter = calls.clone();
        let progress = |_: u64, _: Option<u64>| {};
        let result = obtain_artifact(config, &self.offer, &self.pubkey, &self.cache, client, &progress, move || {
            counter.fetch_add(1, Ordering::SeqCst);
            async { Ok::<Vec<u8>, String>(FULL.to_vec()) }
        })
        .await;
        (result, calls.load(Ordering::SeqCst))
    }

    async fn obtain(&self) -> (Result<Vec<u8>, String>, usize) {
        self.obtain_with(&CONFIG, &client()).await
    }

    fn lines(&self) -> Vec<(Level, String)> {
        records()
            .into_iter()
            .filter(|(_, message)| message.contains(&self.marker))
            .collect()
    }

    fn assert_full_download_with_one_reason(&self, outcome: (Result<Vec<u8>, String>, usize), level: Level, reason: &str) {
        let (result, full_calls) = outcome;
        assert_eq!(result.expect("the update should still get its bytes"), FULL.to_vec());
        assert_eq!(full_calls, 1, "the full download should run once");
        let reasons: Vec<(Level, String)> = self
            .lines()
            .into_iter()
            .filter(|(_, message)| is_update_line(message) && message.contains("reason="))
            .collect();
        assert_eq!(reasons.len(), 1, "expected exactly one reason line, got {reasons:?}");
        assert_eq!(reasons[0].0, level, "wrong level for {reasons:?}");
        assert!(
            reasons[0].1.contains(&format!("reason={reason}")),
            "expected reason={reason}, got {reasons:?}"
        );
    }
}

fn stalling_server(manifest: Vec<u8>, patch_name: String) -> String {
    let listener = TcpListener::bind("127.0.0.1:0").unwrap();
    let address = listener.local_addr().unwrap();
    std::thread::spawn(move || {
        for stream in listener.incoming() {
            let Ok(mut stream) = stream else { continue };
            let manifest = manifest.clone();
            let patch_name = patch_name.clone();
            std::thread::spawn(move || {
                let mut request = Vec::new();
                let mut buf = [0u8; 1024];
                while !request.windows(4).any(|w| w == b"\r\n\r\n") {
                    match stream.read(&mut buf) {
                        Ok(0) | Err(_) => return,
                        Ok(n) => request.extend_from_slice(&buf[..n]),
                    }
                }
                let head = String::from_utf8_lossy(&request).to_string();
                let target = head.split_whitespace().nth(1).unwrap_or("").to_string();
                if target.ends_with("/deltas.json") {
                    let header = format!(
                        "HTTP/1.1 200 OK\r\nContent-Type: application/json\r\nContent-Length: {}\r\nConnection: close\r\n\r\n",
                        manifest.len()
                    );
                    let _ = stream.write_all(header.as_bytes());
                    let _ = stream.write_all(&manifest);
                    let _ = stream.flush();
                } else if target.ends_with(&patch_name) {
                    let _ = stream.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 1000\r\n\r\n");
                    let _ = stream.flush();
                    std::thread::sleep(Duration::from_secs(30));
                } else {
                    let _ = stream.write_all(b"HTTP/1.1 404 Not Found\r\nContent-Length: 0\r\nConnection: close\r\n\r\n");
                }
            });
        }
    });
    format!("http://{address}")
}

#[tauri::command]
async fn update_check<R: tauri::Runtime>(app: tauri::AppHandle<R>) -> Result<Option<UpdateSummary>, String> {
    check(&app, &CONFIG).await
}

#[tauri::command]
async fn update_install<R: tauri::Runtime>(app: tauri::AppHandle<R>) -> Result<(), String> {
    install(&app, &CONFIG).await
}

#[test]
fn should_compile_as_thin_tauri_command_wrappers() {
    #[allow(dead_code)]
    fn handler<R: tauri::Runtime>() -> impl Fn(tauri::ipc::Invoke<R>) -> bool + Send + Sync + 'static {
        tauri::generate_handler![update_check, update_install]
    }
}

#[test]
fn should_hash_bytes_with_sha256() {
    assert_eq!(
        sha256_hex(b"abc"),
        "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad"
    );
}

#[test]
fn should_patch_the_old_artifact_into_the_new_one_and_reject_garbage() {
    let old = fixture("artifact-old.bin");
    let new = fixture("artifact-new.bin");

    assert_eq!(apply_patch(&old, &bsdiff(&old, &new)), Ok(new));
    assert!(apply_patch(b"base", b"not a patch").is_err());
}

#[test]
fn should_name_the_artifact_and_its_siblings_from_the_download_url() {
    let url = "https://github.com/o/r/releases/download/v0.1.4/app_0.1.4_x64-setup.exe?x=1#y";

    assert_eq!(artifact_name(url), "app_0.1.4_x64-setup.exe");
    assert_eq!(
        sibling_url("https://github.com/o/r/releases/download/v0.1.4/app.exe", MANIFEST_FILE),
        "https://github.com/o/r/releases/download/v0.1.4/deltas.json"
    );
    assert_eq!(sibling_url("app.exe", "x.patch"), "x.patch");
}

#[test]
fn should_verify_a_good_signature_and_reject_another_key_or_non_minisign_text() {
    let new = fixture("artifact-new.bin");
    let pubkey = fixture_text("test.pub");

    assert_eq!(verify_artifact(&new, &fixture_text("artifact-new.bin.sig"), &pubkey), Ok(()));
    assert!(verify_artifact(&new, &fixture_text("artifact-new.bin.other.sig"), &pubkey).is_err());
    assert!(verify_artifact(b"bytes", "bm90IGEgc2ln", "bm90IGEga2V5").is_err());
}

#[test]
fn should_select_the_msi_entry_only_if_the_resolved_url_names_the_msi() {
    let deltas = manifest("0.1.4", "0.1.3", "0.1.4", MSI);

    let for_nsis = deltas.select("0.1.4", "0.1.3", &artifact_name(&resolved(NSIS)));
    let for_msi = deltas.select("0.1.4", "0.1.3", &artifact_name(&resolved(MSI)));

    assert!(for_nsis.is_none(), "an NSIS install must not get the MSI patch");
    assert_eq!(for_msi.map(|entry| entry.artifact.as_str()), Some(MSI));
}

#[test]
fn should_select_no_entry_if_the_running_or_offered_version_does_not_match() {
    let from_other_base = manifest("0.1.4", "0.1.3", "0.1.4", MSI);
    let for_other_release = manifest("0.1.5", "0.1.3", "0.1.5", MSI);

    assert!(from_other_base.select("0.1.4", "0.1.2", MSI).is_none());
    assert!(for_other_release.select("0.1.4", "0.1.3", MSI).is_none());
}

#[test]
fn should_return_only_the_latest_stored_base_if_two_versions_are_stored() {
    let dir = tempfile::tempdir().unwrap();
    let updates = dir.path().join("updates");
    let cache = CacheLayout::new(updates.clone());

    cache.store("0.1.3", b"bytes of 0.1.3").unwrap();
    cache.store("0.1.4", b"bytes of 0.1.4").unwrap();

    assert_eq!(cache.base("0.1.4"), Some(b"bytes of 0.1.4".to_vec()));
    assert_eq!(cache.base("0.1.3"), None);
    let mut files: Vec<String> = std::fs::read_dir(&updates)
        .unwrap()
        .map(|entry| entry.unwrap().file_name().to_string_lossy().to_string())
        .collect();
    files.sort();
    assert_eq!(files, vec!["artifact.bin".to_string(), "version".to_string()]);
}

#[test]
fn should_miss_if_either_the_artifact_or_the_version_file_is_missing() {
    for missing in ["artifact.bin", "version"] {
        let dir = tempfile::tempdir().unwrap();
        let updates = dir.path().join("updates");
        let cache = CacheLayout::new(updates.clone());
        cache.store("0.1.3", b"bytes of 0.1.3").unwrap();

        std::fs::remove_file(updates.join(missing)).unwrap();

        assert_eq!(cache.base("0.1.3"), None, "missing {missing}");
    }
}

#[test]
fn should_hold_the_install_bytes_tagged_with_the_offered_version_if_the_installer_runs() {
    capture();
    let dir = tempfile::tempdir().unwrap();
    let cache = CacheLayout::new(dir.path().join("updates"));
    cache.store("0.1.3", b"bytes of 0.1.3").unwrap();
    let seen = Mutex::new(None);

    let result = cache_then_install(&CONFIG, &cache, "0.1.4", b"bytes of 0.1.4".to_vec(), |bytes| {
        *seen.lock().unwrap() = Some((cache.base("0.1.4"), bytes));
        Ok(())
    });

    assert_eq!(result, Ok(()));
    let (cached, installed) = seen.into_inner().unwrap().expect("install should run");
    assert_eq!(installed, b"bytes of 0.1.4".to_vec());
    assert_eq!(cached, Some(b"bytes of 0.1.4".to_vec()));
    assert_eq!(cache.base("0.1.3"), None);
}

#[test]
fn should_warn_and_still_install_the_bytes_if_the_cache_dir_is_not_writable() {
    capture();
    let marker = unique("cache-blocked");
    let version = format!("0.1.4-{marker}");
    let dir = tempfile::tempdir().unwrap();
    let blocked = dir.path().join("updates");
    std::fs::write(&blocked, b"a file where the cache dir should be").unwrap();
    let cache = CacheLayout::new(blocked);
    let installed = Mutex::new(None);

    let result = cache_then_install(&CONFIG, &cache, &version, b"bytes of 0.1.4".to_vec(), |bytes| {
        *installed.lock().unwrap() = Some(bytes);
        Ok(())
    });

    assert_eq!(result, Ok(()));
    assert_eq!(installed.into_inner().unwrap(), Some(b"bytes of 0.1.4".to_vec()));
    let warnings: Vec<(Level, String)> = records()
        .into_iter()
        .filter(|(level, message)| *level == Level::Warn && is_update_line(message) && message.contains(&marker))
        .collect();
    assert_eq!(warnings.len(), 1, "expected one update: warn line, got {:?}", records());
    assert!(warnings[0].1.contains("cache"), "got {warnings:?}");
}

#[tokio::test]
async fn should_return_the_patched_artifact_without_the_full_download_if_base_and_entry_match() {
    let s = Scenario::new("delta-ok", Base::Running).await;
    s.serve_valid_delta().await;
    s.serve(NSIS, ResponseTemplate::new(200).set_body_bytes(FULL), 0).await;

    let (result, full_calls) = s.obtain().await;

    assert_eq!(result.expect("the delta path should succeed"), s.new);
    assert_eq!(full_calls, 0, "the full download must not run");
    let delta_lines: Vec<(Level, String)> = s
        .lines()
        .into_iter()
        .filter(|(_, message)| message.starts_with("update: delta from="))
        .collect();
    assert_eq!(delta_lines.len(), 1, "expected one delta line, got {delta_lines:?}");
    let (level, line) = &delta_lines[0];
    assert_eq!(*level, Level::Info);
    for token in [
        format!("from={}", s.offer.running),
        format!("to={}", s.offer.offered),
        format!("patch_bytes={}", s.patch.len()),
        format!("artifact_bytes={}", s.new.len()),
    ] {
        assert!(line.split_whitespace().any(|t| t == token), "expected {token} in {line}");
    }
}

#[tokio::test]
async fn should_use_the_configured_log_prefix() {
    let s = Scenario::new("prefix", Base::Running).await;
    s.serve_valid_delta().await;
    let config = UpdaterConfig::new("pure-delta-update-tests", "[update] ");

    let (result, _) = s.obtain_with(&config, &delta_client(&config).unwrap()).await;

    assert_eq!(result, Ok(s.new.clone()));
    let lines = s.lines();
    assert!(!lines.is_empty());
    assert!(
        lines.iter().all(|(_, line)| line.starts_with("[update] ")),
        "every line should carry the configured prefix, got {lines:?}"
    );
}

#[tokio::test]
async fn should_warn_patch_sha256_and_use_the_full_download_if_the_patch_is_altered_by_one_byte() {
    let s = Scenario::new("patch-sha", Base::Running).await;
    s.serve_manifest(s.valid_manifest()).await;
    let mut altered = s.patch.clone();
    let last = altered.len() - 1;
    altered[last] ^= 0x01;
    s.serve_patch(altered).await;

    let outcome = s.obtain().await;

    s.assert_full_download_with_one_reason(outcome, Level::Warn, "patch_sha256");
}

#[tokio::test]
async fn should_warn_artifact_sha256_and_use_the_full_download_if_artifact_sha256_is_altered() {
    let s = Scenario::new("artifact-sha", Base::Running).await;
    s.serve_manifest(s.manifest_bytes(&s.patch, &hex_sha256(b"some other artifact")))
        .await;
    s.serve_patch(s.patch.clone()).await;

    let outcome = s.obtain().await;

    s.assert_full_download_with_one_reason(outcome, Level::Warn, "artifact_sha256");
}

#[tokio::test]
async fn should_warn_signature_and_use_the_full_download_if_the_signature_is_from_another_key() {
    let mut s = Scenario::new("signature", Base::Running).await;
    s.offer.signature = fixture_text("artifact-new.bin.other.sig");
    s.serve_valid_delta().await;

    let outcome = s.obtain().await;

    s.assert_full_download_with_one_reason(outcome, Level::Warn, "signature");
}

#[tokio::test]
async fn should_log_an_info_miss_and_use_the_full_download_if_the_cache_is_empty() {
    let s = Scenario::new("empty", Base::Empty).await;
    Mock::given(method("GET"))
        .respond_with(ResponseTemplate::new(200).set_body_bytes(s.valid_manifest()))
        .mount(&s.server)
        .await;

    let outcome = s.obtain().await;

    s.assert_full_download_with_one_reason(outcome, Level::Info, "no_base");
}

#[tokio::test]
async fn should_log_an_info_miss_and_use_the_full_download_if_the_cached_base_is_another_version() {
    let s = Scenario::new("stale", Base::Tagged("0.1.1")).await;
    Mock::given(method("GET"))
        .respond_with(ResponseTemplate::new(200).set_body_bytes(s.valid_manifest()))
        .mount(&s.server)
        .await;

    let outcome = s.obtain().await;

    s.assert_full_download_with_one_reason(outcome, Level::Info, "no_base");
}

#[tokio::test]
async fn should_log_an_info_miss_and_use_the_full_download_if_deltas_json_is_404() {
    let s = Scenario::new("manifest-404", Base::Running).await;
    s.serve("deltas.json", ResponseTemplate::new(404), 1).await;

    let outcome = s.obtain().await;

    s.assert_full_download_with_one_reason(outcome, Level::Info, "manifest_missing");
}

#[tokio::test]
async fn should_warn_and_use_the_full_download_if_deltas_json_returns_500() {
    let s = Scenario::new("manifest-500", Base::Running).await;
    s.serve("deltas.json", ResponseTemplate::new(500), 1).await;

    let outcome = s.obtain().await;

    s.assert_full_download_with_one_reason(outcome, Level::Warn, "manifest_status");
}

#[tokio::test]
async fn should_warn_and_use_the_full_download_if_deltas_json_is_not_json() {
    let s = Scenario::new("manifest-notjson", Base::Running).await;
    s.serve_manifest(b"not json".to_vec()).await;

    let outcome = s.obtain().await;

    s.assert_full_download_with_one_reason(outcome, Level::Warn, "manifest_invalid");
}

#[tokio::test]
async fn should_log_an_info_miss_and_use_the_full_download_if_deltas_json_is_for_another_version() {
    let s = Scenario::new("manifest-version", Base::Running).await;
    let mut other: serde_json::Value = serde_json::from_slice(&s.valid_manifest()).unwrap();
    other["version"] = serde_json::json!(format!("9.9.9-{}", s.marker));
    s.serve_manifest(serde_json::to_vec(&other).unwrap()).await;

    let outcome = s.obtain().await;

    s.assert_full_download_with_one_reason(outcome, Level::Info, "manifest_version");
}

#[tokio::test]
async fn should_log_an_info_miss_and_use_the_full_download_if_no_entry_names_the_resolved_artifact() {
    let mut s = Scenario::new("no-entry", Base::Running).await;
    s.offer.download_url = s.offer.download_url.replace(NSIS, MSI);
    s.serve_manifest(s.valid_manifest()).await;

    let outcome = s.obtain().await;

    s.assert_full_download_with_one_reason(outcome, Level::Info, "no_entry");
}

#[tokio::test]
async fn should_warn_and_use_the_full_download_if_the_patch_url_returns_500() {
    let s = Scenario::new("patch-500", Base::Running).await;
    s.serve_manifest(s.valid_manifest()).await;
    let name = s.patch_name();
    s.serve(&name, ResponseTemplate::new(500), 1).await;

    let outcome = s.obtain().await;

    s.assert_full_download_with_one_reason(outcome, Level::Warn, "patch_download");
}

#[tokio::test]
async fn should_warn_and_use_the_full_download_if_the_patch_does_not_apply() {
    let s = Scenario::new("patch-apply", Base::Running).await;
    let broken = b"this is not a bsdiff patch".to_vec();
    s.serve_manifest(s.manifest_bytes(&broken, &hex_sha256(&s.new))).await;
    s.serve_patch(broken).await;

    let outcome = s.obtain().await;

    s.assert_full_download_with_one_reason(outcome, Level::Warn, "patch_apply");
}

#[tokio::test]
async fn should_warn_and_use_the_full_download_if_the_patch_download_stalls() {
    let mut s = Scenario::new("patch-stall", Base::Running).await;
    let base = stalling_server(s.valid_manifest(), s.patch_name());
    s.offer.download_url = format!("{base}/releases/download/v{}/{NSIS}", s.offer.offered);
    let config = CONFIG.with_read_timeout(Duration::from_millis(300));
    let stalling_client = delta_client(&config).expect("the delta client should build");

    let outcome = tokio::time::timeout(Duration::from_secs(20), s.obtain_with(&config, &stalling_client))
        .await
        .expect("a stalled patch download must fall back, not hang");

    s.assert_full_download_with_one_reason(outcome, Level::Warn, "patch_download");
}

#[tokio::test]
async fn should_return_the_error_and_log_it_if_the_full_download_fails_after_a_miss() {
    let s = Scenario::new("full-fails", Base::Empty).await;
    let progress = |_: u64, _: Option<u64>| {};
    let reason = format!("connection reset {}", s.marker);
    let failure = reason.clone();

    let result = obtain_artifact(&CONFIG, &s.offer, &s.pubkey, &s.cache, &client(), &progress, move || async move {
        Err::<Vec<u8>, String>(failure)
    })
    .await;

    assert_eq!(result, Err(reason.clone()));
    let errors: Vec<(Level, String)> = s
        .lines()
        .into_iter()
        .filter(|(level, message)| *level == Level::Error && is_update_line(message))
        .collect();
    assert_eq!(errors.len(), 1, "expected one error line, got {errors:?}");
    assert!(errors[0].1.contains(&reason), "got {errors:?}");
}

#[tokio::test]
async fn should_write_only_update_key_value_lines_without_signature_or_key_text() {
    let ok = Scenario::new("lines-ok", Base::Running).await;
    ok.serve_valid_delta().await;
    let mut bad = Scenario::new("lines-bad", Base::Running).await;
    bad.offer.signature = fixture_text("artifact-new.bin.other.sig");
    bad.serve_valid_delta().await;

    let _ = ok.obtain().await;
    let _ = bad.obtain().await;

    let lines: Vec<(Level, String)> = ok.lines().into_iter().chain(bad.lines()).collect();
    assert!(lines.len() >= 2, "expected lines from both runs, got {lines:?}");
    let secrets = [
        fixture_text("artifact-new.bin.sig"),
        fixture_text("artifact-new.bin.other.sig"),
        fixture_text("test.pub"),
    ];
    for (_, line) in &lines {
        assert!(is_update_line(line), "line outside the update: area: {line}");
        for secret in &secrets {
            assert!(!line.contains(secret.as_str()), "line leaks signature or key text: {line}");
        }
        let head = line["update: ".len()..].split(" error=").next().unwrap();
        for token in head.split_whitespace().filter(|t| t.contains('=')) {
            let (key, value) = token.split_once('=').unwrap();
            assert!(
                !key.is_empty() && key.chars().all(|c| c.is_ascii_lowercase() || c == '_') && !value.is_empty(),
                "identifier is not a whitespace-free key=value: {token} in {line}"
            );
        }
    }
    assert!(
        lines.iter().any(|(_, line)| line.contains(&format!("offered={}", bad.offer.offered))),
        "lines should carry the offered version as key=value, got {lines:?}"
    );
}

#[tokio::test]
async fn should_log_check_then_its_outcome() {
    capture();
    let marker = unique("check");
    let version = format!("0.1.4-{marker}");

    let available = logged_check(&CONFIG, async { Ok::<Option<String>, String>(Some(version.clone())) }).await;
    let failure = format!("offline {marker}");
    let failed = logged_check(&CONFIG, async { Err::<Option<String>, String>(failure.clone()) }).await;

    assert_eq!(available, Ok(Some(version.clone())));
    assert_eq!(failed, Err(failure));
    let lines: Vec<(Level, String)> = records()
        .into_iter()
        .filter(|(_, message)| message.contains(&marker))
        .collect();
    assert_eq!(
        lines,
        vec![
            (Level::Info, format!("update: check result=available version={version}")),
            (Level::Error, format!("update: check failed reason=\"offline {marker}\"")),
        ]
    );
}

#[tokio::test]
async fn should_log_install_requested_and_install_done_or_one_error_line() {
    capture();
    let marker = unique("install");
    let count = |prefix: &str| records().iter().filter(|(_, m)| m.starts_with(prefix)).count();
    let requested_before = count("update: install requested");
    let done_before = count("update: install done");

    let ok = logged_install(&CONFIG, async { Ok::<(), String>(()) }).await;
    let failure = format!("installer exited 1 {marker}");
    let failed = logged_install(&CONFIG, async { Err::<(), String>(failure.clone()) }).await;

    assert_eq!(ok, Ok(()));
    assert_eq!(failed, Err(failure.clone()));
    assert!(count("update: install requested") - requested_before >= 2);
    assert!(count("update: install done") > done_before);
    let errors: Vec<(Level, String)> = records()
        .into_iter()
        .filter(|(level, m)| *level == Level::Error && is_update_line(m) && m.contains(&marker))
        .collect();
    assert_eq!(errors.len(), 1, "expected one update: error line, got {errors:?}");
    assert!(errors[0].1.starts_with("update: install failed reason="), "got {errors:?}");
}
