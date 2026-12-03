import type { ColorSwatch, ImageEditAttemptLog } from '../types';
import { resolveAssetUrl } from '../utils/assetUrl';

export interface BackendHealthStatus {
  ok: boolean;
  geminiConfigured: boolean;
  chatModel: string;
  imageModel: string;
}

export async function checkBackendHealth(): Promise<BackendHealthStatus> {
  try {
    const res = await fetch('/api/health');
    if (!res.ok) throw new Error('Health check failed');
    return (await res.json()) as BackendHealthStatus;
  } catch {
    return {
      ok: false,
      geminiConfigured: false,
      chatModel: 'unknown',
      imageModel: 'unknown',
    };
  }
}

/**
 * Converts a local static asset URL (e.g. /assets/quests/cafe_quest_base.jpg) into a Base64 Data URL
 * so it can be uploaded securely to /api/image-edit and persisted inside IndexedDB project packages.
 */
export async function urlToDataUrl(url: string): Promise<string> {
  if (url.startsWith('data:image/')) return url;
  const resolved = resolveAssetUrl(url) || url;
  const response = await fetch(resolved);
  if (!response.ok) throw new Error(`無法讀取範例影像：${url}`);
  const blob = await response.blob();
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onloadend = () => resolve(String(reader.result));
    reader.onerror = () => reject(new Error('影像編碼轉換失敗'));
    reader.readAsDataURL(blob);
  });
}

export interface SemanticRecolorResult {
  success: boolean;
  editedImageDataUrl?: string;
  log: ImageEditAttemptLog;
  promptUsed?: string;
  errorMessage?: string;
}

/**
 * Calls the secure backend proxy `/api/image-edit` for fully automatic semantic photo recoloring.
 * Strictly avoids any frontend Canvas fake tinting or manual mask workarounds (AGENTS.md 5.3).
 */
export async function requestSemanticRecolor(params: {
  imageDataUrl: string;
  palette: ColorSwatch[];
  themeName?: string;
  instructions?: string;
  maxRetries?: number;
}): Promise<SemanticRecolorResult> {
  const startedAt = Date.now();
  const ensuredDataUrl = await urlToDataUrl(params.imageDataUrl);
  const paletteSnapshot = params.palette.map((s) => ({
    hex: s.hex,
    role: s.role,
    targetBlock: s.targetBlock,
  }));

  try {
    const res = await fetch('/api/image-edit', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        imageDataUrl: ensuredDataUrl,
        palette: params.palette,
        themeName: params.themeName,
        instructions: params.instructions,
        maxRetries: params.maxRetries ?? 2,
      }),
    });

    const data = (await res.json()) as {
      success?: boolean;
      editedImageDataUrl?: string;
      attempts?: number;
      durationMs?: number;
      promptUsed?: string;
      errorCode?: string;
      errorMessage?: string;
    };

    if (res.ok && data.success && data.editedImageDataUrl) {
      return {
        success: true,
        editedImageDataUrl: data.editedImageDataUrl,
        promptUsed: data.promptUsed,
        log: {
          id: `edit_${Date.now()}`,
          timestamp: new Date().toISOString(),
          status: 'SUCCESS',
          attempts: data.attempts ?? 1,
          durationMs: data.durationMs ?? Date.now() - startedAt,
          promptSummary: params.palette.map((p) => `${p.targetBlock}:${p.hex}`).join(' / '),
          paletteSnapshot,
        },
      };
    }

    return {
      success: false,
      promptUsed: data.promptUsed,
      errorMessage: data.errorMessage || '改色服務暫時無法完成，原圖已安全保留。',
      log: {
        id: `edit_${Date.now()}`,
        timestamp: new Date().toISOString(),
        status: 'FAILED',
        attempts: data.attempts ?? 1,
        durationMs: data.durationMs ?? Date.now() - startedAt,
        promptSummary: params.palette.map((p) => `${p.targetBlock}:${p.hex}`).join(' / '),
        errorCode: data.errorCode || `HTTP_${res.status}`,
        errorMessage: data.errorMessage || '改色請求未成功，系統保留原圖。',
        paletteSnapshot,
      },
    };
  } catch (error) {
    const msg =
      error instanceof Error
        ? `無法連線至後端改色代理（${error.message}），原圖已保留。`
        : '網路異常導致改色失敗，原圖已保留。';
    return {
      success: false,
      errorMessage: msg,
      log: {
        id: `edit_${Date.now()}`,
        timestamp: new Date().toISOString(),
        status: 'FAILED',
        attempts: 1,
        durationMs: Date.now() - startedAt,
        promptSummary: params.palette.map((p) => `${p.targetBlock}:${p.hex}`).join(' / '),
        errorCode: 'NETWORK_ERROR',
        errorMessage: msg,
        paletteSnapshot,
      },
    };
  }
}
