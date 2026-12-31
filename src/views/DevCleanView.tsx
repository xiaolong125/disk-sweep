import { AlertTriangle, FolderPlus, RefreshCw, Wrench } from "lucide-react";
import { CleanupList } from "../components/CleanupList";
import type { PendingCleanTarget } from "../components/ConfirmCleanModal";
import type { DevScanReport } from "../types";
import { formatBytes, formatDuration, shortenHomePath } from "../utils/format";

interface DevCleanViewProps {
  report: DevScanReport | null;
  loading: boolean;
  homeDir?: string;
  customRoots: string[];
  onAddRoot: () => void;
  onScan: () => void;
  onReveal: (path: string) => void;
  onAskAi: (path: string) => void;
  onRequestClean: (targets: PendingCleanTarget[]) => void;
}

export function DevCleanView({
  report,
  loading,
  homeDir,
  customRoots,
  onAddRoot,
  onScan,
  onReveal,
  onAskAi,
  onRequestClean,
}: DevCleanViewProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Wrench className="w-5 h-5 text-violet-500" />
            开发者专项清理
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            精准识别 Xcode、Gradle、Android 模拟器以及工作区内的 Rust target / build / node_modules
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onAddRoot}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60"
          >
            <FolderPlus className="w-3.5 h-3.5" />
            添加项目目录
          </button>
          <button
            onClick={onScan}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-violet-600 hover:bg-violet-500 text-white disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "深度扫描中..." : report ? "重新扫描" : "扫描开发产物"}
          </button>
        </div>
      </div>

      {customRoots.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400">
          <span>额外扫描目录：</span>
          {customRoots.map((r) => (
            <span
              key={r}
              className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 font-mono text-[11px]"
            >
              {shortenHomePath(r, homeDir)}
            </span>
          ))}
        </div>
      )}

      {report && (report.runningEmulators.length > 0 || report.unavailableSimulators.length > 0) && (
        <div className="rounded-xl border border-amber-200 dark:border-amber-800/60 bg-amber-50/70 dark:bg-amber-950/25 p-3.5 space-y-1.5 text-xs text-amber-800 dark:text-amber-300">
          {report.runningEmulators.length > 0 && (
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                检测到正在运行的模拟器进程（{report.runningEmulators.length} 个），清理对应 AVD 前请先关闭模拟器。
              </span>
            </div>
          )}
          {report.unavailableSimulators.length > 0 && (
            <div className="flex items-start gap-2">
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
              <span>
                检测到 {report.unavailableSimulators.length} 个不可用的旧 iOS 模拟器运行时记录，可在终端执行{" "}
                <code className="font-mono px-1 rounded bg-amber-200/50 dark:bg-amber-900/50">
                  xcrun simctl delete unavailable
                </code>{" "}
                清理。
              </span>
            </div>
          )}
        </div>
      )}

      {report && (
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21] px-4 py-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="text-slate-600 dark:text-slate-300">
            发现 <strong className="text-slate-900 dark:text-slate-100">{report.items.length}</strong> 项开发构建产物，总计{" "}
            <strong className="text-violet-600 dark:text-violet-400 tabular-nums">
              {formatBytes(report.totalBytes)}
            </strong>
          </div>
          <div className="text-slate-400 tabular-nums">
            已扫描 {report.scannedRoots.length} 个代码根目录 · 耗时 {formatDuration(report.durationMs)}
          </div>
        </div>
      )}

      {loading && !report ? (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21] p-14 flex flex-col items-center justify-center gap-3 text-slate-500">
          <RefreshCw className="w-6 h-6 animate-spin text-violet-500" />
          <p className="text-sm">正在扫描 Xcode、Android SDK 及本地项目构建产物...</p>
        </div>
      ) : report ? (
        <CleanupList
          key={`dev-${report.durationMs}-${report.items.length}`}
          items={report.items}
          homeDir={homeDir}
          emptyText="未扫描到大于 50 MB 的开发缓存或构建产物。"
          onReveal={onReveal}
          onAskAi={onAskAi}
          onRequestClean={onRequestClean}
        />
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-14 text-center text-sm text-slate-500 dark:text-slate-400">
          点击「扫描开发产物」，自动识别可重建的编译缓存，并对含 `.xcarchive` / `ipa` 成品包的目录发出安全提醒。
        </div>
      )}
    </div>
  );
}
