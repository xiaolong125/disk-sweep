import { RefreshCw, ShieldCheck, Sparkles } from "lucide-react";
import { CleanupList } from "../components/CleanupList";
import type { PendingCleanTarget } from "../components/ConfirmCleanModal";
import type { SmartScanReport } from "../types";
import { formatBytes, formatDuration } from "../utils/format";

interface SmartCleanViewProps {
  report: SmartScanReport | null;
  loading: boolean;
  homeDir?: string;
  onScan: () => void;
  onReveal: (path: string) => void;
  onAskAi: (path: string) => void;
  onRequestClean: (targets: PendingCleanTarget[]) => void;
}

export function SmartCleanView({
  report,
  loading,
  homeDir,
  onScan,
  onReveal,
  onAskAi,
  onRequestClean,
}: SmartCleanViewProps) {
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Sparkles className="w-5 h-5 text-sky-500" />
            智能扫描与安全清理
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            自动识别日志、崩溃堆转储、更新残留包、应用缓存与下载目录旧安装包
          </p>
        </div>
        <button
          onClick={onScan}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          {loading ? "正在扫描..." : report ? "重新扫描" : "开始智能扫描"}
        </button>
      </div>

      {report && (
        <div className="grid grid-cols-3 gap-3">
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21] p-3.5">
            <div className="text-[11px] text-slate-500 dark:text-slate-400">共发现可清理</div>
            <div className="text-lg font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-0.5">
              {formatBytes(report.totalBytes)}
            </div>
            <div className="text-[11px] text-slate-400 mt-0.5">
              {report.items.length} 项 · 耗时 {formatDuration(report.durationMs)}
            </div>
          </div>
          <div className="rounded-xl border border-emerald-200/70 dark:border-emerald-800/60 bg-emerald-50/50 dark:bg-emerald-950/20 p-3.5">
            <div className="text-[11px] text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
              <ShieldCheck className="w-3.5 h-3.5" />
              高安全推荐清理
            </div>
            <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
              {formatBytes(report.safeBytes)}
            </div>
            <div className="text-[11px] text-emerald-700/70 dark:text-emerald-300/70 mt-0.5">
              不影响代码与个人数据
            </div>
          </div>
          <div className="rounded-xl border border-amber-200/70 dark:border-amber-800/60 bg-amber-50/50 dark:bg-amber-950/20 p-3.5">
            <div className="text-[11px] text-amber-700 dark:text-amber-300">按需确认项</div>
            <div className="text-lg font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-0.5">
              {formatBytes(report.cautionBytes)}
            </div>
            <div className="text-[11px] text-amber-700/70 dark:text-amber-300/70 mt-0.5">
              IDE 索引缓存、安装包等（默认不勾选）
            </div>
          </div>
        </div>
      )}

      {loading && !report ? (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21] p-14 flex flex-col items-center justify-center gap-3 text-slate-500">
          <RefreshCw className="w-6 h-6 animate-spin text-sky-500" />
          <p className="text-sm">正在多线程并发扫描 macOS 缓存与残留规则...</p>
        </div>
      ) : report ? (
        <CleanupList
          key={`smart-${report.durationMs}-${report.items.length}`}
          items={report.items}
          homeDir={homeDir}
          emptyText="太棒了！当前未发现明显可清理的系统缓存或日志垃圾。"
          onReveal={onReveal}
          onAskAi={onAskAi}
          onRequestClean={onRequestClean}
        />
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-14 text-center space-y-3">
          <p className="text-sm text-slate-500 dark:text-slate-400">
            点击右上角「开始智能扫描」，仅做只读分析，不会自动删除任何文件。
          </p>
        </div>
      )}
    </div>
  );
}
