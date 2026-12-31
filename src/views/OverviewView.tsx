import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Cpu,
  FileSearch,
  FolderTree,
  HardDrive,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Wrench,
} from "lucide-react";
import type { DiskOverview, NavTab } from "../types";
import { formatBytes } from "../utils/format";

interface OverviewViewProps {
  overview: DiskOverview | null;
  loading: boolean;
  onRefresh: () => void;
  onNavigate: (tab: NavTab) => void;
}

export function OverviewView({
  overview,
  loading,
  onRefresh,
  onNavigate,
}: OverviewViewProps) {
  if (!overview) {
    return (
      <div className="flex flex-col items-center justify-center h-80 gap-3 text-slate-500">
        <RefreshCw className={`w-6 h-6 ${loading ? "animate-spin text-sky-500" : ""}`} />
        <p className="text-sm">正在读取磁盘与 APFS 卷诊断信息...</p>
      </div>
    );
  }

  const pv = overview.primaryVolume;
  const isCritical = pv.availableBytes < 15 * 1024 * 1024 * 1024 || pv.usagePercent > 92;
  const isWarning = !isCritical && (pv.availableBytes < 35 * 1024 * 1024 * 1024 || pv.usagePercent > 82);

  const barColor = isCritical
    ? "bg-rose-500"
    : isWarning
    ? "bg-amber-500"
    : "bg-sky-500";

  return (
    <div className="space-y-5 pb-10">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100">
            磁盘健康与 APFS 诊断
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            当前平台：{overview.platform}（v1 原生适配 APFS 单文件系统防穿透扫描）
          </p>
        </div>
        <button
          onClick={onRefresh}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/70 disabled:opacity-50"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
          刷新状态
        </button>
      </div>

      {/* Primary Volume Hero Card */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21] p-5 shadow-xs space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-sky-50 dark:bg-sky-950/50 border border-sky-200/70 dark:border-sky-800/60 flex items-center justify-center">
              <HardDrive className="w-5 h-5 text-sky-600 dark:text-sky-400" />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                {pv.name}
              </div>
              <div className="text-xs text-slate-500 dark:text-slate-400 font-mono">
                {pv.mountPoint} · {pv.filesystem}
              </div>
            </div>
          </div>

          <div className="flex items-baseline gap-6 tabular-nums">
            <div className="text-right">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">剩余可用</div>
              <div
                className={`text-2xl font-bold ${
                  isCritical
                    ? "text-rose-600 dark:text-rose-400"
                    : isWarning
                    ? "text-amber-600 dark:text-amber-400"
                    : "text-emerald-600 dark:text-emerald-400"
                }`}
              >
                {formatBytes(pv.availableBytes)}
              </div>
            </div>
            <div className="text-right">
              <div className="text-[11px] text-slate-500 dark:text-slate-400">总容量</div>
              <div className="text-lg font-semibold text-slate-800 dark:text-slate-200">
                {formatBytes(pv.totalBytes)}
              </div>
            </div>
          </div>
        </div>

        <div className="space-y-1.5">
          <div className="h-3 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden flex">
            <div
              className={`h-full ${barColor} transition-all duration-500`}
              style={{ width: `${Math.min(100, Math.max(2, pv.usagePercent))}%` }}
            />
          </div>
          <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 tabular-nums">
            <span>数据卷已用 {formatBytes(pv.usedBytes)}</span>
            <span>整体占用率 {pv.usagePercent.toFixed(1)}%</span>
          </div>
        </div>
      </div>

      {/* Swap & Snapshot Diagnostics */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div
          className={`rounded-2xl border p-4 space-y-2.5 ${
            overview.swap.isElevated
              ? "bg-amber-50/70 dark:bg-amber-950/25 border-amber-200 dark:border-amber-800/60"
              : "bg-white dark:bg-[#171a21] border-slate-200/80 dark:border-slate-800"
          }`}
        >
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Cpu
                className={`w-4 h-4 ${
                  overview.swap.isElevated ? "text-amber-600 dark:text-amber-400" : "text-slate-500"
                }`}
              />
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                虚拟内存交换文件 (VM Swap)
              </span>
            </div>
            <span className="text-base font-bold tabular-nums text-slate-900 dark:text-slate-100">
              {formatBytes(overview.swap.totalBytes)}
            </span>
          </div>
          <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
            {overview.swap.recommendation}
          </p>
          <div className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
            共 {overview.swap.fileCount} 个 swapfile · 近 24 小时新写入{" "}
            <strong className="text-slate-700 dark:text-slate-200">
              {formatBytes(overview.swap.recent24hBytes)}
            </strong>
          </div>
        </div>

        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21] p-4 space-y-2.5">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <ShieldCheck className="w-4 h-4 text-emerald-500" />
              <span className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                APFS 快照与虚拟挂载防护
              </span>
            </div>
            <span className="text-xs font-medium text-slate-500 dark:text-slate-400">
              {overview.localSnapshots.length} 个快照
            </span>
          </div>
          {overview.localSnapshots.length > 0 ? (
            <div className="text-xs text-amber-700 dark:text-amber-300 space-y-1">
              <div>检测到本地 Time Machine 快照，可能占用隐藏空间：</div>
              <div className="font-mono text-[11px] truncate">
                {overview.localSnapshots.slice(0, 3).join(", ")}
              </div>
            </div>
          ) : (
            <p className="text-xs text-slate-600 dark:text-slate-300">
              当前无隐藏的本地 Time Machine 快照占用。
            </p>
          )}
          {overview.ignoredVirtualMounts.length > 0 && (
            <div className="flex items-start gap-1.5 text-[11px] text-sky-700 dark:text-sky-300 bg-sky-50/70 dark:bg-sky-950/30 rounded-lg px-2.5 py-1.5">
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" />
              <span>
                已自动隔离 {overview.ignoredVirtualMounts.length} 个虚拟挂载（如{" "}
                <code className="font-mono">CoreDevice/DeviceFS</code>），防止虚假容量误报和扫描卡死。
              </span>
            </div>
          )}
        </div>
      </div>

      {/* Quick Action Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
        {[
          {
            tab: "smart" as NavTab,
            title: "一键智能清理",
            desc: "日志、崩溃堆转储、应用缓存、更新残留与安装包",
            icon: Sparkles,
            color: "text-sky-600 dark:text-sky-400 bg-sky-50 dark:bg-sky-950/40",
          },
          {
            tab: "dev" as NavTab,
            title: "开发者专项",
            desc: "Xcode、Gradle、Rust target、build、模拟器镜像",
            icon: Wrench,
            color: "text-violet-600 dark:text-violet-400 bg-violet-50 dark:bg-violet-950/40",
          },
          {
            tab: "large" as NavTab,
            title: "大文件查找",
            desc: "快速揪出超大文件与热点大文件夹，一键定位或清理",
            icon: FileSearch,
            color: "text-amber-600 dark:text-amber-400 bg-amber-50 dark:bg-amber-950/40",
          },
          {
            tab: "explorer" as NavTab,
            title: "空间全景透视",
            desc: "多线程单文件系统目录排行，逐层下钻定位大户",
            icon: FolderTree,
            color: "text-emerald-600 dark:text-emerald-400 bg-emerald-50 dark:bg-emerald-950/40",
          },
          {
            tab: "recent" as NavTab,
            title: "近期暴涨追踪",
            desc: "排查过去 6h/24h/7d 究竟是谁吃掉了磁盘空间",
            icon: Activity,
            color: "text-rose-600 dark:text-rose-400 bg-rose-50 dark:bg-rose-950/40",
          },
        ].map((card) => {
          const Icon = card.icon;
          return (
            <button
              key={card.tab}
              onClick={() => onNavigate(card.tab)}
              className="group text-left rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21] p-4 hover:border-sky-400/70 dark:hover:border-sky-500/60 hover:shadow-sm transition-all flex flex-col justify-between gap-3"
            >
              <div className="flex items-center justify-between">
                <div className={`w-9 h-9 rounded-xl flex items-center justify-center ${card.color}`}>
                  <Icon className="w-4 h-4" />
                </div>
                <ArrowRight className="w-4 h-4 text-slate-300 group-hover:text-sky-500 group-hover:translate-x-0.5 transition-all" />
              </div>
              <div>
                <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                  {card.title}
                </div>
                <div className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                  {card.desc}
                </div>
              </div>
            </button>
          );
        })}
      </div>

      {/* APFS Volume Breakdown */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21] overflow-hidden">
        <div className="px-4 py-3 border-b border-slate-100 dark:border-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-200">
          APFS 卷分布明细
        </div>
        <div className="divide-y divide-slate-100 dark:divide-slate-800/80">
          {overview.volumes.map((v) => (
            <div
              key={`${v.filesystem}-${v.mountPoint}`}
              className="px-4 py-2.5 flex items-center justify-between gap-4 text-xs"
            >
              <div className="min-w-0">
                <div className="font-medium text-slate-800 dark:text-slate-200">{v.name}</div>
                <div className="text-[11px] font-mono text-slate-400 truncate">
                  {v.mountPoint} ({v.filesystem})
                </div>
              </div>
              <div className="text-right tabular-nums shrink-0">
                <div className="font-semibold text-slate-800 dark:text-slate-200">
                  已用 {formatBytes(v.usedBytes)}
                </div>
                <div className="text-[11px] text-slate-400">
                  可用 {formatBytes(v.availableBytes)}
                </div>
              </div>
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
