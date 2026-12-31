export type SafetyLevel = "safe" | "caution" | "warning";
export type DeleteMode = "trash" | "permanent";
export type NavTab = "overview" | "smart" | "dev" | "large" | "explorer" | "recent";

export interface VolumeInfo {
  name: string;
  mountPoint: string;
  filesystem: string;
  totalBytes: number;
  usedBytes: number;
  availableBytes: number;
  usagePercent: number;
}

export interface SwapDiagnostics {
  totalBytes: number;
  fileCount: number;
  recent24hBytes: number;
  recent24hFiles: number;
  isElevated: boolean;
  recommendation: string;
}

export interface VirtualMountInfo {
  mountPoint: string;
  fsType: string;
  reason: string;
}

export interface DiskOverview {
  platform: string;
  homeDir: string;
  primaryVolume: VolumeInfo;
  volumes: VolumeInfo[];
  swap: SwapDiagnostics;
  localSnapshots: string[];
  ignoredVirtualMounts: VirtualMountInfo[];
  scannedAtEpoch: number;
}

export interface CleanupItem {
  id: string;
  name: string;
  category: string;
  subcategory: string;
  path: string;
  sizeBytes: number;
  fileCount: number;
  safety: SafetyLevel;
  description: string;
  impact: string;
  defaultSelected: boolean;
  modifiedAtEpoch: number;
  warningNote?: string | null;
}

export interface SmartScanReport {
  platform: string;
  items: CleanupItem[];
  totalBytes: number;
  safeBytes: number;
  cautionBytes: number;
  durationMs: number;
}

export interface DevScanReport {
  items: CleanupItem[];
  totalBytes: number;
  runningEmulators: string[];
  unavailableSimulators: string[];
  scannedRoots: string[];
  durationMs: number;
}

export interface ExplorerEntry {
  name: string;
  path: string;
  sizeBytes: number;
  fileCount: number;
  isDir: boolean;
  isHidden: boolean;
  modifiedAtEpoch: number;
  protected: boolean;
}

export interface ExplorerReport {
  currentPath: string;
  parentPath: string | null;
  totalBytes: number;
  entries: ExplorerEntry[];
  durationMs: number;
}

export interface RecentFileEntry {
  name: string;
  path: string;
  parentDir: string;
  sizeBytes: number;
  modifiedAtEpoch: number;
}

export interface RecentDirSummary {
  name: string;
  path: string;
  totalBytes: number;
  fileCount: number;
  latestModifiedAtEpoch: number;
}

export interface RecentGrowthReport {
  rootPath: string;
  hours: number;
  minSizeBytes: number;
  totalBytes: number;
  files: RecentFileEntry[];
  topDirs: RecentDirSummary[];
  swapRecentBytes: number;
  swapRecentFiles: number;
  durationMs: number;
}

export interface CleanItemResult {
  path: string;
  success: boolean;
  freedBytes: number;
  error?: string | null;
}

export interface CleanReport {
  mode: DeleteMode;
  totalFreedBytes: number;
  succeeded: number;
  failed: number;
  results: CleanItemResult[];
}

export interface PathChildPreview {
  name: string;
  isDir: boolean;
  sizeBytes: number;
}

export interface PathInspectionContext {
  platform: string;
  path: string;
  name: string;
  isDir: boolean;
  exists: boolean;
  protected: boolean;
  sizeBytes: number;
  fileCount: number;
  modifiedAtEpoch: number;
  extension?: string | null;
  topChildren: PathChildPreview[];
  topExtensions: [string, number][];
  offlineHint: string;
}

export interface AiChatMessage {
  role: "user" | "assistant";
  content: string;
}

export interface AiConfig {
  providerId: string;
  baseUrl: string;
  apiKey: string;
  model: string;
}

export interface AskAiResponse {
  reply: string;
  model: string;
}

export interface LargeFileEntry {
  name: string;
  path: string;
  parentDir: string;
  sizeBytes: number;
  modifiedAtEpoch: number;
  extension: string;
  fileCategory: string;
  protected: boolean;
}

export interface LargeDirEntry {
  name: string;
  path: string;
  parentDir: string;
  sizeBytes: number;
  fileCount: number;
  modifiedAtEpoch: number;
  depth: number;
  protected: boolean;
}

export interface LargeItemsReport {
  rootPath: string;
  minSizeBytes: number;
  largeFiles: LargeFileEntry[];
  largeDirs: LargeDirEntry[];
  totalLargeFilesBytes: number;
  totalScannedFiles: number;
  durationMs: number;
}
