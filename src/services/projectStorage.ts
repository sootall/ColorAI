import schemaGraphSample from '@data/schema_graph.json';
import mockPresets from '@data/mock_presets.json';
import type { IdeaGraphData, PaletteProposal, ProjectRecord } from '../types';
import {
  idbDeleteProject,
  idbGetAllProjects,
  idbGetProject,
  idbPutProject,
} from '../utils/indexedDb';
import { extractHexMapFromGraph, sanitizeGraphIntegrity } from '../utils/graphSync';

const ACTIVE_PROJECT_KEY = 'colorverse_active_project_id';

export function getActiveProjectId(): string | null {
  return localStorage.getItem(ACTIVE_PROJECT_KEY);
}

export function setActiveProjectId(id: string): void {
  localStorage.setItem(ACTIVE_PROJECT_KEY, id);
}

export function createSeedCafeProject(): ProjectRecord {
  const now = new Date().toISOString();
  const samplePreset = (mockPresets as PaletteProposal[])[0];
  const sampleGraph = schemaGraphSample as IdeaGraphData;

  const swatches = samplePreset.swatches.map((s, idx) => ({
    ...s,
    status: idx < 3 ? ('CONFIRMED' as const) : ('PENDING_CONFIRMATION' as const),
    sourceMessageId: `msg_00${idx + 3}`,
  }));

  return {
    id: 'proj_cafe_quest_001',
    name: '森隅手沖咖啡室・空間改造提案',
    mode: 'QUEST',
    questId: 'quest_cafe_001',
    clientGoal: '安靜、自然、採光柔和',
    createdAt: now,
    updatedAt: now,
    originalImageDataUrl: '/assets/quests/cafe_quest_base.jpg',
    imageVersions: [
      {
        id: 'img_ver_001',
        createdAt: now,
        label: '原始空間基準照',
        dataUrl: '/assets/quests/cafe_quest_base.jpg',
        paletteHexes: swatches.map((s) => s.hex),
      },
    ],
    activeImageVersionId: 'img_ver_001',
    imageEditLogs: [],
    messages: [
      {
        id: 'msg_003',
        role: 'user',
        content: '牆面希望更接近自然植物的鼠尾草綠，營造靜謐放鬆感',
        timestamp: now,
      },
      {
        id: 'msg_004',
        role: 'user',
        content: '保留溫潤原木質感搭配柔和窗光，菜單字體要清楚好讀',
        timestamp: now,
      },
      {
        id: 'msg_005',
        role: 'assistant',
        content:
          '已依據「安靜、自然、採光柔和」整理自然原木森息配色，並將各區塊色彩理由連結至對話依據。您可以繼續微調或直接檢視 3D 理念圖譜。',
        timestamp: now,
        provider: 'preset-engine',
        proposals: [samplePreset],
      },
    ],
    activePalette: swatches,
    activeProposalName: samplePreset.name,
    graph: sampleGraph,
    isOutOfSync: false,
    lastSyncedHexMap: extractHexMapFromGraph(sampleGraph),
  };
}

export async function ensureSeedProject(): Promise<ProjectRecord[]> {
  const existing = await idbGetAllProjects();
  if (existing.length > 0) return existing;
  const seed = createSeedCafeProject();
  await idbPutProject(seed);
  setActiveProjectId(seed.id);
  return [seed];
}

export async function listProjects(): Promise<ProjectRecord[]> {
  return ensureSeedProject();
}

export async function loadProject(id: string): Promise<ProjectRecord | undefined> {
  return idbGetProject(id);
}

export async function saveProject(project: ProjectRecord): Promise<ProjectRecord> {
  const updated: ProjectRecord = {
    ...project,
    graph: sanitizeGraphIntegrity(project.graph),
    updatedAt: new Date().toISOString(),
  };
  await idbPutProject(updated);
  setActiveProjectId(updated.id);
  return updated;
}

export async function removeProject(id: string): Promise<void> {
  await idbDeleteProject(id);
}

/**
 * Exports full project package (including image DataURLs/Blobs, dialogue history, graph JSON, logs)
 */
export function exportProjectBundle(project: ProjectRecord): void {
  const bundle = {
    format: 'COLORVERSE_2_PROJECT_BUNDLE',
    version: '2.0.0',
    exportedAt: new Date().toISOString(),
    project,
  };
  const blob = new Blob([JSON.stringify(bundle, null, 2)], {
    type: 'application/json',
  });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  const safeName = project.name.replace(/[^\w\u4e00-\u9fa5-]+/g, '_');
  link.href = url;
  link.download = `${safeName || project.id}.colorverse.json`;
  link.click();
  URL.revokeObjectURL(url);
}

/**
 * Imports and validates a full COLORVERSE 2.0 JSON project bundle
 */
export async function importProjectBundle(file: File): Promise<ProjectRecord> {
  const text = await file.text();
  const parsed = JSON.parse(text) as {
    format?: string;
    project?: ProjectRecord;
  };

  const incoming: ProjectRecord | undefined =
    parsed.format === 'COLORVERSE_2_PROJECT_BUNDLE'
      ? parsed.project
      : (parsed as unknown as ProjectRecord);

  if (!incoming || !incoming.name || !incoming.graph || !Array.isArray(incoming.graph.nodes)) {
    throw new Error('無效的 COLORVERSE 2.0 專案包格式（缺少必要圖譜或專案欄位）。');
  }

  const imported: ProjectRecord = {
    ...incoming,
    id: `proj_imp_${Date.now()}`,
    updatedAt: new Date().toISOString(),
    graph: sanitizeGraphIntegrity(incoming.graph),
  };

  await idbPutProject(imported);
  setActiveProjectId(imported.id);
  return imported;
}
