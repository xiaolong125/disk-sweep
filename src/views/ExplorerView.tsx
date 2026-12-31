import {
  ArrowLeft,
  Bot,
  ChevronRight,
  Eye,
  EyeOff,
  File,
  Folder,
  FolderOpen,
  FolderSearch,
  Lock,
  RefreshCw,
  Trash2,
} from "lucide-react";
import type { PendingCleanTarget } from "../components/ConfirmCleanModal";
import type { ExplorerReport } from "../types";
import { formatBytes, formatDuration, shortenHomePath } from "../utils/format";

interface ExplorerViewProps {
  report: ExplorerReport | null;
  loading: boolean;
  includeHidden: boolean;
  homeDir?: string;
  onToggleHidden: () => void;
  onOpenPath: (path?: string) => void;
  onPickFolder: () => void;
  onReveal: (path: string) => void;
  onAskAi: (path: string) => void;
  onRequestClean: (targets: PendingCleanTarget[]) => void;
}

export function ExplorerView({
  report,
  loading,
  includeHidden,
  homeDir,
  onToggleHidden,
  onOpenPath,
  onPickFolder,
  onReveal,
  onAskAi,
  onRequestClean,
}: ExplorerViewProps) {
  const maxBytes = report?.entries[0]?.sizeBytes || 1;

  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            空间全景透视
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            多线程单文件系统扫描，点击任意文件夹即可逐层下钻定位空间大户
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onToggleHidden}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60"
          >
            {includeHidden ? <Eye className="w-3.5 h-3.5" /> : <EyeOff className="w-3.5 h-3.5" />}
            {includeHidden ? "含隐藏目录" : "隐藏点文件"}
          </button>
          <button
            onClick={onPickFolder}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60"
          >
            <FolderSearch className="w-3.5 h-3.5" />
            选择目录
          </button>
          <button
            onClick={() => onOpenPath(report?.currentPath)}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-semibold bg-emerald-600 hover:bg-emerald-500 text-white disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "扫描中..." : "刷新"}
          </button>
        </div>
      </div>

      {/* Path & Breadcrumb Bar */}
      {report && (
        <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21] px-3.5 py-2.5 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2 min-w-0">
            <button
              disabled={!report.parentPath || loading}
              onClick={() => report.parentPath && onOpenPath(report.parentPath)}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-30"
              title="返回上一级"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
            <span className="text-xs font-mono text-slate-700 dark:text-slate-200 truncate">
              {shortenHomePath(report.currentPath, homeDir)}
            </span>
          </div>
          <div className="text-xs text-slate-500 dark:text-slate-400 tabular-nums shrink-0">
            当前合计 <strong className="text-slate-900 dark:text-slate-100">{formatBytes(report.totalBytes)}</strong> ·{" "}
            {formatDuration(report.durationMs)}
          </div>
        </div>
      )}

      {/* Entries */}
      {loading && !report ? (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21] p-14 flex flex-col items-center justify-center gap-3 text-slate-500">
          <RefreshCw className="w-6 h-6 animate-spin text-emerald-500" />
          <p className="text-sm">正在多线程统计目录占用（已自动跳过虚拟文件系统）...</p>
        </div>
      ) : report ? (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21] divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden shadow-xs">
          {report.entries.map((entry) => {
            const pctOfMax = Math.max(2, (entry.sizeBytes / maxBytes) * 100);
            const pctOfTotal =
              report.totalBytes > 0 ? (entry.sizeBytes / report.totalBytes) * 100 : 0;

            return (
              <div
                key={entry.path}
                onClick={() => entry.isDir && !loading && onOpenPath(entry.path)}
                className={`px-4 py-3 flex items-center gap-3 transition-colors ${
                  entry.isDir
                    ? "cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/40"
                    : "hover:bg-slate-50/50 dark:hover:bg-slate-800/20"
                }`}
              >
                <div className="shrink-0">
                  {entry.isDir ? (
                    <Folder className="w-4 h-4 text-sky-500" />
                  ) : (
                    <File className="w-4 h-4 text-slate-400" />
                  )}
                </div>

                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <span className="text-sm font-medium text-slate-900 dark:text-slate-100 truncate">
                        {entry.name}
                      </span>
                      {entry.protected && (
                        <span
                          title="关键系统/用户目录已受保护，禁止在此直接删除"
                          className="text-slate-400"
                        >
                          <Lock className="w-3 h-3" />
                        </span>
                      )}
                    </div>
                    <div className="flex items-center gap-3 shrink-0 tabular-nums">
                      <span className="text-[11px] text-slate-400">
                        {pctOfTotal >= 0.1 ? `${pctOfTotal.toFixed(1)}%` : "<0.1%"}
                      </span>
                      <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 w-20 text-right">
                        {formatBytes(entry.sizeBytes)}
                      </span>
                    </div>
                  </div>
                  <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className={`h-full rounded-full ${
                        entry.isDir ? "bg-sky-500/80" : "bg-emerald-500/80"
                      }`}
                      style={{ width: `${pctOfMax}%` }}
                    />
                  </div>
                </div>

                <div
                  className="shrink-0 flex items-center gap-1"
                  onClick={(e) => e.stopPropagation()}
                >
                  <button
                    onClick={() => onAskAi(entry.path)}
                    title="问 AI 这是什么、能不能删"
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-indigo-600 dark:text-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
                  >
                    <Bot className="w-3 h-3" />
                    问 AI
                  </button>
                  <button
                    onClick={() => onReveal(entry.path)}
                    title="在 Finder 中显示"
                    className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <FolderOpen className="w-3.5 h-3.5" />
                  </button>
                  <button
                    disabled={entry.protected}
                    onClick={() =>
                      onRequestClean([
                        {
                          name: entry.name,
                          path: entry.path,
                          sizeBytes: entry.sizeBytes,
                        },
                      ])
                    }
                    title={entry.protected ? "受保护目录不可直接删除" : "清理此项"}
                    className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-25 disabled:cursor-not-allowed"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                  {entry.isDir && <ChevronRight className="w-4 h-4 text-slate-300" />}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-14 text-center text-sm text-slate-500">
          点击右上角「刷新」或「选择目录」开始分析空间分布。
        </div>
      )}
    </div>
  );
}
