use std::collections::HashMap;
use std::fs;
use std::path::Path;
use std::time::Duration;

use serde::{Deserialize, Serialize};
use serde_json::json;

use crate::platform::current_platform;
use crate::safety::is_protected_path;
use crate::scanner::{entry_size_single_fs, metadata_modified_epoch, metadata_physical_size};

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PathChildPreview {
    pub name: String,
    pub is_dir: bool,
    pub size_bytes: u64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PathInspectionContext {
    pub platform: String,
    pub path: String,
    pub name: String,
    pub is_dir: bool,
    pub exists: bool,
    pub protected: bool,
    pub size_bytes: u64,
    pub file_count: u64,
    pub modified_at_epoch: u64,
    pub extension: Option<String>,
    pub top_children: Vec<PathChildPreview>,
    pub top_extensions: Vec<(String, usize)>,
    pub offline_hint: String,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiChatMessage {
    pub role: String, // "user" | "assistant"
    pub content: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AiConfig {
    pub base_url: String,
    pub api_key: String,
    pub model: String,
}

#[derive(Debug, Clone, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AskAiRequest {
    pub config: AiConfig,
    pub context: PathInspectionContext,
    pub messages: Vec<AiChatMessage>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AskAiResponse {
    pub reply: String,
    pub model: String,
}

fn format_bytes_human(bytes: u64) -> String {
    const UNITS: [&str; 5] = ["B", "KB", "MB", "GB", "TB"];
    let mut val = bytes as f64;
    let mut idx = 0usize;
    while val >= 1024.0 && idx < UNITS.len() - 1 {
        val /= 1024.0;
        idx += 1;
    }
    if idx == 0 {
        format!("{} B", bytes)
    } else {
        format!("{:.2} {}", val, UNITS[idx])
    }
}

fn build_offline_hint(path: &Path, protected: bool, is_dir: bool, ext: Option<&str>) -> String {
    if protected {
        return "该路径属于系统或用户关键根目录，强烈不建议删除（系统已锁定保护）。".to_string();
    }
    let s = path.to_string_lossy();
    let lower = s.to_lowercase();

    if lower.contains("/library/developer/xcode/deriveddata") {
        return "Xcode 编译缓存与索引目录，删除不影响源码，下次打开 Xcode 编译时会自动重建。".to_string();
    }
    if lower.contains("/library/developer/xcode/ios devicesupport") {
        return "Xcode 真机调试符号缓存。若只看日志或不再调试该 iOS 版本可放心删；再次真机断点调试会自动重新拉取。".to_string();
    }
    if lower.contains("/.gradle/caches") {
        return "Gradle 全局依赖缓存。删除不影响代码，下次构建需联网重新下载依赖。".to_string();
    }
    if lower.contains("/library/caches/") {
        return "macOS 应用缓存目录。通常可安全清理，但建议先退出对应应用；IDE 类缓存删后下次需重建索引。".to_string();
    }
    if lower.contains("/library/logs") || ext == Some("log") {
        return "应用运行日志文件。除非正在排查故障，否则通常可安全清理。".to_string();
    }
    if ext == Some("hprof") {
        return "JVM/Android Studio 内存溢出崩溃转储快照。若无需分析崩溃原因，可直接删除。".to_string();
    }
    if lower.ends_with("/target") && is_dir {
        return "很可能是 Rust/Cargo 或 Maven 编译输出目录（请核对同级是否有 Cargo.toml/pom.xml），删后可重新编译。".to_string();
    }
    if lower.ends_with("/node_modules") && is_dir {
        return "Node.js 项目依赖目录，删除后可通过 pnpm/npm/yarn install 恢复。".to_string();
    }
    if lower.contains(".avd") {
        return "Android 模拟器虚拟设备实例，删除会清空该模拟器内数据，后续可在 Android Studio 重建。".to_string();
    }
    if lower.contains("/documents/") || lower.contains("/desktop/") {
        return "位于个人文档/桌面目录下，可能包含业务源码或个人资料，删除前请务必在 Finder 核对内容。".to_string();
    }

    "未命中内置离线规则。建议配置 AI 模型（如 DeepSeek / OpenAI / Gemini / Ollama）结合目录结构进行深度分析。".to_string()
}

/// Inspects a path read-only (metadata & structure only; never reads file contents)
/// to provide safe, high-signal context for AI advice.
pub fn inspect_path_for_ai(raw_path: &str) -> Result<PathInspectionContext, String> {
    let path = Path::new(raw_path);
    let platform = current_platform().platform_name().to_string();
    let name = path
        .file_name()
        .map(|n| n.to_string_lossy().to_string())
        .unwrap_or_else(|| raw_path.to_string());
    let protected = is_protected_path(path);

    let meta = match fs::symlink_metadata(path) {
        Ok(m) => m,
        Err(_) => {
            return Ok(PathInspectionContext {
                platform,
                path: raw_path.to_string(),
                name,
                is_dir: false,
                exists: false,
                protected,
                size_bytes: 0,
                file_count: 0,
                modified_at_epoch: 0,
                extension: None,
                top_children: Vec::new(),
                top_extensions: Vec::new(),
                offline_hint: "该路径已不存在或无权限访问。".to_string(),
            });
        }
    };

    let is_dir = meta.is_dir();
    let modified_at_epoch = metadata_modified_epoch(&meta);
    let extension = if !is_dir {
        path.extension().map(|e| e.to_string_lossy().to_lowercase())
    } else {
        None
    };

    let (size_bytes, file_count) = if is_dir {
        entry_size_single_fs(path)
    } else {
        (metadata_physical_size(&meta), 1)
    };

    let mut top_children = Vec::new();
    let mut ext_counts: HashMap<String, usize> = HashMap::new();

    if is_dir {
        if let Ok(rd) = fs::read_dir(path) {
            let mut entries = Vec::new();
            for entry in rd.filter_map(|e| e.ok()).take(200) {
                let cpath = entry.path();
                let cname = entry.file_name().to_string_lossy().to_string();
                let cmeta = match fs::symlink_metadata(&cpath) {
                    Ok(m) => m,
                    Err(_) => continue,
                };
                let cis_dir = cmeta.is_dir();
                if !cis_dir {
                    if let Some(ext) = cpath.extension() {
                        let key = format!(".{}", ext.to_string_lossy().to_lowercase());
                        *ext_counts.entry(key).or_insert(0) += 1;
                    }
                } else if cname.ends_with(".xcarchive") || cname.ends_with(".app") || cname.ends_with(".avd") {
                    if let Some(ext) = cpath.extension() {
                        let key = format!(".{} (目录包)", ext.to_string_lossy().to_lowercase());
                        *ext_counts.entry(key).or_insert(0) += 1;
                    }
                }
                let csize = if cis_dir {
                    // Quick shallow estimate for prompt speed: only full-scan if <= 25 direct children
                    cmeta.len()
                } else {
                    metadata_physical_size(&cmeta)
                };
                entries.push((cpath, cname, cis_dir, csize));
            }

            // If small number of direct children, get accurate sizes for top preview
            if entries.len() <= 24 {
                for (cpath, cname, cis_dir, _) in entries {
                    let (sz, _) = if cis_dir {
                        entry_size_single_fs(&cpath)
                    } else {
                        fs::symlink_metadata(&cpath)
                            .map(|m| (metadata_physical_size(&m), 1))
                            .unwrap_or((0, 0))
                    };
                    top_children.push(PathChildPreview {
                        name: cname,
                        is_dir: cis_dir,
                        size_bytes: sz,
                    });
                }
            } else {
                for (_, cname, cis_dir, csize) in entries {
                    top_children.push(PathChildPreview {
                        name: cname,
                        is_dir: cis_dir,
                        size_bytes: csize,
                    });
                }
            }
            top_children.sort_by(|a, b| b.size_bytes.cmp(&a.size_bytes));
            top_children.truncate(15);
        }
    }

    let mut top_extensions: Vec<(String, usize)> = ext_counts.into_iter().collect();
    top_extensions.sort_by(|a, b| b.1.cmp(&a.1));
    top_extensions.truncate(10);

    let offline_hint = build_offline_hint(path, protected, is_dir, extension.as_deref());

    Ok(PathInspectionContext {
        platform,
        path: raw_path.to_string(),
        name,
        is_dir,
        exists: true,
        protected,
        size_bytes,
        file_count,
        modified_at_epoch,
        extension,
        top_children,
        top_extensions,
        offline_hint,
    })
}

fn build_system_prompt(ctx: &PathInspectionContext) -> String {
    let mut children_desc = String::new();
    if !ctx.top_children.is_empty() {
        for c in &ctx.top_children {
            let kind = if c.is_dir { "目录" } else { "文件" };
            children_desc.push_str(&format!(
                "  - [{}] {} ({})\n",
                kind,
                c.name,
                format_bytes_human(c.size_bytes)
            ));
        }
    } else {
        children_desc.push_str("  （无子项或单文件）\n");
    }

    let ext_desc = if ctx.top_extensions.is_empty() {
        "无".to_string()
    } else {
        ctx.top_extensions
            .iter()
            .map(|(k, v)| format!("{} ({}个)", k, v))
            .collect::<Vec<_>>()
            .join("、")
    };

    format!(
        "你是 DiskSweep 内置的跨平台磁盘清理专家顾问。用户正在评估电脑上的某个目录或文件是否可以删除。\n\
请严格基于以下真实采集的只读元数据回答，用简洁、清晰、负责任的中文给出结论；如果不确定是否为个人重要数据，务必明确提醒用户先在文件管理器核查，切勿盲目鼓励删除。\n\n\
【当前路径体检元数据】\n\
- 操作系统：{}\n\
- 完整路径：{}\n\
- 类型：{}\n\
- 物理占用：{}（约 {} 个文件）\n\
- 系统关键路径保护：{}\n\
- 常见子项扩展名：{}\n\
- 主要子项预览：\n{}\n\
【首次诊断输出结构建议】\n\
1. **这是什么**：用通俗语言说明该文件/目录的来源与作用。\n\
2. **能不能删**：明确给出结论（✅ 可放心删 / ⚠️ 谨慎按需删 / 🚫 不建议删）。\n\
3. **删除影响**：说明删除后是否会自动重建、是否影响登录/配置/源码/调试。\n\
4. **操作建议**：推荐移到废纸篓、彻底删除，还是只清理其中某子目录。\n\
如果用户是在继续追问具体场景，请直接针对追问给出精准答复，不必重复完整模板。",
        ctx.platform,
        ctx.path,
        if ctx.is_dir { "目录" } else { "文件" },
        format_bytes_human(ctx.size_bytes),
        ctx.file_count,
        if ctx.protected { "是（禁止直接删除）" } else { "否" },
        ext_desc,
        children_desc
    )
}

pub async fn ask_ai_about_path(req: AskAiRequest) -> Result<AskAiResponse, String> {
    let base = req.config.base_url.trim().trim_end_matches('/');
    if base.is_empty() {
        return Err("请先在 AI 设置中填写 API Base URL".to_string());
    }
    let model = req.config.model.trim();
    if model.is_empty() {
        return Err("请先在 AI 设置中填写模型名称".to_string());
    }

    let endpoint = if base.ends_with("/chat/completions") {
        base.to_string()
    } else {
        format!("{}/chat/completions", base)
    };

    let system_prompt = build_system_prompt(&req.context);
    let mut payload_messages = vec![json!({
        "role": "system",
        "content": system_prompt
    })];

    for msg in &req.messages {
        let role = if msg.role == "assistant" { "assistant" } else { "user" };
        payload_messages.push(json!({
            "role": role,
            "content": msg.content
        }));
    }

    let client = reqwest::Client::builder()
        .timeout(Duration::from_secs(60))
        .build()
        .map_err(|e| format!("初始化 HTTP 客户端失败: {}", e))?;

    let mut builder = client
        .post(&endpoint)
        .header("Content-Type", "application/json")
        .json(&json!({
            "model": model,
            "messages": payload_messages,
            "temperature": 0.3
        }));

    let api_key = req.config.api_key.trim();
    if !api_key.is_empty() {
        builder = builder.header("Authorization", format!("Bearer {}", api_key));
    }

    let resp = builder
        .send()
        .await
        .map_err(|e| format!("请求 AI 接口失败（请检查网络与 Base URL）: {}", e))?;

    let status = resp.status();
    let body_text = resp
        .text()
        .await
        .map_err(|e| format!("读取 AI 响应失败: {}", e))?;

    if !status.is_success() {
        let snippet: String = body_text.chars().take(300).collect();
        return Err(format!("AI 接口返回 HTTP {}: {}", status.as_u16(), snippet));
    }

    let parsed: serde_json::Value =
        serde_json::from_str(&body_text).map_err(|e| format!("解析 AI 返回 JSON 失败: {}", e))?;

    let reply = parsed
        .pointer("/choices/0/message/content")
        .and_then(|v| v.as_str())
        .map(|s| s.trim().to_string())
        .filter(|s| !s.is_empty())
        .ok_or_else(|| "AI 返回内容为空，请检查模型配置是否兼容 OpenAI Chat Completions 格式".to_string())?;

    let used_model = parsed
        .get("model")
        .and_then(|v| v.as_str())
        .unwrap_or(model)
        .to_string();

    Ok(AskAiResponse {
        reply,
        model: used_model,
    })
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn offline_hint_recognizes_common_paths() {
        let hint = build_offline_hint(
            Path::new("/Users/test/Library/Developer/Xcode/DerivedData/Foo"),
            false,
            true,
            None,
        );
        assert!(hint.contains("Xcode"));

        let protected_hint = build_offline_hint(Path::new("/System"), true, true, None);
        assert!(protected_hint.contains("不建议删除"));
    }

    #[test]
    fn inspect_path_handles_real_dir() {
        let tmp = std::env::temp_dir();
        let ctx = inspect_path_for_ai(&tmp.to_string_lossy()).unwrap();
        assert!(ctx.exists);
        assert!(ctx.is_dir);
    }
}
