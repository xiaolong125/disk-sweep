import { useMemo, useState } from "react";
import {
  AlertTriangle,
  Bot,
  CheckSquare,
  FolderOpen,
  Info,
  Search,
  ShieldCheck,
  Square,
  Trash2,
} from "lucide-react";
import type { CleanupItem } from "../types";
import { formatBytes, formatEpochTime, shortenHomePath } from "../utils/format";
import type { PendingCleanTarget } from "./ConfirmCleanModal";

interface CleanupListProps {
  items: CleanupItem[];
  homeDir?: string;
  emptyText: string;
  onReveal: (path: string) => void;
  onAskAi: (path: string) => void;
  onRequestClean: (targets: PendingCleanTarget[]) => void;
}

export function CleanupList({
  items,
  homeDir,
  emptyText,
  onReveal,
  onAskAi,
  onRequestClean,
}: CleanupListProps) {
  const [selectedIds, setSelectedIds] = useState<Set<string>>(
    () => new Set(items.filter((i) => i.defaultSelected).map((i) => i.id))
  );
  const [activeCategory, setActiveCategory] = useState<string>("全部");
  const [query, setQuery] = useState("");

  // Keep selections synced when items list changes (drop deleted ids)
  const validIds = useMemo(() => new Set(items.map((i) => i.id)), [items]);
  const effectiveSelected = useMemo(() => {
    const next = new Set<string>();
    selectedIds.forEach((id) => {
      if (validIds.has(id)) next.add(id);
    });
    return next;
  }, [selectedIds, validIds]);

  const categories = useMemo(() => {
    const cats = Array.from(new Set(items.map((i) => i.category)));
    return ["全部", ...cats];
  }, [items]);

  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    return items.filter((item) => {
      if (activeCategory !== "全部" && item.category !== activeCategory) {
        return false;
      }
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.path.toLowerCase().includes(q) ||
        item.subcategory.toLowerCase().includes(q) ||
        item.description.toLowerCase().includes(q)
      );
    });
  }, [items, activeCategory, query]);

  const selectedItems = useMemo(
    () => items.filter((i) => effectiveSelected.has(i.id)),
    [items, effectiveSelected]
  );
  const selectedTotalBytes = useMemo(
    () => selectedItems.reduce((sum, i) => sum + i.sizeBytes, 0),
    [selectedItems]
  );

  const toggleItem = (id: string) => {
    setSelectedIds((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  };

  const selectAllSafe = () => {
    setSelectedIds(
      new Set(items.filter((i) => i.safety === "safe" && !i.warningNote).map((i) => i.id))
    );
  };

  const clearSelection = () => {
    setSelectedIds(new Set());
  };

  if (items.length === 0) {
    return (
      <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-12 text-center text-sm text-slate-500 dark:text-slate-400">
        {emptyText}
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3 pb-20">
      {/* Filter bar */}
      <div className="flex flex-wrap items-center justify-between gap-2.5">
        <div className="flex flex-wrap items-center gap-1.5">
          {categories.map((cat) => (
            <button
              key={cat}
              onClick={() => setActiveCategory(cat)}
              className={`px-3 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                activeCategory === cat
                  ? "bg-slate-900 dark:bg-sky-500 text-white"
                  : "bg-white dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 border border-slate-200/80 dark:border-slate-700/80 hover:bg-slate-100 dark:hover:bg-slate-800"
              }`}
            >
              {cat}
            </button>
          ))}
        </div>

        <div className="relative w-56">
          <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" />
          <input
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="筛选名称或路径..."
            className="w-full pl-8 pr-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 text-slate-800 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-sky-500/30"
          />
        </div>
      </div>

      {/* Items table */}
      <div className="rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#171a21] divide-y divide-slate-100 dark:divide-slate-800/80 overflow-hidden shadow-xs">
        {filteredItems.map((item) => {
          const checked = effectiveSelected.has(item.id);
          return (
            <div
              key={item.id}
              onClick={() => toggleItem(item.id)}
              className={`px-4 py-3.5 flex items-start gap-3.5 cursor-pointer transition-colors ${
                checked
                  ? "bg-sky-50/50 dark:bg-sky-950/20"
                  : "hover:bg-slate-50/80 dark:hover:bg-slate-800/30"
              }`}
            >
              <button
                type="button"
                className="mt-0.5 text-slate-400 hover:text-sky-600 shrink-0"
                onClick={(e) => {
                  e.stopPropagation();
                  toggleItem(item.id);
                }}
              >
                {checked ? (
                  <CheckSquare className="w-4 h-4 text-sky-600 dark:text-sky-400" />
                ) : (
                  <Square className="w-4 h-4" />
                )}
              </button>

              <div className="min-w-0 flex-1 space-y-1">
                <div className="flex flex-wrap items-center gap-2">
                  <span className="text-sm font-semibold text-slate-900 dark:text-slate-100 truncate">
                    {item.name}
                  </span>
                  {item.safety === "safe" ? (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/60">
                      <ShieldCheck className="w-3 h-3" />
                      高安全
                    </span>
                  ) : (
                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 border border-amber-200/70 dark:border-amber-800/60">
                      <AlertTriangle className="w-3 h-3" />
                      按需确认
                    </span>
                  )}
                  <span className="text-[11px] px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                    {item.subcategory}
                  </span>
                </div>

                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                  {shortenHomePath(item.path, homeDir)}
                </div>

                <div className="flex items-start gap-1.5 text-xs text-slate-600 dark:text-slate-300">
                  <Info className="w-3.5 h-3.5 text-slate-400 shrink-0 mt-0.5" />
                  <span>{item.impact}</span>
                </div>

                {item.warningNote && (
                  <div className="text-xs text-amber-700 dark:text-amber-300 bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/60 dark:border-amber-800/60 rounded-lg px-2.5 py-1.5 mt-1">
                    ⚠ {item.warningNote}
                  </div>
                )}
              </div>

              <div className="shrink-0 flex flex-col items-end gap-1.5">
                <div className="text-sm font-bold text-slate-900 dark:text-slate-100 tabular-nums">
                  {formatBytes(item.sizeBytes)}
                </div>
                <div className="text-[11px] text-slate-400 tabular-nums">
                  {item.fileCount.toLocaleString()} 文件 · {formatEpochTime(item.modifiedAtEpoch)}
                </div>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onAskAi(item.path);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-indigo-600 dark:text-indigo-400 bg-indigo-50/70 dark:bg-indigo-950/40 hover:bg-indigo-100 dark:hover:bg-indigo-900/50"
                    title="向 AI 询问这是什么及能否安全删除"
                  >
                    <Bot className="w-3 h-3" />
                    问 AI
                  </button>
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onReveal(item.path);
                    }}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-md text-[11px] font-medium text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-slate-100 hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    <FolderOpen className="w-3 h-3" />
                    Finder
                  </button>
                </div>
              </div>
            </div>
          );
        })}
      </div>

      {/* Sticky bottom action bar */}
      <div className="fixed bottom-4 left-64 right-6 z-30">
        <div className="max-w-5xl mx-auto rounded-2xl border border-slate-200/90 dark:border-slate-700/90 bg-white/92 dark:bg-[#1a1e27]/95 backdrop-blur-md shadow-xl px-4 py-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={selectAllSafe}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300 hover:bg-emerald-100 dark:hover:bg-emerald-900/40"
            >
              仅勾选高安全项
            </button>
            <button
              onClick={clearSelection}
              className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              清空勾选
            </button>
            <span className="text-xs text-slate-500 dark:text-slate-400">
              已选 <strong className="text-slate-900 dark:text-slate-100">{selectedItems.length}</strong> 项，预计释放{" "}
              <strong className="text-sky-600 dark:text-sky-400 tabular-nums">
                {formatBytes(selectedTotalBytes)}
              </strong>
            </span>
          </div>

          <button
            disabled={selectedItems.length === 0}
            onClick={() =>
              onRequestClean(
                selectedItems.map((i) => ({
                  name: i.name,
                  path: i.path,
                  sizeBytes: i.sizeBytes,
                  warningNote: i.warningNote,
                }))
              )
            }
            className="inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold bg-sky-600 hover:bg-sky-500 text-white shadow-sm disabled:opacity-40 disabled:cursor-not-allowed transition-all"
          >
            <Trash2 className="w-3.5 h-3.5" />
            开始清理 ({formatBytes(selectedTotalBytes)})
          </button>
        </div>
      </div>
    </div>
  );
}
