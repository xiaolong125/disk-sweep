import { Activity, Bot, Cpu, FolderOpen, RefreshCw, Trash2 } from "lucide-react";
import type { PendingCleanTarget } from "../components/ConfirmCleanModal";
import type { RecentGrowthReport } from "../types";
import { formatBytes, formatDuration, formatEpochTime, shortenHomePath } from "../utils/format";

interface RecentGrowthViewProps {
  report: RecentGrowthReport | null;
  loading: boolean;
  hours: number;
  minSizeMb: number;
  homeDir?: string;
  onChangeHours: (hours: number) => void;
  onChangeMinSizeMb: (mb: number) => void;
  onScan: () => void;
  onReveal: (path: string) => void;
  onAskAi: (path: string) => void;
  onRequestClean: (targets: PendingCleanTarget[]) => void;
}

const HOUR_OPTIONS = [
  { label: "最近 6 小时", value: 6 },
  { label: "最近 24 小时", value: 24 },
  { label: "最近 7 天", value: 24 * 7 },
  { label: "最近 30 天", value: 24 * 30 },
];

const SIZE_OPTIONS = [
  { label: "≥ 50 MB", value: 50 },
  { label: "≥ 100 MB", value: 100 },
  { label: "≥ 500 MB", value: 500 },
];

export function RecentGrowthView({
  report,
  loading,
  hours,
  minSizeMb,
  homeDir,
  onChangeHours,
  onChangeMinSizeMb,
  onScan,
  onReveal,
  onAskAi,
  onRequestClean,
}: RecentGrowthViewProps) {
  return (
    <div className="space-y-4 pb-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <Activity className="w-5 h-5 text-rose-500" />
            近期空间暴涨追踪
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            快速定位「刚刚清理完为什么空间又满了」——同时聚合近期大文件与 Swap 交换文件增长
          </p>
        </div>

        <button
          onClick={onScan}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-rose-600 hover:bg-rose-500 text-white disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          {loading ? "追踪中..." : "开始追踪"}
        </button>
      </div>

      {/* Filter Pills */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21] px-4 py-3">
        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-500 mr-1">时间范围：</span>
          {HOUR_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => onChangeHours(opt.value)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                hours === opt.value
                  ? "bg-slate-900 dark:bg-rose-500 text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <div className="flex flex-wrap items-center gap-1.5">
          <span className="text-xs text-slate-500 mr-1">文件阈值：</span>
          {SIZE_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              onClick={() => onChangeMinSizeMb(opt.value)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                minSizeMb === opt.value
                  ? "bg-slate-900 dark:bg-rose-500 text-white"
                  : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700"
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {loading && !report ? (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21] p-14 flex flex-col items-center justify-center gap-3 text-slate-500">
          <RefreshCw className="w-6 h-6 animate-spin text-rose-500" />
          <p className="text-sm">正在扫描近期修改的大文件与系统 Swap 变化...</p>
        </div>
      ) : report ? (
        <div className="space-y-4">
          {/* Summary Banner */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21] p-4">
              <div className="text-xs text-slate-500 dark:text-slate-400">
                主目录近期新增/修改大文件合计
              </div>
              <div className="text-2xl font-bold text-slate-900 dark:text-slate-100 tabular-nums mt-1">
                {formatBytes(report.totalBytes)}
              </div>
              <div className="text-[11px] text-slate-400 mt-1">
                共 {report.files.length} 个大文件 · 耗时 {formatDuration(report.durationMs)}
              </div>
            </div>

            <div
              className={`rounded-xl border p-4 ${
                report.swapRecentBytes >= 2 * 1024 * 1024 * 1024
                  ? "border-amber-200 dark:border-amber-800/60 bg-amber-50/60 dark:bg-amber-950/25"
                  : "border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21]"
              }`}
            >
              <div className="text-xs text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                <Cpu className="w-3.5 h-3.5 text-amber-500" />
                同期系统虚拟内存 Swap 新增
              </div>
              <div className="text-2xl font-bold text-amber-600 dark:text-amber-400 tabular-nums mt-1">
                {formatBytes(report.swapRecentBytes)}
              </div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                {report.swapRecentFiles} 个 swapfile 在此时段内更新（重启 Mac 可回收）
              </div>
            </div>
          </div>

          {/* Top Growing Directories */}
          {report.topDirs.length > 0 && (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21] overflow-hidden">
              <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200">
                近期膨胀目录排行（按目录聚合）
              </div>
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {report.topDirs.map((dir) => (
                  <div
                    key={dir.path}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-mono font-medium text-slate-800 dark:text-slate-200 truncate">
                        {dir.name}
                      </div>
                      <div className="text-[11px] text-slate-400">
                        {dir.fileCount} 个大文件 · 最近更新 {formatEpochTime(dir.latestModifiedAtEpoch)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-bold text-rose-600 dark:text-rose-400 tabular-nums">
                        +{formatBytes(dir.totalBytes)}
                      </span>
                      <button
                        onClick={() => onAskAi(dir.path)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-indigo-600 dark:text-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
                        title="问 AI 这是什么、能不能删"
                      >
                        <Bot className="w-3 h-3" />
                        问 AI
                      </button>
                      <button
                        onClick={() => onReveal(dir.path)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="在 Finder 中显示"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Recent Large Files */}
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21] overflow-hidden">
            <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200">
              近期写入大文件明细（前 {report.files.length} 个）
            </div>
            {report.files.length === 0 ? (
              <div className="p-8 text-center text-xs text-slate-400">
                在所选时段内未发现达到阈值的大文件。
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {report.files.map((file) => (
                  <div
                    key={file.path}
                    className="px-4 py-2.5 flex items-center justify-between gap-3 text-xs hover:bg-slate-50/70 dark:hover:bg-slate-800/30"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="font-medium text-slate-800 dark:text-slate-200 truncate">
                        {file.name}
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 truncate">
                        {shortenHomePath(file.parentDir, homeDir)}
                      </div>
                    </div>
                    <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                      <span className="text-[11px] text-slate-400">
                        {formatEpochTime(file.modifiedAtEpoch)}
                      </span>
                      <span className="font-semibold text-slate-900 dark:text-slate-100 w-20 text-right">
                        {formatBytes(file.sizeBytes)}
                      </span>
                      <button
                        onClick={() => onAskAi(file.path)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium text-indigo-600 dark:text-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
                        title="问 AI 这是什么、能不能删"
                      >
                        <Bot className="w-3 h-3" />
                        问 AI
                      </button>
                      <button
                        onClick={() => onReveal(file.path)}
                        className="p-1.5 rounded-lg text-slate-400 hover:text-slate-800 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                        title="在 Finder 中显示"
                      >
                        <FolderOpen className="w-3.5 h-3.5" />
                      </button>
                      <button
                        onClick={() =>
                          onRequestClean([
                            {
                              name: file.name,
                              path: file.path,
                              sizeBytes: file.sizeBytes,
                            },
                          ])
                        }
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        title="清理此文件"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-14 text-center text-sm text-slate-500">
          选择时间范围和体积阈值后，点击「开始追踪」。
        </div>
      )}
    </div>
  );
}
