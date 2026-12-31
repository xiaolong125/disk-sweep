import { useEffect, useState } from "react";
import { Bot, Eye, EyeOff, ShieldCheck, X } from "lucide-react";
import type { AiConfig } from "../types";

export const AI_PRESETS: {
  id: string;
  label: string;
  baseUrl: string;
  model: string;
  needsKey: boolean;
  hint: string;
}[] = [
  {
    id: "deepseek",
    label: "DeepSeek",
    baseUrl: "https://api.deepseek.com/v1",
    model: "deepseek-chat",
    needsKey: true,
    hint: "性价比高、中文系统路径分析准确",
  },
  {
    id: "openai",
    label: "OpenAI",
    baseUrl: "https://api.openai.com/v1",
    model: "gpt-4o-mini",
    needsKey: true,
    hint: "响应快，兼容官方与中转地址",
  },
  {
    id: "gemini",
    label: "Gemini",
    baseUrl: "https://generativelanguage.googleapis.com/v1beta/openai",
    model: "gemini-3.5-flash-lite",
    needsKey: true,
    hint: "Google Gemini OpenAI 兼容接口（最新 Flash Lite）",
  },
  {
    id: "ollama",
    label: "本地 Ollama",
    baseUrl: "http://127.0.0.1:11434/v1",
    model: "qwen2.5:7b",
    needsKey: false,
    hint: "纯本地运行，无需 API Key，零数据出机",
  },
  {
    id: "custom",
    label: "自定义兼容接口",
    baseUrl: "",
    model: "",
    needsKey: true,
    hint: "任意 OpenAI Chat Completions 兼容服务",
  },
];

export const DEFAULT_AI_CONFIG: AiConfig = {
  providerId: "deepseek",
  baseUrl: "https://api.deepseek.com/v1",
  apiKey: "",
  model: "deepseek-chat",
};

export function isAiConfigured(cfg: AiConfig): boolean {
  if (!cfg.baseUrl.trim() || !cfg.model.trim()) return false;
  const isLocal =
    cfg.baseUrl.includes("127.0.0.1") ||
    cfg.baseUrl.includes("localhost") ||
    cfg.providerId === "ollama";
  return isLocal || cfg.apiKey.trim().length > 0;
}

interface AiSettingsModalProps {
  open: boolean;
  config: AiConfig;
  onSave: (config: AiConfig) => void;
  onClose: () => void;
}

export function AiSettingsModal({ open, config, onSave, onClose }: AiSettingsModalProps) {
  const [draft, setDraft] = useState<AiConfig>(config);
  const [showKey, setShowKey] = useState(false);

  useEffect(() => {
    if (open) setDraft(config);
  }, [open, config]);

  if (!open) return null;

  const applyPreset = (presetId: string) => {
    const preset = AI_PRESETS.find((p) => p.id === presetId);
    if (!preset) return;
    setDraft((prev) => ({
      providerId: preset.id,
      baseUrl: preset.id === "custom" ? prev.baseUrl : preset.baseUrl,
      model: preset.id === "custom" ? prev.model : preset.model,
      apiKey: preset.id === "ollama" ? "" : prev.apiKey,
    }));
  };

  const activePreset = AI_PRESETS.find((p) => p.id === draft.providerId);

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-xs p-4">
      <div className="w-full max-w-lg rounded-2xl border border-slate-200/80 dark:border-slate-700/80 bg-white dark:bg-[#181b22] shadow-2xl overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-200/70 dark:border-slate-800">
          <div className="flex items-center gap-2.5">
            <Bot className="w-5 h-5 text-indigo-500" />
            <div>
              <h3 className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                AI 磁盘顾问模型配置
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                支持所有 OpenAI Chat Completions 兼容接口与本地 Ollama
              </p>
            </div>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-4">
          <div className="space-y-1.5">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
              快速预设
            </label>
            <div className="flex flex-wrap gap-1.5">
              {AI_PRESETS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => applyPreset(p.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium transition-colors ${
                    draft.providerId === p.id
                      ? "bg-indigo-600 text-white"
                      : "bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/80 dark:hover:bg-slate-700"
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            {activePreset && (
              <p className="text-[11px] text-slate-400">{activePreset.hint}</p>
            )}
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
              API Base URL
            </label>
            <input
              value={draft.baseUrl}
              onChange={(e) => setDraft({ ...draft, baseUrl: e.target.value })}
              placeholder="https://api.deepseek.com/v1"
              className="w-full px-3 py-2 rounded-xl text-xs font-mono bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
              模型名称 (Model)
            </label>
            <input
              value={draft.model}
              onChange={(e) => setDraft({ ...draft, model: e.target.value })}
              placeholder="deepseek-chat / gpt-4o-mini / qwen2.5:7b"
              className="w-full px-3 py-2 rounded-xl text-xs font-mono bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
            />
          </div>

          <div className="space-y-1">
            <label className="text-xs font-medium text-slate-700 dark:text-slate-300">
              API Key {draft.providerId === "ollama" && <span className="text-slate-400">（本地 Ollama 可留空）</span>}
            </label>
            <div className="relative">
              <input
                type={showKey ? "text" : "password"}
                value={draft.apiKey}
                onChange={(e) => setDraft({ ...draft, apiKey: e.target.value })}
                placeholder={draft.providerId === "ollama" ? "本地模型无需填写" : "sk-..."}
                className="w-full pl-3 pr-9 py-2 rounded-xl text-xs font-mono bg-slate-50 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500/30"
              />
              <button
                type="button"
                onClick={() => setShowKey((s) => !s)}
                className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
              >
                {showKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
              </button>
            </div>
          </div>

          <div className="flex items-start gap-2 p-3 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/70 dark:border-emerald-800/60 text-[11px] text-emerald-800 dark:text-emerald-300">
            <ShieldCheck className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              隐私保护：配置仅保存在本机，且提问时仅发送<strong>路径名、体积与子项结构元数据</strong>，绝不读取或上传任何私密文件内容。
            </div>
          </div>
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 flex items-center justify-end gap-2">
          <button
            onClick={onClose}
            className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/60 dark:hover:bg-slate-800"
          >
            取消
          </button>
          <button
            onClick={() => {
              onSave(draft);
              onClose();
            }}
            className="px-4 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white"
          >
            保存配置
          </button>
        </div>
      </div>
    </div>
  );
}
