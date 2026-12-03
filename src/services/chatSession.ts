import type {
  AppMode,
  ChatMessage,
  ColorSwatch,
  PaletteProposal,
  QuestDefinition,
} from '../types';
import { isValidHex } from '../utils/wcag';

export interface SendChatParams {
  message: string;
  history: ChatMessage[];
  lockedSwatches: ColorSwatch[];
  currentPalette: ColorSwatch[];
  mode: AppMode;
  quest?: QuestDefinition;
  imageDataUrl?: string;
}

export interface SendChatResponse {
  assistantMessage: string;
  proposals: PaletteProposal[];
  provider: 'gemini' | 'preset-engine';
  notice?: string;
  messageId: string;
}

export async function sendPaletteChat(params: SendChatParams): Promise<SendChatResponse> {
  const messageId = `msg_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;

  const response = await fetch('/api/chat', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({
      message: params.message,
      messageId,
      history: params.history.map((m) => ({ role: m.role, content: m.content })),
      lockedSwatches: params.lockedSwatches,
      currentPalette: params.currentPalette,
      mode: params.mode,
      questContext: params.quest
        ? {
            title: params.quest.title,
            clientGoal: params.quest.clientGoal,
            preferredHueDescription: params.quest.constraints.preferredHueDescription,
            targetBlocks: params.quest.targetBlocks,
          }
        : undefined,
      imageDataUrl: params.imageDataUrl,
    }),
  });

  if (!response.ok) {
    const err = await response.json().catch(() => ({ error: '無法連線至後端配色代理服務' }));
    throw new Error(err.error || `配色服務回應錯誤 (HTTP ${response.status})`);
  }

  const data = (await response.json()) as {
    assistantMessage: string;
    proposals: PaletteProposal[];
    provider: 'gemini' | 'preset-engine';
    notice?: string;
  };

  // Client-side guard: enforce strict HEX regex and PENDING_CONFIRMATION on unlocked AI suggestions
  const validatedProposals: PaletteProposal[] = (data.proposals || []).map((p) => ({
    ...p,
    swatches: (p.swatches || []).map((sw) => ({
      ...sw,
      hex: isValidHex(sw.hex) ? sw.hex.toUpperCase() : '#8FA38B',
      status: sw.locked && sw.status === 'CONFIRMED' ? 'CONFIRMED' : 'PENDING_CONFIRMATION',
      sourceMessageId: sw.sourceMessageId || messageId,
    })),
  }));

  return {
    assistantMessage: data.assistantMessage,
    proposals: validatedProposals,
    provider: data.provider || 'preset-engine',
    notice: data.notice,
    messageId,
  };
}
