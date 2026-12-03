use crate::fortnite_api::{build_http_client, fetch_br_catalog_arc};
use crate::models::{
    EpicAccountSummary, EpicDeviceCodeSession, EpicPollStatus, EpicSyncResult,
};
use crate::storage;
use chrono::Utc;
use serde::{Deserialize, Serialize};
use serde_json::json;
use std::collections::{HashMap, HashSet};
use std::fs;
use std::path::PathBuf;
use std::sync::{Mutex, OnceLock};

pub const OAUTH_TOKEN_URL: &str =
    "https://account-public-service-prod.ol.epicgames.com/account/api/oauth/token";
const EOS_AUTH_TOKEN_URL: &str = "https://api.epicgames.dev/auth/v1/oauth/token";
pub const FORTNITE_DEPLOYMENT_ID: &str = "62a9473a2dca46b29ccf17577fcf42d7";
const DEVICE_CODE_URL: &str =
    "https://account-public-service-prod.ol.epicgames.com/account/api/oauth/deviceAuthorization";
const EXCHANGE_URL: &str =
    "https://account-public-service-prod.ol.epicgames.com/account/api/oauth/exchange";
pub const MCP_BASE_URL: &str =
    "https://fngw-mcp-gc-livefn.ol.epicgames.com/fortnite/api/game/v2/profile";

#[derive(Debug, Clone)]
pub struct ActiveEpicSession {
    pub access_token: String,
    pub account_id: String,
    pub display_name: String,
    pub expires_at: i64,
}

#[derive(Debug, Clone)]
struct CachedEosSession {
    account_id: String,
    access_token: String,
    expires_at: i64,
}

static SESSION_MEM_CACHE: OnceLock<Mutex<Option<ActiveEpicSession>>> = OnceLock::new();
static SESSION_REFRESH_LOCK: OnceLock<tokio::sync::Mutex<()>> = OnceLock::new();
static EOS_MEM_CACHE: OnceLock<Mutex<Option<CachedEosSession>>> = OnceLock::new();
static APP_TOKEN_CACHE: OnceLock<Mutex<Option<(String, i64)>>> = OnceLock::new();

fn session_lock() -> &'static Mutex<Option<ActiveEpicSession>> {
    SESSION_MEM_CACHE.get_or_init(|| Mutex::new(None))
}

fn session_refresh_lock() -> &'static tokio::sync::Mutex<()> {
    SESSION_REFRESH_LOCK.get_or_init(|| tokio::sync::Mutex::new(()))
}

fn eos_session_lock() -> &'static Mutex<Option<CachedEosSession>> {
    EOS_MEM_CACHE.get_or_init(|| Mutex::new(None))
}

fn app_token_lock() -> &'static Mutex<Option<(String, i64)>> {
    APP_TOKEN_CACHE.get_or_init(|| Mutex::new(None))
}

pub fn invalidate_epic_session_cache() {
    if let Ok(mut guard) = session_lock().lock() {
        *guard = None;
    }
    if let Ok(mut guard) = eos_session_lock().lock() {
        *guard = None;
    }
}

pub fn invalidate_app_client_token_cache() {
    if let Ok(mut guard) = app_token_lock().lock() {
        *guard = None;
    }
}

fn store_session_in_mem(access_token: &str, account_id: &str, display_name: &str, expires_in: Option<i64>) {
    let now = Utc::now().timestamp();
    let session = ActiveEpicSession {
        access_token: access_token.to_string(),
        account_id: account_id.to_string(),
        display_name: display_name.to_string(),
        expires_at: now + expires_in.unwrap_or(7200).max(300),
    };
    if let Ok(mut guard) = session_lock().lock() {
        *guard = Some(session);
    }
}

fn current_ui_is_ru() -> bool {
    storage::load_user_state()
        .map(|s| s.settings.language.eq_ignore_ascii_case("ru"))
        .unwrap_or(true)
}

/// Direct Auth Code URL for fortniteAndroidGameClient (Heroic / Legendary method — works on 100% of accounts)
pub const EPIC_AUTH_CODE_URL: &str =
    "https://www.epicgames.com/id/login?redirectUrl=https%3A%2F%2Fwww.epicgames.com%2Fid%2Fapi%2Fredirect%3FclientId%3D3f69e56c7649492c8cc29f1af08a8a12%26responseType%3Dcode";

const SWITCH_BASIC: &str =
    "OThmN2U0MmMyZTNhNGY4NmE3NGViNDNmYmI0MWVkMzk6MGEyNDQ5YTItMDAxYS00NTFlLWFmZWMtM2U4MTI5MDFjNGQ3";
const ANDROID_BASIC: &str =
    "M2Y2OWU1NmM3NjQ5NDkyYzhjYzI5ZjFhZjA4YThhMTI6YjUxZWU5Y2IxMjIzNGY1MGE2OWVmYTY3ZWY1MzgxMmU=";
const PC_BASIC: &str =
    "ZWM2ODRiOGM2ODdmNDc5ZmFkZWEzY2IyYWQ4M2Y1YzY6ZTFmMzFjMjExZjI4NDEzMTg2MjYyZDM3YTEzZmM4NGQ=";
const EOS_FN_BASIC: &str =
    "eHl6YTc4OTEzNDNGcjRaU1BrUVoza2FMM0kyc1g4QjU6RjhCVlJ5SElxbWN0OGNOOUtTUGJYc0pzenBpSVpFWUVGRGl5U3hjMXd1QQ==";
const EAS_OAUTH_V2_URL: &str = "https://api.epicgames.dev/epic/oauth/v2/token";

#[derive(Debug, Clone, Serialize, Deserialize)]
struct SavedDeviceAuth {
    account_id: String,
    display_name: String,
    device_id: String,
    secret: String,
    #[serde(default = "default_android_basic")]
    basic_auth: String,
}

fn default_android_basic() -> String {
    ANDROID_BASIC.to_string()
}

#[derive(Debug, Deserialize)]
struct TokenResponse {
    access_token: String,
    account_id: Option<String>,
    #[serde(rename = "displayName")]
    display_name: Option<String>,
    expires_in: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct ExchangeResponse {
    code: String,
}

#[derive(Debug, Deserialize)]
struct DeviceAuthCreated {
    #[serde(rename = "deviceId")]
    device_id: String,
    secret: String,
    #[serde(rename = "accountId")]
    account_id: String,
}

#[derive(Debug, Deserialize)]
struct DeviceCodeRaw {
    device_code: String,
    user_code: String,
    verification_uri_complete: String,
    expires_in: Option<u64>,
}

#[derive(Debug, Deserialize)]
struct EpicErrorResp {
    #[serde(rename = "errorCode")]
    error_code: Option<String>,
    #[serde(rename = "errorMessage")]
    error_message: Option<String>,
}

#[derive(Debug, Deserialize)]
struct RedirectJsonPaste {
    #[serde(rename = "authorizationCode")]
    authorization_code: Option<String>,
    #[serde(rename = "redirectUrl")]
    redirect_url: Option<String>,
}

#[derive(Debug, Deserialize)]
struct McpItem {
    #[serde(rename = "templateId")]
    template_id: Option<String>,
    quantity: Option<i64>,
}

#[derive(Debug, Deserialize)]
struct McpProfile {
    items: Option<HashMap<String, McpItem>>,
}

#[derive(Debug, Deserialize)]
struct McpProfileChange {
    profile: Option<McpProfile>,
}

#[derive(Debug, Deserialize)]
struct McpEnvelope {
    #[serde(rename = "profileChanges")]
    profile_changes: Option<Vec<McpProfileChange>>,
}

fn epic_auth_file_path() -> Result<PathBuf, String> {
    Ok(storage::shared_data_dir()?.join("epic_device_auth.json"))
}

fn save_device_auth_secure(auth: &SavedDeviceAuth) -> Result<(), String> {
    let path = epic_auth_file_path()?;
    storage::write_secret_json_secure(&path, auth)
}

fn load_device_auth() -> Option<SavedDeviceAuth> {
    let path = epic_auth_file_path().ok()?;
    storage::read_secret_json_secure::<SavedDeviceAuth>(&path)
        .ok()
        .flatten()
}

/// Extracts a 32-char hex authorizationCode from raw code, pasted JSON, or redirect URL.
pub fn extract_authorization_code(raw: &str) -> Option<String> {
    let trimmed = raw.trim().trim_matches('"');
    if trimmed.is_empty() {
        return None;
    }

    if trimmed.starts_with('{') {
        if let Ok(parsed) = serde_json::from_str::<RedirectJsonPaste>(trimmed) {
            if let Some(code) = parsed.authorization_code {
                if !code.trim().is_empty() {
                    return Some(code.trim().to_string());
                }
            }
            if let Some(url) = parsed.redirect_url {
                if let Some(idx) = url.find("code=") {
                    let rest = &url[idx + 5..];
                    let end = rest.find('&').unwrap_or(rest.len());
                    if end > 0 {
                        return Some(rest[..end].to_string());
                    }
                }
            }
        }
    }

    if let Some(idx) = trimmed.find("code=") {
        let rest = &trimmed[idx + 5..];
        let end = rest
            .find(|c: char| !c.is_ascii_alphanumeric())
            .unwrap_or(rest.len());
        if end >= 16 {
            return Some(rest[..end].to_string());
        }
    }

    if trimmed.len() >= 20 && trimmed.chars().all(|c| c.is_ascii_alphanumeric()) {
        return Some(trimmed.to_string());
    }

    None
}

async fn try_create_and_save_device_auth(
    client: &reqwest::Client,
    access_token: &str,
    account_id: &str,
    display_name: &str,
    basic_auth: &str,
) {
    let da_url = format!(
        "https://account-public-service-prod.ol.epicgames.com/account/api/public/account/{account_id}/deviceAuth"
    );
    if let Ok(da_resp) = client
        .post(&da_url)
        .bearer_auth(access_token)
        .header("Content-Type", "application/json")
        .body("{}")
        .send()
        .await
    {
        if da_resp.status().is_success() {
            if let Ok(da) = da_resp.json::<DeviceAuthCreated>().await {
                let _ = save_device_auth_secure(&SavedDeviceAuth {
                    account_id: da.account_id,
                    display_name: display_name.to_string(),
                    device_id: da.device_id,
                    secret: da.secret,
                    basic_auth: basic_auth.to_string(),
                });
            }
        }
    }
}

/// Direct login via `authorizationCode` (Heroic / Legendary method — 100% reliable on all PC accounts).
pub async fn login_with_authorization_code(
    raw_input: &str,
    language: &str,
) -> Result<EpicSyncResult, String> {
    let ru = language.eq_ignore_ascii_case("ru");
    let code = extract_authorization_code(raw_input).ok_or_else(|| {
        if ru {
            "Не удалось распознать код. Скопируй authorizationCode (32 символа) или весь JSON со страницы Epic.".to_string()
        } else {
            "Could not parse authorization code. Paste the 32-character authorizationCode or full JSON from Epic.".to_string()
        }
    })?;

    let client = build_http_client()?;
    let resp = client
        .post(OAUTH_TOKEN_URL)
        .header("Authorization", format!("Basic {ANDROID_BASIC}"))
        .form(&[
            ("grant_type", "authorization_code"),
            ("code", code.as_str()),
            ("token_type", "eg1"),
        ])
        .send()
        .await
        .map_err(|e| {
            if ru {
                format!("Ошибка соединения с Epic OAuth: {e}")
            } else {
                format!("Failed to connect to Epic OAuth: {e}")
            }
        })?;

    if !resp.status().is_success() {
        let err_body = resp.json::<EpicErrorResp>().await.ok();
        let msg = err_body
            .and_then(|e| e.error_message)
            .unwrap_or_else(|| {
                if ru {
                    "Код устарел или уже был использован — открой ссылку и возьми свежий код.".to_string()
                } else {
                    "Authorization code expired or already used — open login again for a fresh code.".to_string()
                }
            });
        return Err(msg);
    }

    let tok: TokenResponse = resp.json().await.map_err(|e| {
        if ru {
            format!("Ошибка чтения токена Epic: {e}")
        } else {
            format!("Failed to parse Epic token response: {e}")
        }
    })?;

    let account_id = tok.account_id.ok_or_else(|| {
        if ru {
            "Epic не вернул account_id".to_string()
        } else {
            "Epic response did not include account_id".to_string()
        }
    })?;
    let display_name = tok
        .display_name
        .unwrap_or_else(|| "Fortnite Player".to_string());

    store_session_in_mem(&tok.access_token, &account_id, &display_name, tok.expires_in);

    try_create_and_save_device_auth(
        &client,
        &tok.access_token,
        &account_id,
        &display_name,
        ANDROID_BASIC,
    )
    .await;

    fetch_and_map_athena_locker(&client, &tok.access_token, &account_id, &display_name, language)
        .await
}

pub async fn start_device_code_login() -> Result<EpicDeviceCodeSession, String> {
    let client = build_http_client()?;

    let client_tok_resp = client
        .post(OAUTH_TOKEN_URL)
        .header("Authorization", format!("Basic {SWITCH_BASIC}"))
        .form(&[("grant_type", "client_credentials")])
        .send()
        .await
        .map_err(|e| format!("Failed to reach Epic OAuth server: {e}"))?;

    if !client_tok_resp.status().is_success() {
        return Err(format!("Epic client auth HTTP {}", client_tok_resp.status()));
    }

    let client_tok: TokenResponse = client_tok_resp
        .json()
        .await
        .map_err(|e| format!("Invalid Epic client token JSON: {e}"))?;

    let dev_resp = client
        .post(DEVICE_CODE_URL)
        .bearer_auth(&client_tok.access_token)
        .header("Content-Type", "application/x-www-form-urlencoded")
        .body("")
        .send()
        .await
        .map_err(|e| format!("Failed to create Epic device code: {e}"))?;

    if !dev_resp.status().is_success() {
        return Err(format!("Epic deviceAuthorization HTTP {}", dev_resp.status()));
    }

    let dev: DeviceCodeRaw = dev_resp
        .json()
        .await
        .map_err(|e| format!("Invalid deviceAuthorization JSON: {e}"))?;

    Ok(EpicDeviceCodeSession {
        device_code: dev.device_code,
        user_code: dev.user_code,
        verification_uri_complete: dev.verification_uri_complete,
        expires_in: dev.expires_in.unwrap_or(600),
        interval: 3,
    })
}

pub async fn poll_device_code_login(
    device_code: &str,
    language: &str,
) -> Result<EpicPollStatus, String> {
    let ru = language.eq_ignore_ascii_case("ru");
    let client = build_http_client()?;

    let resp = client
        .post(OAUTH_TOKEN_URL)
        .header("Authorization", format!("Basic {SWITCH_BASIC}"))
        .form(&[
            ("grant_type", "device_code"),
            ("device_code", device_code),
            ("token_type", "eg1"),
        ])
        .send()
        .await
        .map_err(|e| format!("Network error polling Epic OAuth: {e}"))?;

    if !resp.status().is_success() {
        let err_body = resp.json::<EpicErrorResp>().await.ok();
        let code = err_body
            .as_ref()
            .and_then(|e| e.error_code.as_deref())
            .unwrap_or("");
        if code.contains("authorization_pending") || code.contains("slow_down") {
            return Ok(EpicPollStatus::Pending);
        }
        let msg = err_body
            .and_then(|e| e.error_message)
            .unwrap_or_else(|| {
                if ru {
                    "Код активации истёк или отклонён сервером Epic.".to_string()
                } else {
                    "Activation code expired or was rejected by Epic.".to_string()
                }
            });
        return Ok(EpicPollStatus::Expired { message: msg });
    }

    let switch_tok: TokenResponse = resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse Epic user token: {e}"))?;

    let (final_token, account_id, display_name, expires_in) =
        match upgrade_to_android_and_save_device_auth(&client, &switch_tok).await {
            Ok(upgraded) => upgraded,
            Err(_) => {
                let acc = switch_tok
                    .account_id
                    .clone()
                    .ok_or_else(|| "Missing account_id in Epic token".to_string())?;
                let disp = switch_tok
                    .display_name
                    .clone()
                    .unwrap_or_else(|| "Fortnite Player".to_string());
                try_create_and_save_device_auth(
                    &client,
                    &switch_tok.access_token,
                    &acc,
                    &disp,
                    SWITCH_BASIC,
                )
                .await;
                (switch_tok.access_token, acc, disp, switch_tok.expires_in)
            }
        };

    store_session_in_mem(&final_token, &account_id, &display_name, expires_in);

    let sync_res =
        fetch_and_map_athena_locker(&client, &final_token, &account_id, &display_name, language)
            .await?;

    Ok(EpicPollStatus::Authorized { result: sync_res })
}

async fn upgrade_to_android_and_save_device_auth(
    client: &reqwest::Client,
    switch_tok: &TokenResponse,
) -> Result<(String, String, String, Option<i64>), String> {
    let ex_resp = client
        .get(EXCHANGE_URL)
        .bearer_auth(&switch_tok.access_token)
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !ex_resp.status().is_success() {
        return Err("Exchange HTTP failed".to_string());
    }
    let ex: ExchangeResponse = ex_resp.json().await.map_err(|e| e.to_string())?;

    let and_resp = client
        .post(OAUTH_TOKEN_URL)
        .header("Authorization", format!("Basic {ANDROID_BASIC}"))
        .form(&[
            ("grant_type", "exchange_code"),
            ("exchange_code", ex.code.as_str()),
            ("token_type", "eg1"),
        ])
        .send()
        .await
        .map_err(|e| e.to_string())?;
    if !and_resp.status().is_success() {
        return Err("Android exchange HTTP failed".to_string());
    }
    let and_tok: TokenResponse = and_resp.json().await.map_err(|e| e.to_string())?;
    let account_id = and_tok
        .account_id
        .ok_or_else(|| "Missing account_id".to_string())?;
    let display_name = and_tok
        .display_name
        .unwrap_or_else(|| "Fortnite Player".to_string());

    try_create_and_save_device_auth(
        client,
        &and_tok.access_token,
        &account_id,
        &display_name,
        ANDROID_BASIC,
    )
    .await;

    Ok((and_tok.access_token, account_id, display_name, and_tok.expires_in))
}

pub async fn get_valid_epic_session() -> Result<ActiveEpicSession, String> {
    let now = Utc::now().timestamp();
    if let Ok(guard) = session_lock().lock() {
        if let Some(ref s) = *guard {
            if s.expires_at - 120 > now && s.access_token.starts_with("eg1~") {
                return Ok(s.clone());
            }
        }
    }

    let _refresh_guard = session_refresh_lock().lock().await;
    let now = Utc::now().timestamp();
    if let Ok(guard) = session_lock().lock() {
        if let Some(ref s) = *guard {
            if s.expires_at - 120 > now && s.access_token.starts_with("eg1~") {
                return Ok(s.clone());
            }
        }
    }

    let ru = current_ui_is_ru();
    let saved = load_device_auth().ok_or_else(|| {
        if ru {
            "Сессия Epic не найдена — войди через кнопку Epic Games сверху.".to_string()
        } else {
            "Epic session not found — please sign in via the Epic Games button.".to_string()
        }
    })?;

    let client = build_http_client()?;
    let resp = client
        .post(OAUTH_TOKEN_URL)
        .header("Authorization", format!("Basic {}", saved.basic_auth))
        .form(&[
            ("grant_type", "device_auth"),
            ("account_id", saved.account_id.as_str()),
            ("device_id", saved.device_id.as_str()),
            ("secret", saved.secret.as_str()),
            ("token_type", "eg1"),
        ])
        .send()
        .await
        .map_err(|e| {
            if ru {
                format!("Нет связи с сервером Epic OAuth: {e}")
            } else {
                format!("Epic OAuth connection failed: {e}")
            }
        })?;

    let status = resp.status();
    if !status.is_success() {
        if matches!(status.as_u16(), 400 | 401 | 403) {
            return Err(if ru {
                "Сессия Epic устарела — войди через Epic Games заново.".to_string()
            } else {
                "Epic session expired — please sign in with Epic Games again.".to_string()
            });
        }
        return Err(if ru {
            format!("Сервер Epic временно недоступен (HTTP {status}). Попробуй через минуту.")
        } else {
            format!("Epic OAuth temporarily unavailable (HTTP {status}). Please retry shortly.")
        });
    }

    let tok: TokenResponse = resp.json().await.map_err(|e| e.to_string())?;
    let session = ActiveEpicSession {
        access_token: tok.access_token,
        account_id: saved.account_id,
        display_name: tok.display_name.unwrap_or(saved.display_name),
        expires_at: now + tok.expires_in.unwrap_or(7200).max(300),
    };

    if let Ok(mut guard) = session_lock().lock() {
        *guard = Some(session.clone());
    }
    Ok(session)
}

async fn request_eos_token(
    client: &reqwest::Client,
    basic_auth: &str,
    eg1_token: &str,
) -> Result<TokenResponse, String> {
    let nonce = format!(
        "dk{:x}",
        Utc::now().timestamp_nanos_opt().unwrap_or(987654321)
    );
    let resp = client
        .post(EOS_AUTH_TOKEN_URL)
        .header("Authorization", format!("Basic {basic_auth}"))
        .header("Accept", "application/json")
        .header(
            "User-Agent",
            "EOS-SDK/1.16.3000-33300249 (Windows/10.0.19041.4165.64bit) Fortnite/++Fortnite+Release-34.00",
        )
        .form(&[
            ("grant_type", "external_auth"),
            ("external_auth_type", "epicgames_access_token"),
            ("external_auth_token", eg1_token),
            ("deployment_id", FORTNITE_DEPLOYMENT_ID),
            ("nonce", nonce.as_str()),
        ])
        .send()
        .await
        .map_err(|e| format!("EOS OAuth request failed: {e}"))?;

    let status = resp.status();
    if !status.is_success() {
        let err_body = resp.json::<EpicErrorResp>().await.ok();
        let detail = err_body
            .and_then(|e| e.error_code.or(e.error_message))
            .unwrap_or_else(|| "unknown error".to_string());
        return Err(format!("HTTP {status} ({detail})"));
    }

    resp.json::<TokenResponse>()
        .await
        .map_err(|e| format!("Failed to parse EOS OAuth response: {e}"))
}

async fn try_eos_connect_with_clients(
    client: &reqwest::Client,
    clients: &[(&str, &str)],
    external_token: &str,
    errs: &mut Vec<String>,
) -> Option<TokenResponse> {
    for (label, basic) in clients {
        match request_eos_token(client, basic, external_token).await {
            Ok(tok) => return Some(tok),
            Err(e) => errs.push(format!("{label}: {e}")),
        }
    }
    None
}

async fn create_exchange_code(client: &reqwest::Client, access_token: &str) -> Result<String, String> {
    let resp = client
        .get(EXCHANGE_URL)
        .bearer_auth(access_token)
        .send()
        .await
        .map_err(|e| format!("Exchange request failed: {e}"))?;
    if !resp.status().is_success() {
        return Err(format!("Exchange HTTP {}", resp.status()));
    }
    let ex: ExchangeResponse = resp.json().await.map_err(|e| e.to_string())?;
    Ok(ex.code)
}

/// Exchanges the active Epic Account token for an EOS Connect game-service token scoped to Fortnite.
pub async fn get_valid_eos_token(session: &ActiveEpicSession) -> Result<String, String> {
    let now = Utc::now().timestamp();
    if let Ok(guard) = eos_session_lock().lock() {
        if let Some(ref s) = *guard {
            if s.account_id == session.account_id && s.expires_at - 120 > now {
                return Ok(s.access_token.clone());
            }
        }
    }

    let client = build_http_client()?;
    let mut errs: Vec<String> = Vec::new();

    let mut obtained: Option<TokenResponse> = try_eos_connect_with_clients(
        &client,
        &[
            ("A-Android", ANDROID_BASIC),
            ("A-PC", PC_BASIC),
            ("A-EOS", EOS_FN_BASIC),
        ],
        &session.access_token,
        &mut errs,
    )
    .await;

    if obtained.is_none() {
        match create_exchange_code(&client, &session.access_token).await {
            Ok(code) => {
                match client
                    .post(OAUTH_TOKEN_URL)
                    .header("Authorization", format!("Basic {PC_BASIC}"))
                    .form(&[
                        ("grant_type", "exchange_code"),
                        ("exchange_code", code.as_str()),
                        ("token_type", "eg1"),
                    ])
                    .send()
                    .await
                {
                    Ok(pc_resp) if pc_resp.status().is_success() => {
                        if let Ok(pc_eg1) = pc_resp.json::<TokenResponse>().await {
                            obtained = try_eos_connect_with_clients(
                                &client,
                                &[("B-PC", PC_BASIC), ("B-EOS", EOS_FN_BASIC)],
                                &pc_eg1.access_token,
                                &mut errs,
                            )
                            .await;
                        }
                    }
                    Ok(pc_resp) => errs.push(format!("B-PC-EG1 HTTP {}", pc_resp.status())),
                    Err(e) => errs.push(format!("B-PC-EG1 err: {e}")),
                }
            }
            Err(e) => errs.push(format!("B-{e}")),
        }
    }

    if obtained.is_none() {
        match create_exchange_code(&client, &session.access_token).await {
            Ok(code2) => {
                match client
                    .post(EAS_OAUTH_V2_URL)
                    .header("Authorization", format!("Basic {PC_BASIC}"))
                    .form(&[
                        ("grant_type", "exchange_code"),
                        ("exchange_code", code2.as_str()),
                        ("deployment_id", FORTNITE_DEPLOYMENT_ID),
                        ("scope", "basic_profile friends_list openid presence"),
                    ])
                    .send()
                    .await
                {
                    Ok(eas_resp) if eas_resp.status().is_success() => {
                        if let Ok(eas_tok) = eas_resp.json::<TokenResponse>().await {
                            if let Some(eos_tok) = try_eos_connect_with_clients(
                                &client,
                                &[("C-PC", PC_BASIC), ("C-EOS", EOS_FN_BASIC)],
                                &eas_tok.access_token,
                                &mut errs,
                            )
                            .await
                            {
                                obtained = Some(eos_tok);
                            } else if !eas_tok.access_token.is_empty() {
                                obtained = Some(eas_tok);
                            }
                        }
                    }
                    Ok(eas_resp) => {
                        let detail = eas_resp
                            .json::<EpicErrorResp>()
                            .await
                            .ok()
                            .and_then(|e| e.error_code.or(e.error_message))
                            .unwrap_or_else(|| "unknown error".to_string());
                        errs.push(format!("C-EAS-V2 HTTP ({detail})"));
                    }
                    Err(e) => errs.push(format!("C-EAS-V2 err: {e}")),
                }
            }
            Err(e) => errs.push(format!("C-{e}")),
        }
    }

    let eos_tok = obtained.ok_or_else(|| {
        if current_ui_is_ru() {
            format!("Не удалось получить EOS токен: {}", errs.join(" | "))
        } else {
            format!("Failed to acquire EOS token: {}", errs.join(" | "))
        }
    })?;

    let expires_in = eos_tok.expires_in.unwrap_or(3500);
    let cached = CachedEosSession {
        account_id: session.account_id.clone(),
        access_token: eos_tok.access_token.clone(),
        expires_at: now + expires_in,
    };
    if let Ok(mut guard) = eos_session_lock().lock() {
        *guard = Some(cached);
    }

    Ok(eos_tok.access_token)
}

pub async fn resync_saved_epic_locker(language: &str) -> Result<EpicSyncResult, String> {
    let session = get_valid_epic_session().await?;
    let client = build_http_client()?;
    match fetch_and_map_athena_locker(
        &client,
        &session.access_token,
        &session.account_id,
        &session.display_name,
        language,
    )
    .await
    {
        Ok(res) => Ok(res),
        Err(err) if err.contains("HTTP 401") || err.contains("HTTP 403") => {
            invalidate_epic_session_cache();
            let fresh = get_valid_epic_session().await?;
            fetch_and_map_athena_locker(
                &client,
                &fresh.access_token,
                &fresh.account_id,
                &fresh.display_name,
                language,
            )
            .await
        }
        Err(err) => Err(err),
    }
}

async fn fetch_and_map_athena_locker(
    client: &reqwest::Client,
    access_token: &str,
    account_id: &str,
    display_name: &str,
    language: &str,
) -> Result<EpicSyncResult, String> {
    let ru = language.eq_ignore_ascii_case("ru");
    let athena_url =
        format!("{MCP_BASE_URL}/{account_id}/client/QueryProfile?profileId=athena&rvn=-1");
    let athena_resp = client
        .post(&athena_url)
        .bearer_auth(access_token)
        .json(&json!({}))
        .send()
        .await
        .map_err(|e| {
            if ru {
                format!("Ошибка запроса профиля Athena: {e}")
            } else {
                format!("Athena profile request failed: {e}")
            }
        })?;

    if !athena_resp.status().is_success() {
        let status = athena_resp.status();
        let body = athena_resp.text().await.unwrap_or_default();
        return Err(format!("Athena QueryProfile HTTP {status}: {body}"));
    }

    let env: McpEnvelope = athena_resp
        .json()
        .await
        .map_err(|e| format!("Failed to parse Athena profile JSON: {e}"))?;

    let allowed_prefixes = [
        "athenacharacter:",
        "athenabackpack:",
        "athenapickaxe:",
        "athenaitemwrap:",
        "athenaglider:",
        "athenadance:",
        "athenaskydivecontrail:",
        "cosmeticshoes:",
        "sparkssong:",
        "sparks_song:",
        "vehiclecosmetics_body:",
    ];

    let mut raw_owned_lower: HashSet<String> = HashSet::new();
    if let Some(changes) = env.profile_changes {
        for ch in changes {
            if let Some(prof) = ch.profile {
                if let Some(items) = prof.items {
                    for (_guid, item) in items {
                        if let Some(tid) = item.template_id {
                            let lc = tid.to_lowercase();
                            for pref in &allowed_prefixes {
                                if let Some(rest) = lc.strip_prefix(pref) {
                                    if !rest.is_empty() {
                                        raw_owned_lower.insert(rest.to_string());
                                    }
                                    break;
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    let mut vbucks_balance: i64 = 0;
    let cc_url =
        format!("{MCP_BASE_URL}/{account_id}/client/QueryProfile?profileId=common_core&rvn=-1");
    if let Ok(cc_resp) = client
        .post(&cc_url)
        .bearer_auth(access_token)
        .json(&json!({}))
        .send()
        .await
    {
        if cc_resp.status().is_success() {
            if let Ok(cc_env) = cc_resp.json::<McpEnvelope>().await {
                if let Some(changes) = cc_env.profile_changes {
                    for ch in changes {
                        if let Some(items) = ch.profile.and_then(|p| p.items) {
                            for (_guid, item) in items {
                                let tid = item.template_id.unwrap_or_default().to_lowercase();
                                if tid.starts_with("currency:mtx") {
                                    vbucks_balance += item.quantity.unwrap_or(0);
                                }
                            }
                        }
                    }
                }
            }
        }
    }

    let catalog = fetch_br_catalog_arc(language, false).await?;
    let mut canonical_map: HashMap<String, String> = HashMap::with_capacity(catalog.items.len());
    for c in &catalog.items {
        canonical_map.insert(c.id.to_lowercase(), c.id.clone());
    }

    let mut synced_locker_ids: Vec<String> = raw_owned_lower
        .into_iter()
        .map(|lc_id| canonical_map.get(&lc_id).cloned().unwrap_or(lc_id))
        .collect();
    synced_locker_ids.sort();
    synced_locker_ids.dedup();

    let synced_count = synced_locker_ids.len();
    let account = EpicAccountSummary {
        account_id: account_id.to_string(),
        display_name: display_name.to_string(),
        vbucks_balance,
        last_synced_at: Utc::now().timestamp(),
        synced_count,
    };

    let account_for_state = account.clone();
    let ids_for_state = synced_locker_ids.clone();
    let updated_state = storage::update_user_state(move |state| {
        let mut merged: HashSet<String> = state.locker_ids.drain(..).collect();
        for id in ids_for_state {
            merged.insert(id);
        }
        let mut merged_vec: Vec<String> = merged.into_iter().collect();
        merged_vec.sort();
        state.locker_ids = merged_vec;
        state.epic_account = Some(account_for_state);
    })?;

    Ok(EpicSyncResult {
        account,
        synced_locker_ids: updated_state.locker_ids,
    })
}

pub async fn logout_epic_account() -> Result<(), String> {
    if let Some(saved) = load_device_auth() {
        if let Ok(client) = build_http_client() {
            if let Ok(resp) = client
                .post(OAUTH_TOKEN_URL)
                .header("Authorization", format!("Basic {}", saved.basic_auth))
                .form(&[
                    ("grant_type", "device_auth"),
                    ("account_id", saved.account_id.as_str()),
                    ("device_id", saved.device_id.as_str()),
                    ("secret", saved.secret.as_str()),
                ])
                .send()
                .await
            {
                if let Ok(tok) = resp.json::<TokenResponse>().await {
                    let del_url = format!(
                        "https://account-public-service-prod.ol.epicgames.com/account/api/public/account/{}/deviceAuth/{}",
                        saved.account_id, saved.device_id
                    );
                    let _ = client.delete(&del_url).bearer_auth(&tok.access_token).send().await;
                }
            }
        }
    }

    invalidate_epic_session_cache();
    if let Ok(path) = epic_auth_file_path() {
        let _ = fs::remove_file(path);
    }

    let _ = storage::update_user_state(|state| {
        state.epic_account = None;
    });
    Ok(())
}

/// Returns an unauthenticated game-client credentials token for public endpoints like Fortnite Calendar.
pub async fn get_app_client_token() -> Result<String, String> {
    let now = Utc::now().timestamp();
    if let Ok(guard) = app_token_lock().lock() {
        if let Some((ref tok, exp)) = *guard {
            if exp - 120 > now {
                return Ok(tok.clone());
            }
        }
    }

    let client = build_http_client()?;
    let resp = client
        .post(OAUTH_TOKEN_URL)
        .header("Authorization", format!("Basic {SWITCH_BASIC}"))
        .form(&[("grant_type", "client_credentials")])
        .send()
        .await
        .map_err(|e| format!("Epic client auth failed: {e}"))?;

    if !resp.status().is_success() {
        return Err(format!("Epic client auth HTTP {}", resp.status()));
    }

    let tok: TokenResponse = resp.json().await.map_err(|e| e.to_string())?;
    let exp = now + tok.expires_in.unwrap_or(3600).min(3600);
    if let Ok(mut guard) = app_token_lock().lock() {
        *guard = Some((tok.access_token.clone(), exp));
    }
    Ok(tok.access_token)
}
