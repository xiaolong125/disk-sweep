import { AlertTriangle, CheckCircle2, ShieldAlert, Trash2, X } from "lucide-react";
import type { CleanReport, DeleteMode } from "../types";
import { formatBytes, shortenHomePath } from "../utils/format";

export interface PendingCleanTarget {
  name: string;
  path: string;
  sizeBytes: number;
  warningNote?: string | null;
}

interface ConfirmCleanModalProps {
  open: boolean;
  targets: PendingCleanTarget[];
  mode: DeleteMode;
  homeDir?: string;
  executing: boolean;
  report: CleanReport | null;
  onModeChange: (mode: DeleteMode) => void;
  onConfirm: () => void;
  onClose: () => void;
}

export function ConfirmCleanModal({
  open,
  targets,
  mode,
  homeDir,
  executing,
  report,
  onModeChange,
  onConfirm,
  onClose,
}: ConfirmCleanModalProps) {
  if (!open) return null;

  const totalBytes = targets.reduce((acc, t) => acc + t.sizeBytes, 0);
  const hasWarnings = targets.some((t) => Boolean(t.warningNote));

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4">
      <div className="w-full max-w-xl rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-[#181b22] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/70 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            {report ? (
              <CheckCircle2 className="w-5 h-5 text-emerald-500" />
            ) : mode === "permanent" ? (
              <ShieldAlert className="w-5 h-5 text-rose-500" />
            ) : (
              <Trash2 className="w-5 h-5 text-sky-500" />
            )}
            <h3 className="text-base font-semibold text-slate-900 dark:text-slate-100">
              {report ? "清理执行完成" : "确认清理以下项目"}
            </h3>
          </div>
          <button
            onClick={onClose}
            disabled={executing}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4 max-h-[65vh] overflow-y-auto">
          {report ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-emerald-50/80 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/60 p-4 flex items-center justify-between">
                <div>
                  <div className="text-xs font-medium text-emerald-700 dark:text-emerald-300">
                    {report.mode === "trash" ? "已安全移入废纸篓" : "已彻底释放空间"}
                  </div>
                  <div className="text-2xl font-bold text-emerald-600 dark:text-emerald-400 tabular-nums mt-0.5">
                    {formatBytes(report.totalFreedBytes)}
                  </div>
                </div>
                <div className="text-right text-xs text-slate-600 dark:text-slate-300">
                  <div>成功：{report.succeeded} 项</div>
                  {report.failed > 0 && (
                    <div className="text-rose-500 font-medium">失败：{report.failed} 项</div>
                  )}
                </div>
              </div>

              {report.mode === "trash" && (
                <p className="text-xs text-slate-500 dark:text-slate-400">
                  提示：文件已移入系统废纸篓，确认无误后清空废纸篓即可真正释放 APFS 可用容量。
                </p>
              )}

              <div className="space-y-1.5">
                {report.results.map((r) => (
                  <div
                    key={r.path}
                    className="flex items-start justify-between gap-3 text-xs px-3 py-2 rounded-lg bg-slate-50 dark:bg-slate-800/60"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="truncate font-mono text-slate-700 dark:text-slate-200">
                        {shortenHomePath(r.path, homeDir)}
                      </div>
                      {r.error && <div className="text-rose-500 mt-0.5">{r.error}</div>}
                    </div>
                    <span
                      className={`shrink-0 font-medium tabular-nums ${
                        r.success ? "text-emerald-600 dark:text-emerald-400" : "text-rose-500"
                      }`}
                    >
                      {r.success ? formatBytes(r.freedBytes) : "失败"}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          ) : (
            <>
              <div className="grid grid-cols-2 gap-2.5">
                <button
                  type="button"
                  onClick={() => onModeChange("trash")}
                  disabled={executing}
                  className={`text-left p-3 rounded-xl border transition-all ${
                    mode === "trash"
                      ? "border-sky-500 bg-sky-50/70 dark:bg-sky-950/30 ring-1 ring-sky-500/30"
                      : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-slate-100">
                    移到废纸篓（推荐）
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    误删可在废纸篓一键还原
                  </div>
                </button>
                <button
                  type="button"
                  onClick={() => onModeChange("permanent")}
                  disabled={executing}
                  className={`text-left p-3 rounded-xl border transition-all ${
                    mode === "permanent"
                      ? "border-rose-500 bg-rose-50/70 dark:bg-rose-950/30 ring-1 ring-rose-500/30"
                      : "border-slate-200 dark:border-slate-700 hover:bg-slate-50 dark:hover:bg-slate-800/50"
                  }`}
                >
                  <div className="text-xs font-semibold text-rose-600 dark:text-rose-400">
                    彻底删除（不可恢复）
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    跳过废纸篓，立刻释放磁盘空间
                  </div>
                </button>
              </div>

              {hasWarnings && (
                <div className="flex items-start gap-2.5 p-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300">
                  <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                  <div>
                    选中项中包含带风险提示的目录，请仔细核对下方路径，建议优先选择「移到废纸篓」。
                  </div>
                </div>
              )}

              <div className="space-y-1.5">
                <div className="flex items-center justify-between text-xs text-slate-500 dark:text-slate-400 px-1">
                  <span>共 {targets.length} 项</span>
                  <span className="font-semibold text-slate-900 dark:text-slate-100 tabular-nums">
                    预计释放 {formatBytes(totalBytes)}
                  </span>
                </div>
                <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 divide-y divide-slate-100 dark:divide-slate-800/80 max-h-56 overflow-y-auto">
                  {targets.map((t) => (
                    <div key={t.path} className="px-3 py-2.5 flex items-start justify-between gap-3">
                      <div className="min-w-0 flex-1">
                        <div className="text-xs font-medium text-slate-800 dark:text-slate-200 truncate">
                          {t.name}
                        </div>
                        <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {shortenHomePath(t.path, homeDir)}
                        </div>
                        {t.warningNote && (
                          <div className="text-[11px] text-amber-600 dark:text-amber-400 mt-1">
                            ⚠ {t.warningNote}
                          </div>
                        )}
                      </div>
                      <span className="text-xs font-semibold tabular-nums text-slate-700 dark:text-slate-200 shrink-0">
                        {formatBytes(t.sizeBytes)}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </>
          )}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex items-center justify-end gap-2.5">
          {report ? (
            <button
              onClick={onClose}
              className="px-4 py-2 rounded-xl text-xs font-semibold bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 hover:opacity-90"
            >
              完成
            </button>
          ) : (
            <>
              <button
                onClick={onClose}
                disabled={executing}
                className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800 disabled:opacity-40"
              >
                取消
              </button>
              <button
                onClick={onConfirm}
                disabled={executing || targets.length === 0}
                className={`px-4 py-2 rounded-xl text-xs font-semibold text-white transition-all disabled:opacity-50 ${
                  mode === "permanent"
                    ? "bg-rose-600 hover:bg-rose-500"
                    : "bg-sky-600 hover:bg-sky-500"
                }`}
              >
                {executing
                  ? "正在清理..."
                  : mode === "permanent"
                  ? `彻底删除 (${formatBytes(totalBytes)})`
                  : `移到废纸篓 (${formatBytes(totalBytes)})`}
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
