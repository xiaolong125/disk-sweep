import { useCallback, useEffect, useState } from "react";
import {
  Activity,
  Bot,
  FileSearch,
  FolderTree,
  HardDrive,
  Moon,
  Sparkles,
  Sun,
  Wrench,
} from "lucide-react";
import {
  executeClean,
  getDiskOverview,
  pickDirectory,
  revealInFinder,
  scanDevClean,
  scanExplorerDir,
  scanLargeFilesAndDirs,
  scanRecentDiskGrowth,
  scanSmartClean,
} from "./api";
import { AiAdvisorDrawer } from "./components/AiAdvisorDrawer";
import {
  AiSettingsModal,
  DEFAULT_AI_CONFIG,
  isAiConfigured,
} from "./components/AiSettingsModal";
import {
  ConfirmCleanModal,
  type PendingCleanTarget,
} from "./components/ConfirmCleanModal";
import type {
  AiConfig,
  CleanReport,
  DeleteMode,
  DevScanReport,
  DiskOverview,
  ExplorerReport,
  LargeItemsReport,
  NavTab,
  RecentGrowthReport,
  SmartScanReport,
} from "./types";
import { formatBytes } from "./utils/format";
import { DevCleanView } from "./views/DevCleanView";
import { ExplorerView } from "./views/ExplorerView";
import { LargeFilesView } from "./views/LargeFilesView";
import { OverviewView } from "./views/OverviewView";
import { RecentGrowthView } from "./views/RecentGrowthView";
import { SmartCleanView } from "./views/SmartCleanView";

const NAV_ITEMS: { id: NavTab; label: string; icon: typeof HardDrive }[] = [
  { id: "overview", label: "磁盘全景", icon: HardDrive },
  { id: "smart", label: "智能清理", icon: Sparkles },
  { id: "dev", label: "开发者专项", icon: Wrench },
  { id: "large", label: "大文件查找", icon: FileSearch },
  { id: "explorer", label: "空间透视", icon: FolderTree },
  { id: "recent", label: "暴涨追踪", icon: Activity },
];

export default function App() {
  const [dark, setDark] = useState(
    () => window.matchMedia?.("(prefers-color-scheme: dark)").matches ?? false
  );
  const [activeTab, setActiveTab] = useState<NavTab>("overview");
  const [toast, setToast] = useState<string | null>(null);

  const [overview, setOverview] = useState<DiskOverview | null>(null);
  const [overviewLoading, setOverviewLoading] = useState(false);

  const [smartReport, setSmartReport] = useState<SmartScanReport | null>(null);
  const [smartLoading, setSmartLoading] = useState(false);

  const [devReport, setDevReport] = useState<DevScanReport | null>(null);
  const [devLoading, setDevLoading] = useState(false);
  const [customDevRoots, setCustomDevRoots] = useState<string[]>([]);

  const [largeReport, setLargeReport] = useState<LargeItemsReport | null>(null);
  const [largeLoading, setLargeLoading] = useState(false);
  const [largeMinMb, setLargeMinMb] = useState(250);
  const [largeRootPath, setLargeRootPath] = useState<string | undefined>(undefined);

  const [explorerReport, setExplorerReport] = useState<ExplorerReport | null>(null);
  const [explorerLoading, setExplorerLoading] = useState(false);
  const [includeHidden, setIncludeHidden] = useState(true);

  const [recentReport, setRecentReport] = useState<RecentGrowthReport | null>(null);
  const [recentLoading, setRecentLoading] = useState(false);
  const [recentHours, setRecentHours] = useState(24);
  const [recentMinMb, setRecentMinMb] = useState(100);

  // Clean confirmation modal state
  const [pendingTargets, setPendingTargets] = useState<PendingCleanTarget[]>([]);
  const [modalOpen, setModalOpen] = useState(false);
  const [deleteMode, setDeleteMode] = useState<DeleteMode>("trash");
  const [cleaning, setCleaning] = useState(false);
  const [cleanReport, setCleanReport] = useState<CleanReport | null>(null);

  // AI advisor state
  const [aiConfig, setAiConfig] = useState<AiConfig>(() => {
    try {
      const saved = localStorage.getItem("disksweep_ai_config");
      if (saved) {
        const parsed: AiConfig = { ...DEFAULT_AI_CONFIG, ...JSON.parse(saved) };
        if (parsed.model === "gemini-2.5-flash") {
          parsed.model = "gemini-3.5-flash-lite";
          localStorage.setItem("disksweep_ai_config", JSON.stringify(parsed));
        }
        return parsed;
      }
    } catch {
      // ignore storage errors
    }
    return DEFAULT_AI_CONFIG;
  });
  const [aiSettingsOpen, setAiSettingsOpen] = useState(false);
  const [aiTargetPath, setAiTargetPath] = useState<string | null>(null);

  useEffect(() => {
    if (aiConfig.model === "gemini-2.5-flash") {
      const migrated = { ...aiConfig, model: "gemini-3.5-flash-lite" };
      setAiConfig(migrated);
      try {
        localStorage.setItem("disksweep_ai_config", JSON.stringify(migrated));
      } catch {
        // ignore
      }
    }
  }, [aiConfig]);

  const handleSaveAiConfig = (next: AiConfig) => {
    setAiConfig(next);
    try {
      localStorage.setItem("disksweep_ai_config", JSON.stringify(next));
    } catch {
      // ignore storage errors
    }
    showToast("AI 模型配置已保存");
  };

  useEffect(() => {
    document.documentElement.classList.toggle("dark", dark);
  }, [dark]);

  const showToast = useCallback((msg: string) => {
    setToast(msg);
    setTimeout(() => {
      setToast((prev) => (prev === msg ? null : prev));
    }, 3200);
  }, []);

  const refreshOverview = useCallback(async () => {
    setOverviewLoading(true);
    try {
      const data = await getDiskOverview();
      setOverview(data);
    } catch (err) {
      showToast(`读取磁盘概览失败: ${String(err)}`);
    } finally {
      setOverviewLoading(false);
    }
  }, [showToast]);

  const runSmartScan = useCallback(async () => {
    setSmartLoading(true);
    try {
      const data = await scanSmartClean();
      setSmartReport(data);
    } catch (err) {
      showToast(`智能扫描失败: ${String(err)}`);
    } finally {
      setSmartLoading(false);
    }
  }, [showToast]);

  const runDevScan = useCallback(
    async (rootsOverride?: string[]) => {
      setDevLoading(true);
      try {
        const data = await scanDevClean(rootsOverride ?? customDevRoots);
        setDevReport(data);
      } catch (err) {
        showToast(`开发者扫描失败: ${String(err)}`);
      } finally {
        setDevLoading(false);
      }
    },
    [customDevRoots, showToast]
  );

  const runExplorerScan = useCallback(
    async (path?: string, hiddenOverride?: boolean) => {
      setExplorerLoading(true);
      try {
        const data = await scanExplorerDir(path, hiddenOverride ?? includeHidden);
        setExplorerReport(data);
      } catch (err) {
        showToast(`目录扫描失败: ${String(err)}`);
      } finally {
        setExplorerLoading(false);
      }
    },
    [includeHidden, showToast]
  );

  const runRecentScan = useCallback(
    async (hoursOverride?: number, minMbOverride?: number) => {
      setRecentLoading(true);
      try {
        const data = await scanRecentDiskGrowth(
          hoursOverride ?? recentHours,
          minMbOverride ?? recentMinMb
        );
        setRecentReport(data);
      } catch (err) {
        showToast(`近期增长追踪失败: ${String(err)}`);
      } finally {
        setRecentLoading(false);
      }
    },
    [recentHours, recentMinMb, showToast]
  );

  const runLargeScan = useCallback(
    async (minMbOverride?: number, rootOverride?: string | null) => {
      setLargeLoading(true);
      try {
        const effectiveRoot =
          rootOverride === null ? undefined : rootOverride ?? largeRootPath;
        const data = await scanLargeFilesAndDirs(
          minMbOverride ?? largeMinMb,
          effectiveRoot
        );
        setLargeReport(data);
      } catch (err) {
        showToast(`大文件扫描失败: ${String(err)}`);
      } finally {
        setLargeLoading(false);
      }
    },
    [largeMinMb, largeRootPath, showToast]
  );

  // Initial disk overview load
  useEffect(() => {
    refreshOverview();
  }, [refreshOverview]);

  // Lazy trigger first scan when switching tabs
  const handleNavigate = (tab: NavTab) => {
    setActiveTab(tab);
    if (tab === "smart" && !smartReport && !smartLoading) {
      runSmartScan();
    } else if (tab === "dev" && !devReport && !devLoading) {
      runDevScan();
    } else if (tab === "large" && !largeReport && !largeLoading) {
      runLargeScan();
    } else if (tab === "explorer" && !explorerReport && !explorerLoading) {
      runExplorerScan();
    } else if (tab === "recent" && !recentReport && !recentLoading) {
      runRecentScan();
    }
  };

  const handleReveal = async (path: string) => {
    try {
      await revealInFinder(path);
    } catch (err) {
      showToast(`无法打开 Finder: ${String(err)}`);
    }
  };

  const handleRequestClean = (targets: PendingCleanTarget[]) => {
    setPendingTargets(targets);
    setCleanReport(null);
    setModalOpen(true);
  };

  const handleConfirmClean = async () => {
    setCleaning(true);
    try {
      const report = await executeClean(
        pendingTargets.map((t) => t.path),
        deleteMode
      );
      setCleanReport(report);
      // Refresh overview and active view after cleanup
      refreshOverview();
      if (activeTab === "smart") runSmartScan();
      if (activeTab === "dev") runDevScan();
      if (activeTab === "large") runLargeScan();
      if (activeTab === "explorer" && explorerReport) {
        runExplorerScan(explorerReport.currentPath);
      }
      if (activeTab === "recent") runRecentScan();
    } catch (err) {
      showToast(`清理失败: ${String(err)}`);
    } finally {
      setCleaning(false);
    }
  };

  const handleAddDevRoot = async () => {
    const dir = await pickDirectory("添加项目根目录");
    if (dir && !customDevRoots.includes(dir)) {
      const next = [...customDevRoots, dir];
      setCustomDevRoots(next);
      runDevScan(next);
    }
  };

  const handlePickExplorerFolder = async () => {
    const dir = await pickDirectory("选择要透视的目录");
    if (dir) {
      runExplorerScan(dir);
    }
  };

  const handlePickLargeRoot = async () => {
    const dir = await pickDirectory("选择大文件查找范围");
    if (dir) {
      setLargeRootPath(dir);
      runLargeScan(largeMinMb, dir);
    }
  };

  const pv = overview?.primaryVolume;

  return (
    <div className="h-screen w-screen flex bg-[#f5f5f7] dark:bg-[#111318] text-slate-900 dark:text-slate-100 overflow-hidden">
      {/* Left macOS Sidebar */}
      <aside className="w-56 shrink-0 border-r border-slate-200/80 dark:border-slate-800/90 bg-white/75 dark:bg-[#151820]/90 backdrop-blur-xl flex flex-col justify-between">
        <div>
          {/* macOS traffic light drag header */}
          <div
            data-tauri-drag-region
            className="h-12 px-4 pt-2 flex items-center justify-end"
          >
            <button
              onClick={() => setDark((d) => !d)}
              title="切换浅色/深色主题"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-200/50 dark:hover:bg-slate-800"
            >
              {dark ? <Sun className="w-3.5 h-3.5" /> : <Moon className="w-3.5 h-3.5" />}
            </button>
          </div>

          <div className="px-4 pb-4">
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-gradient-to-br from-slate-900 to-sky-500 flex items-center justify-center shadow-sm">
                <HardDrive className="w-4 h-4 text-white" />
              </div>
              <div>
                <div className="text-sm font-bold tracking-tight">DiskSweep</div>
                <div className="text-[10px] text-slate-400">v0.1 · macOS Edition</div>
              </div>
            </div>
          </div>

          <nav className="px-2.5 space-y-1">
            {NAV_ITEMS.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => handleNavigate(item.id)}
                  className={`w-full flex items-center gap-2.5 px-3 py-2 rounded-xl text-xs font-medium transition-all ${
                    active
                      ? "bg-sky-500/12 dark:bg-sky-500/20 text-sky-700 dark:text-sky-300 font-semibold"
                      : "text-slate-600 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800/60"
                  }`}
                >
                  <Icon className="w-4 h-4 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>
        </div>

        {/* Mini Disk Gauge & AI Config Footer */}
        <div className="p-3.5 border-t border-slate-200/70 dark:border-slate-800/80 space-y-3">
          <button
            onClick={() => setAiSettingsOpen(true)}
            className="w-full flex items-center justify-between px-2.5 py-2 rounded-xl text-xs font-medium bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/60 text-indigo-700 dark:text-indigo-300 hover:bg-indigo-100/80 dark:hover:bg-indigo-900/40 transition-colors"
          >
            <span className="flex items-center gap-2">
              <Bot className="w-3.5 h-3.5" />
              AI 顾问设置
            </span>
            <span
              className={`w-2 h-2 rounded-full ${
                isAiConfigured(aiConfig) ? "bg-emerald-500" : "bg-amber-400"
              }`}
              title={isAiConfigured(aiConfig) ? "已配置 AI 模型" : "未配置 API Key"}
            />
          </button>

          {pv ? (
            <div className="space-y-1.5">
              <div className="flex items-center justify-between text-[11px]">
                <span className="text-slate-500 dark:text-slate-400">可用空间</span>
                <span
                  className={`font-bold tabular-nums ${
                    pv.availableBytes < 15 * 1024 * 1024 * 1024
                      ? "text-rose-600 dark:text-rose-400"
                      : "text-emerald-600 dark:text-emerald-400"
                  }`}
                >
                  {formatBytes(pv.availableBytes)}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className={`h-full rounded-full ${
                    pv.usagePercent > 92
                      ? "bg-rose-500"
                      : pv.usagePercent > 82
                      ? "bg-amber-500"
                      : "bg-sky-500"
                  }`}
                  style={{ width: `${Math.min(100, pv.usagePercent)}%` }}
                />
              </div>
              <div className="text-[10px] text-slate-400 tabular-nums flex justify-between">
                <span>已用 {pv.usagePercent.toFixed(0)}%</span>
                <span>共 {formatBytes(pv.totalBytes)}</span>
              </div>
            </div>
          ) : (
            <div className="text-[11px] text-slate-400">读取磁盘状态...</div>
          )}
        </div>
      </aside>

      {/* Right Main Canvas */}
      <main className="flex-1 flex flex-col min-w-0 overflow-hidden">
        <div data-tauri-drag-region className="h-9 shrink-0" />
        <div className="flex-1 overflow-y-auto px-6 pb-8">
          <div className="max-w-5xl mx-auto">
            {activeTab === "overview" && (
              <OverviewView
                overview={overview}
                loading={overviewLoading}
                onRefresh={refreshOverview}
                onNavigate={handleNavigate}
              />
            )}
            {activeTab === "smart" && (
              <SmartCleanView
                report={smartReport}
                loading={smartLoading}
                homeDir={overview?.homeDir}
                onScan={runSmartScan}
                onReveal={handleReveal}
                onAskAi={(p) => setAiTargetPath(p)}
                onRequestClean={handleRequestClean}
              />
            )}
            {activeTab === "dev" && (
              <DevCleanView
                report={devReport}
                loading={devLoading}
                homeDir={overview?.homeDir}
                customRoots={customDevRoots}
                onAddRoot={handleAddDevRoot}
                onScan={() => runDevScan()}
                onReveal={handleReveal}
                onAskAi={(p) => setAiTargetPath(p)}
                onRequestClean={handleRequestClean}
              />
            )}
            {activeTab === "large" && (
              <LargeFilesView
                report={largeReport}
                loading={largeLoading}
                minSizeMb={largeMinMb}
                rootPath={largeRootPath}
                homeDir={overview?.homeDir}
                onChangeMinSizeMb={(mb) => {
                  setLargeMinMb(mb);
                  runLargeScan(mb);
                }}
                onPickRoot={handlePickLargeRoot}
                onResetRoot={() => {
                  setLargeRootPath(undefined);
                  runLargeScan(largeMinMb, null);
                }}
                onScan={() => runLargeScan()}
                onReveal={handleReveal}
                onAskAi={(p) => setAiTargetPath(p)}
                onOpenInExplorer={(dirPath) => {
                  setActiveTab("explorer");
                  runExplorerScan(dirPath);
                }}
                onRequestClean={handleRequestClean}
              />
            )}
            {activeTab === "explorer" && (
              <ExplorerView
                report={explorerReport}
                loading={explorerLoading}
                includeHidden={includeHidden}
                homeDir={overview?.homeDir}
                onToggleHidden={() => {
                  const next = !includeHidden;
                  setIncludeHidden(next);
                  runExplorerScan(explorerReport?.currentPath, next);
                }}
                onOpenPath={(p) => runExplorerScan(p)}
                onPickFolder={handlePickExplorerFolder}
                onReveal={handleReveal}
                onAskAi={(p) => setAiTargetPath(p)}
                onRequestClean={handleRequestClean}
              />
            )}
            {activeTab === "recent" && (
              <RecentGrowthView
                report={recentReport}
                loading={recentLoading}
                hours={recentHours}
                minSizeMb={recentMinMb}
                homeDir={overview?.homeDir}
                onChangeHours={(h) => {
                  setRecentHours(h);
                  runRecentScan(h, recentMinMb);
                }}
                onChangeMinSizeMb={(m) => {
                  setRecentMinMb(m);
                  runRecentScan(recentHours, m);
                }}
                onScan={() => runRecentScan()}
                onReveal={handleReveal}
                onAskAi={(p) => setAiTargetPath(p)}
                onRequestClean={handleRequestClean}
              />
            )}
          </div>
        </div>
      </main>

      {/* AI Advisor Drawer */}
      <AiAdvisorDrawer
        targetPath={aiTargetPath}
        aiConfig={aiConfig}
        homeDir={overview?.homeDir}
        onClose={() => setAiTargetPath(null)}
        onOpenSettings={() => setAiSettingsOpen(true)}
        onReveal={handleReveal}
        onRequestClean={handleRequestClean}
      />

      {/* AI Settings Modal */}
      <AiSettingsModal
        open={aiSettingsOpen}
        config={aiConfig}
        onSave={handleSaveAiConfig}
        onClose={() => setAiSettingsOpen(false)}
      />

      {/* Safety Confirm Modal */}
      <ConfirmCleanModal
        open={modalOpen}
        targets={pendingTargets}
        mode={deleteMode}
        homeDir={overview?.homeDir}
        executing={cleaning}
        report={cleanReport}
        onModeChange={setDeleteMode}
        onConfirm={handleConfirmClean}
        onClose={() => setModalOpen(false)}
      />

      {/* Toast */}
      {toast && (
        <div className="fixed top-5 right-5 z-50 px-4 py-2.5 rounded-xl bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900 text-xs font-medium shadow-lg">
          {toast}
        </div>
      )}
    </div>
  );
}
