import { invoke } from "@tauri-apps/api/core";
import { open } from "@tauri-apps/plugin-dialog";
import type {
  AiChatMessage,
  AiConfig,
  AskAiResponse,
  CleanReport,
  DeleteMode,
  DevScanReport,
  DiskOverview,
  ExplorerReport,
  LargeItemsReport,
  PathInspectionContext,
  RecentGrowthReport,
  SmartScanReport,
} from "./types";

export async function getDiskOverview(): Promise<DiskOverview> {
  return invoke<DiskOverview>("get_disk_overview");
}

export async function scanSmartClean(): Promise<SmartScanReport> {
  return invoke<SmartScanReport>("scan_smart_clean");
}

export async function scanDevClean(customRoots?: string[]): Promise<DevScanReport> {
  return invoke<DevScanReport>("scan_dev_clean", { customRoots: customRoots ?? null });
}

export async function scanExplorerDir(
  path?: string,
  includeHidden = true
): Promise<ExplorerReport> {
  return invoke<ExplorerReport>("scan_explorer_dir", {
    path: path ?? null,
    includeHidden,
  });
}

export async function scanRecentDiskGrowth(
  hours: number,
  minSizeMb: number,
  rootPath?: string
): Promise<RecentGrowthReport> {
  return invoke<RecentGrowthReport>("scan_recent_disk_growth", {
    hours,
    minSizeMb,
    rootPath: rootPath ?? null,
  });
}

export async function executeClean(
  paths: string[],
  mode: DeleteMode
): Promise<CleanReport> {
  return invoke<CleanReport>("execute_clean", {
    request: { paths, mode },
  });
}

export async function revealInFinder(path: string): Promise<void> {
  return invoke("reveal_in_finder", { path });
}

export async function pickDirectory(title = "选择扫描目录"): Promise<string | null> {
  const selected = await open({
    directory: true,
    multiple: false,
    title,
  });
  if (typeof selected === "string") {
    return selected;
  }
  return null;
}

export async function inspectPathForAi(path: string): Promise<PathInspectionContext> {
  return invoke<PathInspectionContext>("inspect_path_for_ai", { path });
}

export async function askAiAboutPath(
  config: AiConfig,
  context: PathInspectionContext,
  messages: AiChatMessage[]
): Promise<AskAiResponse> {
  return invoke<AskAiResponse>("ask_ai_about_path", {
    request: {
      config: {
        baseUrl: config.baseUrl,
        apiKey: config.apiKey,
        model: config.model,
      },
      context,
      messages,
    },
  });
}

export async function scanLargeFilesAndDirs(
  minSizeMb: number,
  rootPath?: string
): Promise<LargeItemsReport> {
  return invoke<LargeItemsReport>("scan_large_files_and_dirs", {
    minSizeMb,
    rootPath: rootPath ?? null,
  });
}
