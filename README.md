# DiskSweep

跨平台、开发者友好的电脑磁盘清理工具。

- **v1（当前版本）**：深度适配 **macOS (APFS)**，解决真实痛点：
  - **单文件系统防穿透扫描（`st_dev`）**：自动跳过 `CoreDevice/DeviceFS` 等 FSKit 虚拟挂载，杜绝几十 GB 虚假占用与扫描卡死。
  - **APFS & 虚拟内存 Swap 诊断**：实时监控 `/System/Volumes/Data`、`/System/Volumes/VM/swapfile*` 膨胀与本地 Time Machine 快照。
  - **智能规则清理**：用户日志、JVM 崩溃堆转储（`*.hprof`）、工具超大归档日志、应用更新残留（VS Code `ShipIt`、飞书 `update`）、包管理器缓存（Homebrew / SwiftPM / pip / uv / npm）与下载目录旧安装包。
  - **开发者专项清理**：Xcode `DerivedData` / `iOS DeviceSupport` / `Archives`、Gradle 缓存、Android AVD 与 `system-images`、项目构建产物扫描（Rust `target/`、`node_modules/`、`build/`、`.gradle/`、`Pods/`），并内置成品包防误删检测（发现 `.xcarchive` / `ipa` / `apk` 时自动拆出 `DerivedData*` 并给出风险提示）。
  - **大文件与大文件夹快速查找**：单遍并发扫描直接定位超大文件（按类型/阈值/关键词筛选）与热点大目录（自动去重单层套壳父目录），支持批量清理、下钻透视与「问 AI」。
  - **空间全景透视**：多线程并发目录统计，支持逐层下钻、Finder 定位与单文件安全清理。
  - **近期空间暴涨追踪**：按 6h / 24h / 7d / 30d 排查近期新增大文件、膨胀目录聚合及同期 Swap 增长。
  - **AI 清理顾问（问 AI）**：所有文件与目录行均可一键「问 AI」；Rust 后端先只读采集路径结构元数据（不读取私密文件内容），结合 DeepSeek / OpenAI / Gemini / 本地 Ollama 或离线预判，回答「这是什么、能不能删、删了有什么影响」，并支持多轮追问。
  - **安全防护**：关键系统与用户根目录白名单锁定、默认优先「移到废纸篓」、清理前二次确认弹窗。
- **v2+（跨平台规划）**：基于 `src-tauri/src/platform/PlatformProvider` Trait 抽象，已预留 `windows.rs` 与 `linux.rs` 适配层，后续直接补齐各平台磁盘卷、交换文件与系统垃圾规则即可复用全部 UI 与核心扫描引擎。

## 开发与运行

```bash
git clone https://github.com/xiaolong125/disk-sweep.git
cd disk-sweep
pnpm install
pnpm tauri dev
```

打包 macOS `.app` / `.dmg`：

```bash
pnpm tauri build
```
