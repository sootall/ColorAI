import React, { useEffect, useRef, useState } from 'react';
import {
  Check,
  Lock,
  Send,
  Sparkles,
  Loader2,
  MessageSquare,
} from 'lucide-react';
import type {
  ChatMessage,
  ColorSwatch,
  PaletteProposal,
  QuestDefinition,
} from '../types';
import { getBestTextColorForBg } from '../utils/wcag';

interface ChatPanelProps {
  messages: ChatMessage[];
  activePalette: ColorSwatch[];
  activeProposalName?: string;
  quest?: QuestDefinition;
  sending: boolean;
  notice?: string | null;
  onSendMessage: (text: string) => Promise<void>;
  onSelectProposal: (proposal: PaletteProposal, messageId: string) => void;
}

const STUDIO_QUICK_PROMPTS = [
  '專題展覽視覺海報：希望專業簡潔但有記憶點，文字必須清晰好讀',
  '把整體色調改得更溫潤自然一點，降低飽和度',
  '保留目前鎖定色，加強點綴色與背景的對比度',
];

export const ChatPanel: React.FC<ChatPanelProps> = ({
  messages,
  activePalette,
  activeProposalName,
  quest,
  sending,
  notice,
  onSendMessage,
  onSelectProposal,
}) => {
  const [input, setInput] = useState('');
  const bottomRef = useRef<HTMLDivElement>(null);

  const lockedSwatches = activePalette.filter((s) => s.locked);
  const userTurnCount = messages.filter((m) => m.role === 'user').length;
  const quickPrompts = quest?.starterPrompts ?? STUDIO_QUICK_PROMPTS;

  useEffect(() => {
    bottomRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages.length, sending]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed || sending) return;
    setInput('');
    await onSendMessage(trimmed);
  };

  return (
    <section className="flex h-full flex-col overflow-hidden rounded-2xl border border-[#E6E3DC] bg-white shadow-xs">
      {/* Header */}
      <div className="flex items-center justify-between border-b border-[#ECEAE4] px-4 py-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#EEF5F2] text-[#2F6F5E]">
            <MessageSquare className="h-4 w-4" />
          </div>
          <div>
            <h2 className="text-sm font-semibold text-[#1A1A18]">對話式配色推薦</h2>
            <p className="text-[11px] text-[#62605A]">
              支援 5+ 輪自然語言修訂・已進行 {userTurnCount} 輪
            </p>
          </div>
        </div>
        <span className="rounded-full bg-[#F4F2ED] px-2.5 py-0.5 font-mono text-[11px] font-medium text-[#52504A]">
          F01 JSON
        </span>
      </div>

      {/* Quest constraint banner if in Quest mode */}
      {quest && (
        <div className="border-b border-[#F2DFCE] bg-[#FFF8F2] px-4 py-2.5 text-xs">
          <div className="flex items-center justify-between">
            <span className="font-semibold text-[#B85719]">
              委託目標：{quest.clientGoal}
            </span>
            <span className="rounded bg-white/80 px-1.5 py-0.5 text-[10px] font-medium text-[#9A4A16]">
              {quest.clientName}
            </span>
          </div>
          <p className="mt-1 text-[11px] leading-relaxed text-[#7C4725]">
            色彩限制：{quest.constraints.preferredHueDescription}
          </p>
        </div>
      )}

      {/* Messages feed */}
      <div className="flex-1 space-y-4 overflow-y-auto px-4 py-4">
        {messages.map((msg) => (
          <div
            key={msg.id}
            className={`flex flex-col ${msg.role === 'user' ? 'items-end' : 'items-start'}`}
          >
            <div
              className={`max-w-[92%] rounded-2xl px-3.5 py-2.5 text-xs leading-relaxed ${
                msg.role === 'user'
                  ? 'bg-[#1A1A18] text-white'
                  : 'border border-[#ECEAE4] bg-[#F8F7F4] text-[#262522]'
              }`}
            >
              <p className="whitespace-pre-line">{msg.content}</p>
              <div
                className={`mt-1.5 flex items-center gap-2 text-[10px] ${
                  msg.role === 'user' ? 'text-white/60' : 'text-[#8C8980]'
                }`}
              >
                <span className="font-mono">#{msg.id.slice(-4)}</span>
                {msg.provider && (
                  <span>
                    · {msg.provider === 'gemini' ? 'Gemini 模型' : '本機結構化引擎'}
                  </span>
                )}
              </div>
            </div>

            {/* Structured 3 Palette Proposals */}
            {msg.proposals && msg.proposals.length > 0 && (
              <div className="mt-2.5 w-full space-y-2.5">
                {msg.proposals.map((proposal) => {
                  const isApplied = activeProposalName === proposal.name;
                  return (
                    <div
                      key={proposal.id}
                      className={`rounded-xl border p-3 transition-all ${
                        isApplied
                          ? 'border-[#2F6F5E] bg-[#F4FAF7] ring-1 ring-[#2F6F5E]/20'
                          : 'border-[#E6E3DC] bg-white hover:border-[#C9C4B8]'
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2">
                        <div>
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-semibold text-[#1A1A18]">
                              {proposal.name}
                            </span>
                            <span className="rounded bg-[#F4F2ED] px-1.5 py-0.5 text-[10px] text-[#62605A]">
                              {proposal.swatches.length} 色
                            </span>
                          </div>
                          <p className="mt-0.5 text-[11px] text-[#62605A]">{proposal.mood}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => onSelectProposal(proposal, msg.id)}
                          className={`flex shrink-0 items-center gap-1 rounded-lg px-2.5 py-1 text-[11px] font-medium transition-colors ${
                            isApplied
                              ? 'bg-[#2F6F5E] text-white'
                              : 'bg-[#1A1A18] text-white hover:bg-[#2F6F5E]'
                          }`}
                        >
                          {isApplied ? (
                            <>
                              <Check className="h-3 w-3" />
                              使用中
                            </>
                          ) : (
                            '套用方案'
                          )}
                        </button>
                      </div>

                      {/* Swatch bar */}
                      <div className="mt-2.5 grid grid-cols-4 gap-1.5">
                        {proposal.swatches.map((sw) => (
                          <div
                            key={sw.id}
                            className="group relative overflow-hidden rounded-lg border border-black/8"
                          >
                            <div
                              className="flex h-10 flex-col justify-between p-1.5"
                              style={{
                                backgroundColor: sw.hex,
                                color: getBestTextColorForBg(sw.hex),
                              }}
                            >
                              <div className="flex items-center justify-between">
                                <span className="text-[9px] font-semibold opacity-85">
                                  {sw.role === 'PRIMARY'
                                    ? '主色'
                                    : sw.role === 'ACCENT'
                                      ? '點綴'
                                      : '輔色'}
                                </span>
                                {sw.locked && <Lock className="h-2.5 w-2.5" />}
                              </div>
                              <span className="font-mono text-[9px] font-medium">{sw.hex}</span>
                            </div>
                            <div className="truncate bg-white px-1.5 py-1 text-[10px] text-[#4A4842]">
                              {sw.targetBlock}
                            </div>
                          </div>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        ))}

        {sending && (
          <div className="flex items-center gap-2 rounded-xl border border-[#E6E3DC] bg-[#F8F7F4] px-3.5 py-2.5 text-xs text-[#52504A]">
            <Loader2 className="h-3.5 w-3.5 animate-spin text-[#2F6F5E]" />
            <span>正在生成 3 組結構化 JSON 色彩方案…</span>
          </div>
        )}

        {notice && (
          <div className="rounded-lg border border-[#E6E3DC] bg-[#FAF9F6] px-3 py-2 text-[11px] text-[#62605A]">
            {notice}
          </div>
        )}
        <div ref={bottomRef} />
      </div>

      {/* Locked Swatches indicator */}
      {lockedSwatches.length > 0 && (
        <div className="flex flex-wrap items-center gap-1.5 border-t border-[#ECEAE4] bg-[#F8F7F4] px-3.5 py-2">
          <span className="flex items-center gap-1 text-[11px] font-medium text-[#52504A]">
            <Lock className="h-3 w-3 text-[#2F6F5E]" />
            已鎖定保留：
          </span>
          {lockedSwatches.map((sw) => (
            <span
              key={sw.id}
              className="inline-flex items-center gap-1 rounded-full border border-[#DDD9CE] bg-white px-2 py-0.5 text-[10px] font-medium text-[#1A1A18]"
            >
              <span
                className="h-2.5 w-2.5 rounded-full border border-black/15"
                style={{ backgroundColor: sw.hex }}
              />
              {sw.name} <span className="font-mono text-[#62605A]">{sw.hex}</span>
            </span>
          ))}
        </div>
      )}

      {/* Quick prompt chips */}
      <div className="flex gap-1.5 overflow-x-auto border-t border-[#ECEAE4] px-3.5 py-2">
        {quickPrompts.map((prompt, i) => (
          <button
            key={i}
            type="button"
            disabled={sending}
            onClick={() => onSendMessage(prompt)}
            className="flex shrink-0 items-center gap-1 rounded-full border border-[#E2DFD7] bg-[#FAF9F6] px-2.5 py-1 text-[11px] text-[#4A4842] transition-colors hover:border-[#2F6F5E] hover:bg-[#EEF5F2] hover:text-[#2F6F5E] disabled:opacity-50"
          >
            <Sparkles className="h-3 w-3 shrink-0" />
            <span className="max-w-[200px] truncate">{prompt}</span>
          </button>
        ))}
      </div>

      {/* Input form */}
      <form
        onSubmit={handleSubmit}
        className="flex items-center gap-2 border-t border-[#ECEAE4] bg-white p-3"
      >
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          placeholder="描述設計情境或輸入微調指令（例：牆面更柔和、提高對比度）…"
          className="flex-1 rounded-xl border border-[#DFDCD4] bg-[#F8F7F4] px-3 py-2 text-xs text-[#1A1A18] placeholder-[#8C8980] outline-none transition-colors focus:border-[#2F6F5E] focus:bg-white"
        />
        <button
          type="submit"
          disabled={sending || !input.trim()}
          className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#2F6F5E] text-white transition-colors hover:bg-[#24594B] disabled:cursor-not-allowed disabled:opacity-45"
          aria-label="送出配色指令"
        >
          <Send className="h-4 w-4" />
        </button>
      </form>
    </section>
  );
};
