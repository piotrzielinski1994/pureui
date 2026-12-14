use std::future::Future;
use std::path::PathBuf;
use std::time::Duration;

use tauri::{AppHandle, Emitter, Manager, Runtime};
use tauri_plugin_updater::UpdaterExt;

pub const MANIFEST_FILE: &str = "deltas.json";
pub const EVENT_PROGRESS: &str = "update-progress";
pub const CACHE_DIR: &str = "updates";
const ARTIFACT_FILE: &str = "artifact.bin";
const VERSION_FILE: &str = "version";
const CONNECT_TIMEOUT: Duration = Duration::from_secs(30);
const READ_TIMEOUT: Duration = Duration::from_secs(60);
const NOT_FOUND: u16 = 404;

macro_rules! ulog {
    ($level:ident, $config:expr, $($arg:tt)+) => {
        log::$level!("{}{}", $config.log_prefix, format_args!($($arg)+))
    };
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub struct UpdaterConfig {
    pub user_agent: &'static str,
    pub log_prefix: &'static str,
    pub connect_timeout: Duration,
    pub read_timeout: Duration,
}

impl UpdaterConfig {
    pub const fn new(user_agent: &'static str, log_prefix: &'static str) -> Self {
        Self {
            user_agent,
            log_prefix,
            connect_timeout: CONNECT_TIMEOUT,
            read_timeout: READ_TIMEOUT,
        }
    }

    pub const fn with_read_timeout(self, read_timeout: Duration) -> Self {
        Self { read_timeout, ..self }
    }
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize, serde::Deserialize)]
pub struct DeltaEntry {
    pub from_version: String,
    pub to_version: String,
    pub artifact: String,
    pub platforms: Vec<String>,
    pub patch: String,
    pub sha256: String,
    pub artifact_sha256: String,
}

#[derive(Debug, Clone, serde::Serialize, serde::Deserialize)]
pub struct DeltaManifest {
    pub version: String,
    pub patches: Vec<DeltaEntry>,
}

impl DeltaManifest {
    pub fn from_json(bytes: &[u8]) -> Result<Self, String> {
        serde_json::from_slice(bytes).map_err(|error| error.to_string())
    }

    pub fn select(&self, offered: &str, running: &str, artifact: &str) -> Option<&DeltaEntry> {
        if self.version != offered {
            return None;
        }
        self.patches.iter().find(|entry| {
            entry.from_version == running && entry.to_version == offered && entry.artifact == artifact
        })
    }
}

pub struct CacheLayout {
    dir: PathBuf,
}

impl CacheLayout {
    pub fn new(dir: impl Into<PathBuf>) -> Self {
        Self { dir: dir.into() }
    }

    pub fn base(&self, version: &str) -> Option<Vec<u8>> {
        let recorded = std::fs::read_to_string(self.dir.join(VERSION_FILE)).ok()?;
        if recorded.trim() != version.trim() {
            return None;
        }
        std::fs::read(self.dir.join(ARTIFACT_FILE)).ok()
    }

    pub fn store(&self, version: &str, bytes: &[u8]) -> std::io::Result<()> {
        std::fs::create_dir_all(&self.dir)?;
        let version_path = self.dir.join(VERSION_FILE);
        if version_path.exists() {
            std::fs::remove_file(&version_path)?;
        }
        std::fs::write(self.dir.join(ARTIFACT_FILE), bytes)?;
        std::fs::write(version_path, version.trim())
    }
}

pub fn sha256_hex(bytes: &[u8]) -> String {
    use sha2::{Digest, Sha256};
    Sha256::digest(bytes).iter().map(|b| format!("{b:02x}")).collect()
}

pub fn apply_patch(base: &[u8], patch: &[u8]) -> Result<Vec<u8>, String> {
    let patcher = qbsdiff::Bspatch::new(patch).map_err(|error| error.to_string())?;
    let mut target = Vec::new();
    patcher
        .apply(base, std::io::Cursor::new(&mut target))
        .map_err(|error| error.to_string())?;
    Ok(target)
}

pub fn artifact_name(url: &str) -> String {
    url.split(['?', '#'])
        .next()
        .unwrap_or(url)
        .rsplit('/')
        .next()
        .unwrap_or_default()
        .to_string()
}

pub fn sibling_url(url: &str, name: &str) -> String {
    match url.rfind('/') {
        Some(index) => format!("{}/{name}", &url[..index]),
        None => name.to_string(),
    }
}

fn decode_base64_text(encoded: &str, what: &str) -> Result<String, String> {
    use base64::{engine::general_purpose::STANDARD, Engine};
    STANDARD
        .decode(encoded.trim())
        .ok()
        .and_then(|raw| String::from_utf8(raw).ok())
        .ok_or_else(|| format!("{what} is not base64 text"))
}

pub fn verify_artifact(bytes: &[u8], signature: &str, pubkey: &str) -> Result<(), String> {
    let public_key = minisign_verify::PublicKey::decode(&decode_base64_text(pubkey, "public key")?)
        .map_err(|_| "public key is not a minisign key".to_string())?;
    let parsed = minisign_verify::Signature::decode(&decode_base64_text(signature, "signature")?)
        .map_err(|_| "signature is not a minisign signature".to_string())?;
    public_key
        .verify(bytes, &parsed, true)
        .map_err(|_| "signature does not match the patched artifact".to_string())
}

pub fn delta_client(config: &UpdaterConfig) -> Result<reqwest::Client, String> {
    if rustls::crypto::CryptoProvider::get_default().is_none() {
        // reqwest's rustls-no-provider panics on build without a process provider; ring is the one
        // tauri-plugin-updater's rustls-tls already compiles in (deprecated since rustls 0.23.48).
        #[allow(deprecated)]
        let _ = rustls::crypto::ring::default_provider().install_default();
    }
    reqwest::Client::builder()
        .user_agent(config.user_agent)
        .connect_timeout(config.connect_timeout)
        .read_timeout(config.read_timeout)
        .build()
        .map_err(|error| error.to_string())
}

pub struct UpdateOffer {
    pub running: String,
    pub offered: String,
    pub download_url: String,
    pub signature: String,
}

enum Fallback {
    Miss(String),
    Failed(String),
}

fn failed(reason: &str, detail: impl std::fmt::Display) -> Fallback {
    Fallback::Failed(format!("{reason} error={:?}", detail.to_string()))
}

async fn download_bytes(
    client: &reqwest::Client,
    url: &str,
    progress: &(dyn Fn(u64, Option<u64>) + Send + Sync),
) -> Result<Vec<u8>, String> {
    let mut response = client.get(url).send().await.map_err(|error| error.to_string())?;
    if !response.status().is_success() {
        return Err(format!("status {}", response.status().as_u16()));
    }
    let total = response.content_length();
    let mut bytes = Vec::with_capacity(usize::try_from(total.unwrap_or(0)).unwrap_or(0));
    while let Some(chunk) = response.chunk().await.map_err(|error| error.to_string())? {
        bytes.extend_from_slice(&chunk);
        progress(bytes.len() as u64, total);
    }
    Ok(bytes)
}

async fn fetch_manifest(client: &reqwest::Client, url: &str) -> Result<DeltaManifest, Fallback> {
    let response = client
        .get(url)
        .send()
        .await
        .map_err(|error| failed("manifest_unreachable", error))?;
    let status = response.status().as_u16();
    if status == NOT_FOUND {
        return Err(Fallback::Miss(format!("manifest_missing status={status}")));
    }
    if !response.status().is_success() {
        return Err(Fallback::Failed(format!("manifest_status status={status}")));
    }
    let body = response
        .bytes()
        .await
        .map_err(|error| failed("manifest_unreachable", error))?;
    DeltaManifest::from_json(&body).map_err(|error| failed("manifest_invalid", error))
}

async fn try_delta(
    config: &UpdaterConfig,
    offer: &UpdateOffer,
    pubkey: &str,
    cache: &CacheLayout,
    client: &reqwest::Client,
    progress: &(dyn Fn(u64, Option<u64>) + Send + Sync),
) -> Result<Vec<u8>, Fallback> {
    let base = cache
        .base(&offer.running)
        .ok_or_else(|| Fallback::Miss("no_base".to_string()))?;
    let manifest = fetch_manifest(client, &sibling_url(&offer.download_url, MANIFEST_FILE)).await?;
    if manifest.version != offer.offered {
        return Err(Fallback::Miss(format!("manifest_version version={}", manifest.version)));
    }
    let artifact = artifact_name(&offer.download_url);
    let entry = manifest
        .select(&offer.offered, &offer.running, &artifact)
        .cloned()
        .ok_or_else(|| Fallback::Miss(format!("no_entry artifact={artifact}")))?;
    let patch = download_bytes(client, &sibling_url(&offer.download_url, &entry.patch), progress)
        .await
        .map_err(|error| failed("patch_download", error))?;
    if sha256_hex(&patch) != entry.sha256 {
        return Err(Fallback::Failed(format!("patch_sha256 patch={}", entry.patch)));
    }
    let patch_bytes = patch.len();
    let patched = tokio::task::spawn_blocking(move || apply_patch(&base, &patch))
        .await
        .map_err(|error| failed("patch_apply", error))?
        .map_err(|error| failed("patch_apply", error))?;
    if sha256_hex(&patched) != entry.artifact_sha256 {
        return Err(Fallback::Failed(format!("artifact_sha256 artifact={artifact}")));
    }
    verify_artifact(&patched, &offer.signature, pubkey).map_err(|error| failed("signature", error))?;
    ulog!(
        info,
        config,
        "delta from={} to={} patch_bytes={patch_bytes} artifact_bytes={}",
        offer.running,
        offer.offered,
        patched.len()
    );
    Ok(patched)
}

pub async fn obtain_artifact<F, Fut>(
    config: &UpdaterConfig,
    offer: &UpdateOffer,
    pubkey: &str,
    cache: &CacheLayout,
    client: &reqwest::Client,
    progress: &(dyn Fn(u64, Option<u64>) + Send + Sync),
    full: F,
) -> Result<Vec<u8>, String>
where
    F: FnOnce() -> Fut,
    Fut: Future<Output = Result<Vec<u8>, String>>,
{
    match try_delta(config, offer, pubkey, cache, client, progress).await {
        Ok(bytes) => return Ok(bytes),
        Err(Fallback::Miss(reason)) => ulog!(
            info,
            config,
            "delta skipped reason={reason} running={} offered={}",
            offer.running,
            offer.offered
        ),
        Err(Fallback::Failed(reason)) => ulog!(
            warn,
            config,
            "delta failed reason={reason} running={} offered={}",
            offer.running,
            offer.offered
        ),
    }
    full()
        .await
        .inspect(|bytes| ulog!(info, config, "full download bytes={} offered={}", bytes.len(), offer.offered))
        .inspect_err(|error| ulog!(error, config, "full download failed reason={error:?} offered={}", offer.offered))
}

pub fn cache_then_install(
    config: &UpdaterConfig,
    cache: &CacheLayout,
    version: &str,
    bytes: Vec<u8>,
    install: impl FnOnce(Vec<u8>) -> Result<(), String>,
) -> Result<(), String> {
    if let Err(error) = cache.store(version, &bytes) {
        ulog!(warn, config, "cache write failed reason={:?} version={version}", error.to_string());
    }
    ulog!(info, config, "install version={version} bytes={}", bytes.len());
    install(bytes)
}

pub async fn logged_check<Fut>(config: &UpdaterConfig, check: Fut) -> Result<Option<String>, String>
where
    Fut: Future<Output = Result<Option<String>, String>>,
{
    ulog!(info, config, "check");
    let found = check
        .await
        .inspect_err(|error| ulog!(error, config, "check failed reason={error:?}"))?;
    match &found {
        Some(version) => ulog!(info, config, "check result=available version={version}"),
        None => ulog!(info, config, "check result=none"),
    }
    Ok(found)
}

pub async fn logged_install<Fut>(config: &UpdaterConfig, install: Fut) -> Result<(), String>
where
    Fut: Future<Output = Result<(), String>>,
{
    ulog!(info, config, "install requested");
    install
        .await
        .inspect(|_| ulog!(info, config, "install done"))
        .inspect_err(|error| ulog!(error, config, "install failed reason={error:?}"))
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct UpdateSummary {
    pub version: String,
}

#[derive(Debug, Clone, PartialEq, Eq, serde::Serialize)]
pub struct UpdateProgress {
    pub downloaded: u64,
    pub total: Option<u64>,
}

fn updater_pubkey<R: Runtime>(app: &AppHandle<R>) -> Result<String, String> {
    app.config()
        .plugins
        .0
        .get("updater")
        .and_then(|config| config.get("pubkey"))
        .and_then(|value| value.as_str())
        .map(str::to_owned)
        .ok_or_else(|| "no plugins.updater.pubkey in the app config".to_string())
}

async fn find_update<R: Runtime>(app: &AppHandle<R>) -> Result<Option<tauri_plugin_updater::Update>, String> {
    app.updater()
        .map_err(|error| error.to_string())?
        .check()
        .await
        .map_err(|error| error.to_string())
}

pub async fn check<R: Runtime>(app: &AppHandle<R>, config: &UpdaterConfig) -> Result<Option<UpdateSummary>, String> {
    let lookup = async { find_update(app).await.map(|found| found.map(|update| update.version)) };
    Ok(logged_check(config, lookup)
        .await?
        .map(|version| UpdateSummary { version }))
}

async fn install_update<R: Runtime>(app: &AppHandle<R>, config: &UpdaterConfig) -> Result<(), String> {
    let update = find_update(app)
        .await?
        .ok_or_else(|| "no update available".to_string())?;
    let offer = UpdateOffer {
        running: update.current_version.clone(),
        offered: update.version.clone(),
        download_url: update.download_url.to_string(),
        signature: update.signature.clone(),
    };
    ulog!(
        info,
        config,
        "install start running={} offered={} artifact={}",
        offer.running,
        offer.offered,
        artifact_name(&offer.download_url)
    );
    let cache_dir = app.path().app_data_dir().map_err(|error| error.to_string())?;
    let cache = CacheLayout::new(cache_dir.join(CACHE_DIR));
    let client = delta_client(config)?;
    let emit = |downloaded: u64, total: Option<u64>| {
        let _ = app.emit(EVENT_PROGRESS, UpdateProgress { downloaded, total });
    };
    let full = || {
        let update = &update;
        let emit = &emit;
        async move {
            let mut downloaded = 0u64;
            update
                .download(
                    |chunk, total| {
                        downloaded += chunk as u64;
                        emit(downloaded, total);
                    },
                    || {},
                )
                .await
                .map_err(|error| error.to_string())
        }
    };
    let bytes = obtain_artifact(config, &offer, &updater_pubkey(app)?, &cache, &client, &emit, full).await?;
    cache_then_install(config, &cache, &offer.offered, bytes, |bytes| {
        update.install(bytes).map_err(|error| error.to_string())
    })
}

pub async fn install<R: Runtime>(app: &AppHandle<R>, config: &UpdaterConfig) -> Result<(), String> {
    logged_install(config, install_update(app, config)).await
}

#[cfg(test)]
mod tests;
