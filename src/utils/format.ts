export function formatBytes(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return "0 B";
  const units = ["B", "KB", "MB", "GB", "TB"];
  const base = 1024;
  const idx = Math.min(Math.floor(Math.log(bytes) / Math.log(base)), units.length - 1);
  const val = bytes / Math.pow(base, idx);
  if (idx === 0) return `${Math.round(val)} B`;
  if (val >= 100) return `${val.toFixed(0)} ${units[idx]}`;
  if (val >= 10) return `${val.toFixed(1)} ${units[idx]}`;
  return `${val.toFixed(2)} ${units[idx]}`;
}

export function formatDuration(ms: number): string {
  if (ms < 1000) return `${ms} ms`;
  return `${(ms / 1000).toFixed(1)} s`;
}

export function formatEpochTime(epochSec: number): string {
  if (!epochSec) return "-";
  const d = new Date(epochSec * 1000);
  const now = Date.now();
  const diffSec = Math.floor((now - d.getTime()) / 1000);
  if (diffSec >= 0 && diffSec < 3600) {
    return `${Math.max(1, Math.floor(diffSec / 60))} 分钟前`;
  }
  if (diffSec >= 0 && diffSec < 86400) {
    return `${Math.floor(diffSec / 3600)} 小时前`;
  }
  const mm = String(d.getMonth() + 1).padStart(2, "0");
  const dd = String(d.getDate()).padStart(2, "0");
  const hh = String(d.getHours()).padStart(2, "0");
  const mi = String(d.getMinutes()).padStart(2, "0");
  return `${mm}-${dd} ${hh}:${mi}`;
}

export function shortenHomePath(fullPath: string, homeDir?: string): string {
  if (homeDir && fullPath.startsWith(homeDir)) {
    return `~${fullPath.slice(homeDir.length)}`;
  }
  return fullPath;
}
