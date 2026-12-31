import { useMemo, useState } from "react";
import {
  Bot,
  CheckSquare,
  File,
  FileSearch,
  Folder,
  FolderOpen,
  FolderSearch,
  RefreshCw,
  Search,
  Square,
  Trash2,
} from "lucide-react";
import type { PendingCleanTarget } from "../components/ConfirmCleanModal";
import type { LargeItemsReport } from "../types";
import { formatBytes, formatDuration, formatEpochTime, shortenHomePath } from "../utils/format";

interface LargeFilesViewProps {
  report: LargeItemsReport | null;
  loading: boolean;
  minSizeMb: number;
  rootPath?: string;
  homeDir?: string;
  onChangeMinSizeMb: (mb: number) => void;
  onPickRoot: () => void;
  onResetRoot: () => void;
  onScan: () => void;
  onReveal: (path: string) => void;
  onAskAi: (path: string) => void;
  onOpenInExplorer: (path: string) => void;
  onRequestClean: (targets: PendingCleanTarget[]) => void;
}

const THRESHOLD_OPTIONS = [
  { label: "≥ 100 MB", value: 100 },
  { label: "≥ 250 MB", value: 250 },
  { label: "≥ 500 MB", value: 500 },
  { label: "≥ 1 GB", value: 1024 },
];

export function LargeFilesView({
  report,
  loading,
  minSizeMb,
  rootPath,
  homeDir,
  onChangeMinSizeMb,
  onPickRoot,
  onResetRoot,
  onScan,
  onReveal,
  onAskAi,
  onOpenInExplorer,
  onRequestClean,
}: LargeFilesViewProps) {
  const [subTab, setSubTab] = useState<"dirs" | "files">("dirs");
  const [activeCategory, setActiveCategory] = useState<string>("全部");
  const [query, setQuery] = useState("");
  const [selectedPaths, setSelectedPaths] = useState<Set<string>>(() => new Set());

  const fileCategories = useMemo(() => {
    if (!report) return ["全部"];
    const cats = Array.from(new Set(report.largeFiles.map((f) => f.fileCategory)));
    return ["全部", ...cats];
  }, [report]);

  const filteredFiles = useMemo(() => {
    if (!report) return [];
    const q = query.trim().toLowerCase();
    return report.largeFiles.filter((f) => {
      if (activeCategory !== "全部" && f.fileCategory !== activeCategory) return false;
      if (!q) return true;
      return (
        f.name.toLowerCase().includes(q) ||
        f.path.toLowerCase().includes(q) ||
        f.fileCategory.toLowerCase().includes(q)
      );
    });
  }, [report, activeCategory, query]);

  const filteredDirs = useMemo(() => {
    if (!report) return [];
    const q = query.trim().toLowerCase();
    return report.largeDirs.filter((d) => {
      if (!q) return true;
      return d.name.toLowerCase().includes(q) || d.path.toLowerCase().includes(q);
    });
  }, [report, query]);

  const validMap = useMemo(() => {
    const map = new Map<string, PendingCleanTarget>();
    if (!report) return map;
    for (const f of report.largeFiles) {
      if (!f.protected) {
        map.set(f.path, { name: f.name, path: f.path, sizeBytes: f.sizeBytes });
      }
    }
    for (const d of report.largeDirs) {
      if (!d.protected) {
        map.set(d.path, { name: d.name, path: d.path, sizeBytes: d.sizeBytes });
      }
    }
    return map;
  }, [report]);

  const selectedTargets = useMemo(() => {
    const list: PendingCleanTarget[] = [];
    selectedPaths.forEach((p) => {
      const target = validMap.get(p);
      if (target) list.push(target);
    });
    return list;
  }, [selectedPaths, validMap]);

  const selectedTotalBytes = useMemo(
    () => selectedTargets.reduce((sum, t) => sum + t.sizeBytes, 0),
    [selectedTargets]
  );

  const toggleSelect = (path: string) => {
    setSelectedPaths((prev) => {
      const next = new Set(prev);
      if (next.has(path)) next.delete(path);
      else next.add(path);
      return next;
    });
  };

  const maxDirBytes = filteredDirs[0]?.sizeBytes || 1;
  const maxFileBytes = filteredFiles[0]?.sizeBytes || 1;

  return (
    <div className="space-y-4 pb-24">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-slate-100 flex items-center gap-2">
            <FileSearch className="w-5 h-5 text-amber-500" />
            大文件与大文件夹快速查找
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            单遍多线程扫描定位所有超大文件及热点大目录（自动去重套壳父目录，跳过虚拟挂载）
          </p>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={onPickRoot}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-700/60"
          >
            <FolderSearch className="w-3.5 h-3.5" />
            选择范围
          </button>
          <button
            onClick={onScan}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? "animate-spin" : ""}`} />
            {loading ? "扫描中..." : report ? "重新查找" : "开始查找"}
          </button>
        </div>
      </div>

      {/* Controls Bar */}
      <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21] px-4 py-3 space-y-2.5">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-1.5">
            <span className="text-xs text-slate-500 mr-1">体积阈值：</span>
            {THRESHOLD_OPTIONS.map((opt) => (
              <button
                key={opt.value}
                onClick={() => onChangeMinSizeMb(opt.value)}
                className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                  minSizeMb === opt.value
                    ? "bg-slate-900 dark:bg-amber-500 text-white"
                    : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/70 dark:hover:bg-slate-700"
                }`}
              >
                {opt.label}
              </button>
            ))}
          </div>

          <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
            <span className="font-mono truncate max-w-xs">
              范围：{shortenHomePath(rootPath || homeDir || "~", homeDir)}
            </span>
            {rootPath && rootPath !== homeDir && (
              <button
                onClick={onResetRoot}
                className="text-sky-600 dark:text-sky-400 hover:underline shrink-0"
              >
                恢复主目录
              </button>
            )}
          </div>
        </div>

        {report && (
          <div className="flex flex-wrap items-center justify-between gap-2 pt-2 border-t border-slate-100 dark:border-slate-800/80">
            <div className="flex items-center gap-1.5">
              <button
                onClick={() => setSubTab("dirs")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  subTab === "dirs"
                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <Folder className="w-3.5 h-3.5" />
                大文件夹 ({report.largeDirs.length})
              </button>
              <button
                onClick={() => setSubTab("files")}
                className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors ${
                  subTab === "files"
                    ? "bg-amber-500/15 text-amber-700 dark:text-amber-300"
                    : "text-slate-500 dark:text-slate-400 hover:bg-slate-100 dark:hover:bg-slate-800"
                }`}
              >
                <File className="w-3.5 h-3.5" />
                大文件 ({report.largeFiles.length})
              </button>
              <span className="text-[11px] text-slate-400 ml-2 tabular-nums">
                已扫描 {report.totalScannedFiles.toLocaleString()} 个文件 · 耗时{" "}
                {formatDuration(report.durationMs)}
              </span>
            </div>

            <div className="relative w-56">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
              <input
                value={query}
                onChange={(e) => setQuery(e.target.value)}
                placeholder="筛选名称或路径..."
                className="w-full pl-8 pr-3 py-1.5 rounded-lg text-xs bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-amber-500/30"
              />
            </div>
          </div>
        )}
      </div>

      {/* Category pills for Large Files sub-tab */}
      {report && subTab === "files" && fileCategories.length > 2 && (
        <div className="flex flex-wrap items-center gap-1.5">
          {fileCategories.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-2.5 py-1 rounded-lg text-xs font-medium transition-colors ${
                activeCategory === cat
                  ? "bg-slate-900 dark:bg-amber-500 text-white"
                  : "bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>
      )}

      {/* Results */}
      {loading && !report ? (
        <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21] p-14 flex flex-col items-center justify-center gap-3 text-slate-500">
          <RefreshCw className="w-6 h-6 animate-spin text-amber-500" />
          <p className="text-sm">正在并发扫描大文件与大文件夹（单文件系统防卡死保护已开启）...</p>
        </div>
      ) : report ? (
        subTab === "dirs" ? (
          filteredDirs.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center text-sm text-slate-500">
              未找到符合条件的大文件夹，可尝试降低体积阈值。
            </div>
          ) : (
            <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21] divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden shadow-xs">
              {filteredDirs.map((dir) => {
                const checked = selectedPaths.has(dir.path);
                const pct = Math.max(2, (dir.sizeBytes / maxDirBytes) * 100);
                return (
                  <div
                    key={dir.path}
                    className={`px-4 py-3 flex items-center gap-3 transition-colors ${
                      checked
                        ? "bg-amber-50/50 dark:bg-amber-950/20"
                        : "hover:bg-slate-50/80 dark:hover:bg-slate-800/30"
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => toggleSelect(dir.path)}
                      className="text-slate-400 hover:text-amber-600 shrink-0"
                    >
                      {checked ? (
                        <CheckSquare className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                      ) : (
                        <Square className="w-4 h-4" />
                      )}
                    </button>

                    <Folder className="w-4 h-4 text-amber-500 shrink-0" />

                    <div className="min-w-0 flex-1 space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <button
                          type="button"
                          onClick={() => onOpenInExplorer(dir.path)}
                          className="text-sm font-semibold text-slate-900 dark:text-slate-100 hover:text-sky-600 dark:hover:text-sky-400 truncate text-left"
                          title="点击在空间透视中下钻查看"
                        >
                          {dir.name}
                        </button>
                        <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                          <span className="text-[11px] text-slate-400">
                            {dir.fileCount.toLocaleString()} 文件
                          </span>
                          <span className="text-sm font-bold text-slate-900 dark:text-slate-100 w-20 text-right">
                            {formatBytes(dir.sizeBytes)}
                          </span>
                        </div>
                      </div>
                      <div className="text-[11px] font-mono text-slate-400 truncate">
                        {shortenHomePath(dir.path, homeDir)}
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                        <div
                          className="h-full rounded-full bg-amber-500/80"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                    </div>

                    <div className="shrink-0 flex items-center gap-1">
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
                      <button
                        onClick={() =>
                          onRequestClean([
                            { name: dir.name, path: dir.path, sizeBytes: dir.sizeBytes },
                          ])
                        }
                        className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30"
                        title="清理此目录"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )
        ) : filteredFiles.length === 0 ? (
          <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center text-sm text-slate-500">
            未找到符合条件的超大文件，可尝试降低体积阈值或切换分类。
          </div>
        ) : (
          <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21] divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden shadow-xs">
            {filteredFiles.map((file) => {
              const checked = selectedPaths.has(file.path);
              const pct = Math.max(2, (file.sizeBytes / maxFileBytes) * 100);
              return (
                <div
                  key={file.path}
                  className={`px-4 py-3 flex items-center gap-3 transition-colors ${
                    checked
                      ? "bg-amber-50/50 dark:bg-amber-950/20"
                      : "hover:bg-slate-50/80 dark:hover:bg-slate-800/30"
                  }`}
                >
                  <button
                    type="button"
                    disabled={file.protected}
                    onClick={() => toggleSelect(file.path)}
                    className="text-slate-400 hover:text-amber-600 shrink-0 disabled:opacity-30"
                  >
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                    ) : (
                      <Square className="w-4 h-4" />
                    )}
                  </button>

                  <File className="w-4 h-4 text-slate-400 shrink-0" />

                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2 min-w-0">
                        <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                          {file.name}
                        </span>
                        <span className="px-1.5 py-0.5 rounded text-[10px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 shrink-0">
                          {file.fileCategory}
                        </span>
                      </div>
                      <div className="flex items-center gap-2.5 shrink-0 tabular-nums">
                        <span className="text-[11px] text-slate-400">
                          {formatEpochTime(file.modifiedAtEpoch)}
                        </span>
                        <span className="text-sm font-bold text-slate-900 dark:text-slate-100 w-20 text-right">
                          {formatBytes(file.sizeBytes)}
                        </span>
                      </div>
                    </div>
                    <div className="text-[11px] font-mono text-slate-400 truncate">
                      {shortenHomePath(file.parentDir, homeDir)}
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-sky-500/80"
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>

                  <div className="shrink-0 flex items-center gap-1">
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
                      disabled={file.protected}
                      onClick={() =>
                        onRequestClean([
                          { name: file.name, path: file.path, sizeBytes: file.sizeBytes },
                        ])
                      }
                      className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 dark:hover:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30 disabled:opacity-30"
                      title="清理此文件"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )
      ) : (
        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-14 text-center text-sm text-slate-500">
          选择体积阈值和扫描范围后，点击右上角「开始查找」。
        </div>
      )}

      {/* Batch action bar when items selected */}
      {selectedTargets.length > 0 && (
        <div className="fixed bottom-4 left-64 right-6 z-30">
          <div className="max-w-5xl mx-auto rounded-2xl border border-slate-200/90 dark:border-slate-700/90 bg-white/92 dark:bg-[#1a1e27]/95 backdrop-blur-md shadow-xl px-4 py-3 flex items-center justify-between gap-4">
            <div className="flex items-center gap-3 text-xs">
              <button
                onClick={() => setSelectedPaths(new Set())}
                className="px-2.5 py-1.5 rounded-lg font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                清空勾选
              </button>
              <span className="text-slate-500 dark:text-slate-400">
                已选 <strong className="text-slate-900 dark:text-slate-100">{selectedTargets.length}</strong> 项，预计释放{" "}
                <strong className="text-amber-600 dark:text-amber-400 tabular-nums">
                  {formatBytes(selectedTotalBytes)}
                </strong>
              </span>
            </div>
            <button
              onClick={() => onRequestClean(selectedTargets)}
              className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-amber-600 hover:bg-amber-500 text-white shadow-sm"
            >
              <Trash2 className="w-3.5 h-3.5" />
              清理已选项 ({formatBytes(selectedTotalBytes)})
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
