import { useCallback, useEffect, useRef, useState } from "react";
import {
  Bot,
  FolderOpen,
  Lock,
  RefreshCw,
  Send,
  Settings2,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
} from "lucide-react";
import { askAiAboutPath, inspectPathForAi } from "../api";
import type { AiChatMessage, AiConfig, PathInspectionContext } from "../types";
import { formatBytes, shortenHomePath } from "../utils/format";
import { isAiConfigured } from "./AiSettingsModal";
import type { PendingCleanTarget } from "./ConfirmCleanModal";

interface AiAdvisorDrawerProps {
  targetPath: string | null;
  aiConfig: AiConfig;
  homeDir?: string;
  onClose: () => void;
  onOpenSettings: () => void;
  onReveal: (path: string) => void;
  onRequestClean: (targets: PendingCleanTarget[]) => void;
}

const QUICK_PROMPTS = [
  "这是什么？可以安全删除吗？",
  "删除后会影响已安装的软件或代码吗？",
  "里面有哪些子目录可以删、哪些建议保留？",
];

export function AiAdvisorDrawer({
  targetPath,
  aiConfig,
  homeDir,
  onClose,
  onOpenSettings,
  onReveal,
  onRequestClean,
}: AiAdvisorDrawerProps) {
  const [context, setContext] = useState<PathInspectionContext | null>(null);
  const [inspecting, setInspecting] = useState(false);
  const [messages, setMessages] = useState<AiChatMessage[]>([]);
  const [input, setInput] = useState("");
  const [thinking, setThinking] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [usedModel, setUsedModel] = useState<string | null>(null);
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const configured = isAiConfigured(aiConfig);

  const sendMessage = useCallback(
    async (
      userText: string,
      ctxOverride?: PathInspectionContext,
      historyOverride?: AiChatMessage[]
    ) => {
      const activeCtx = ctxOverride ?? context;
      if (!activeCtx || !userText.trim()) return;

      const baseHistory = historyOverride ?? messages;
      const nextMessages: AiChatMessage[] = [
        ...baseHistory,
        { role: "user", content: userText.trim() },
      ];
      setMessages(nextMessages);
      setInput("");
      setError(null);

      if (!isAiConfigured(aiConfig)) {
        setError("尚未配置 AI 模型 API Key（或本地 Ollama），请点击右上角「配置模型」。");
        return;
      }

      setThinking(true);
      try {
        const res = await askAiAboutPath(aiConfig, activeCtx, nextMessages);
        setUsedModel(res.model);
        setMessages((prev) => [...prev, { role: "assistant", content: res.reply }]);
      } catch (err) {
        setError(String(err));
      } finally {
        setThinking(false);
      }
    },
    [aiConfig, context, messages]
  );

  // Inspect path whenever targetPath changes
  useEffect(() => {
    if (!targetPath) {
      setContext(null);
      setMessages([]);
      setError(null);
      setUsedModel(null);
      return;
    }

    let cancelled = false;
    setInspecting(true);
    setContext(null);
    setMessages([]);
    setError(null);
    setUsedModel(null);

    inspectPathForAi(targetPath)
      .then((ctx) => {
        if (cancelled) return;
        setContext(ctx);
        setInspecting(false);
        // Auto-diagnose on open if AI is already configured
        if (isAiConfigured(aiConfig) && ctx.exists) {
          const initQuestion = "请分析这个路径是什么、能不能删除、删除后有什么影响，以及建议怎么操作。";
          setThinking(true);
          const initMessages: AiChatMessage[] = [{ role: "user", content: initQuestion }];
          setMessages(initMessages);
          askAiAboutPath(aiConfig, ctx, initMessages)
            .then((res) => {
              if (cancelled) return;
              setUsedModel(res.model);
              setMessages([...initMessages, { role: "assistant", content: res.reply }]);
            })
            .catch((err) => {
              if (!cancelled) setError(String(err));
            })
            .finally(() => {
              if (!cancelled) setThinking(false);
            });
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setInspecting(false);
          setError(`读取路径信息失败: ${String(err)}`);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [targetPath, aiConfig]);

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, thinking, error]);

  if (!targetPath) return null;

  return (
    <div className="fixed inset-0 z-40 flex justify-end bg-black/25 backdrop-blur-[1px]">
      <div className="w-full max-w-lg h-full bg-white dark:bg-[#161920] border-l border-slate-200 dark:border-slate-800 shadow-2xl flex flex-col">
        {/* Header */}
        <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/50 border border-indigo-200/70 dark:border-indigo-800/60 flex items-center justify-center">
              <Bot className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            </div>
            <div>
              <div className="text-sm font-semibold text-slate-900 dark:text-slate-100">
                AI 清理顾问
              </div>
              <div className="text-[10px] text-slate-400">
                {usedModel ? `模型: ${usedModel}` : configured ? `已配置: ${aiConfig.model}` : "未配置模型（当前显示离线预判）"}
              </div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            <button
              onClick={onOpenSettings}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg text-[11px] font-medium bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-200 hover:bg-slate-200/70 dark:hover:bg-slate-700"
            >
              <Settings2 className="w-3.5 h-3.5" />
              配置模型
            </button>
            <button
              onClick={onClose}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Body */}
        <div ref={scrollRef} className="flex-1 overflow-y-auto p-4 space-y-3.5">
          {/* Path Inspection Metadata Card */}
          <div className="rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5 space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div className="min-w-0">
                <div className="text-xs font-semibold text-slate-900 dark:text-slate-100 flex items-center gap-1.5">
                  <span className="truncate">{context?.name ?? "正在体检路径..."}</span>
                  {context?.protected && (
                    <span className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded bg-rose-100 dark:bg-rose-950/60 text-rose-700 dark:text-rose-300 text-[10px]">
                      <Lock className="w-2.5 h-2.5" />
                      系统保护
                    </span>
                  )}
                </div>
                <div className="text-[11px] font-mono text-slate-500 dark:text-slate-400 break-all mt-0.5">
                  {shortenHomePath(targetPath, homeDir)}
                </div>
              </div>
              {context && (
                <div className="text-right shrink-0 tabular-nums">
                  <div className="text-sm font-bold text-slate-900 dark:text-slate-100">
                    {formatBytes(context.sizeBytes)}
                  </div>
                  <div className="text-[10px] text-slate-400">
                    {context.isDir ? `${context.fileCount.toLocaleString()} 文件` : "单文件"}
                  </div>
                </div>
              )}
            </div>

            {inspecting && (
              <div className="flex items-center gap-2 text-xs text-slate-500">
                <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-500" />
                正在安全采集目录结构与元数据...
              </div>
            )}

            {context && context.topChildren.length > 0 && (
              <div className="space-y-1">
                <div className="text-[10px] font-medium text-slate-400">
                  主要子项预览（作为 AI 分析上下文）
                </div>
                <div className="flex flex-wrap gap-1">
                  {context.topChildren.slice(0, 8).map((c) => (
                    <span
                      key={c.name}
                      className="px-1.5 py-0.5 rounded bg-white dark:bg-slate-800 border border-slate-200/70 dark:border-slate-700 text-[10px] font-mono text-slate-600 dark:text-slate-300"
                    >
                      {c.name}
                      {c.sizeBytes > 0 ? ` (${formatBytes(c.sizeBytes)})` : ""}
                    </span>
                  ))}
                </div>
              </div>
            )}

            {/* Offline heuristic hint */}
            {context && (
              <div className="rounded-lg bg-white dark:bg-slate-800/80 border border-slate-200/70 dark:border-slate-700/70 px-2.5 py-2 text-xs text-slate-700 dark:text-slate-200">
                <span className="font-semibold text-indigo-600 dark:text-indigo-400">
                  本地快速预判：
                </span>
                {context.offlineHint}
              </div>
            )}

            {/* Quick actions for this path */}
            {context && context.exists && (
              <div className="flex items-center justify-between pt-1">
                <div className="flex items-center gap-1 text-[10px] text-slate-400">
                  <ShieldCheck className="w-3 h-3 text-emerald-500" />
                  仅发送结构元数据，不读文件内容
                </div>
                <div className="flex items-center gap-1.5">
                  <button
                    onClick={() => onReveal(context.path)}
                    className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-700"
                  >
                    <FolderOpen className="w-3 h-3" />
                    Finder
                  </button>
                  {!context.protected && (
                    <button
                      onClick={() =>
                        onRequestClean([
                          {
                            name: context.name,
                            path: context.path,
                            sizeBytes: context.sizeBytes,
                          },
                        ])
                      }
                      className="inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-medium bg-rose-50 dark:bg-rose-950/40 border border-rose-200/70 dark:border-rose-800/60 text-rose-600 dark:text-rose-400 hover:bg-rose-100 dark:hover:bg-rose-900/40"
                    >
                      <Trash2 className="w-3 h-3" />
                      清理此项
                    </button>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Unconfigured banner */}
          {!configured && (
            <div className="rounded-xl border border-indigo-200/80 dark:border-indigo-800/60 bg-indigo-50/60 dark:bg-indigo-950/25 p-3.5 space-y-2 text-xs">
              <div className="font-semibold text-indigo-800 dark:text-indigo-300 flex items-center gap-1.5">
                <Sparkles className="w-4 h-4" />
                开启 AI 深度问答与多轮追问
              </div>
              <p className="text-indigo-700/90 dark:text-indigo-300/80 leading-relaxed">
                配置 DeepSeek / OpenAI / Gemini 或本地 Ollama 后，AI 会结合目录结构告诉你它具体是什么、删了有什么副作用，并支持继续追问你的使用场景。
              </p>
              <button
                onClick={onOpenSettings}
                className="px-3 py-1.5 rounded-lg text-xs font-semibold bg-indigo-600 hover:bg-indigo-500 text-white"
              >
                立即配置 AI 模型
              </button>
            </div>
          )}

          {/* Chat messages */}
          <div className="space-y-3">
            {messages.map((msg, idx) => (
              <div
                key={idx}
                className={`flex ${msg.role === "user" ? "justify-end" : "justify-start"}`}
              >
                <div
                  className={`max-w-[90%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed whitespace-pre-wrap ${
                    msg.role === "user"
                      ? "bg-indigo-600 text-white rounded-br-sm"
                      : "bg-slate-100 dark:bg-slate-800/90 text-slate-800 dark:text-slate-100 rounded-bl-sm border border-slate-200/60 dark:border-slate-700/60"
                  }`}
                >
                  {msg.content}
                </div>
              </div>
            ))}

            {thinking && (
              <div className="flex justify-start">
                <div className="rounded-2xl rounded-bl-sm px-3.5 py-2.5 bg-slate-100 dark:bg-slate-800/90 text-xs text-slate-500 flex items-center gap-2">
                  <RefreshCw className="w-3.5 h-3.5 animate-spin text-indigo-500" />
                  AI 正在结合路径元数据分析...
                </div>
              </div>
            )}

            {error && (
              <div className="rounded-xl border border-rose-200 dark:border-rose-800/60 bg-rose-50/70 dark:bg-rose-950/30 p-3 text-xs text-rose-700 dark:text-rose-300">
                {error}
              </div>
            )}
          </div>
        </div>

        {/* Quick prompts + Input Footer */}
        <div className="p-3.5 border-t border-slate-200/80 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 space-y-2.5">
          <div className="flex flex-wrap gap-1.5">
            {QUICK_PROMPTS.map((q) => (
              <button
                key={q}
                disabled={thinking || inspecting || !context}
                onClick={() => sendMessage(q)}
                className="px-2.5 py-1 rounded-full text-[11px] bg-white dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 disabled:opacity-40 transition-colors"
              >
                {q}
              </button>
            ))}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              sendMessage(input);
            }}
            className="flex items-center gap-2"
          >
            <input
              value={input}
              onChange={(e) => setInput(e.target.value)}
              disabled={thinking || inspecting || !context}
              placeholder="继续追问，例如：我不调试只看日志能删吗？"
              className="flex-1 px-3.5 py-2 rounded-xl text-xs bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:ring-2 focus:ring-indigo-500/30 disabled:opacity-50"
            />
            <button
              type="submit"
              disabled={thinking || inspecting || !input.trim() || !context}
              className="p-2 rounded-xl bg-indigo-600 hover:bg-indigo-500 text-white disabled:opacity-40 transition-colors"
              title="发送"
            >
              <Send className="w-4 h-4" />
            </button>
          </form>
        </div>
      </div>
    </div>
  );
}
