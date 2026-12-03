import React, { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import questDefs from '@data/quest_definitions.json';
import mockPresets from '@data/mock_presets.json';
import type {
  PaletteProposal,
  ProjectRecord,
  QuestDefinition,
} from '../types';
import {
  getActiveProjectId,
  listProjects,
  removeProject,
  saveProject,
  setActiveProjectId,
} from '../services/projectStorage';
import { checkBackendHealth, type BackendHealthStatus } from '../services/imageEditApi';
import { buildIdeaGraphFromPalette, extractHexMapFromGraph } from '../utils/graphSync';

interface ProjectContextValue {
  projects: ProjectRecord[];
  activeProject: ProjectRecord | null;
  loading: boolean;
  backendHealth: BackendHealthStatus;
  healthChecked: boolean;
  quests: QuestDefinition[];
  selectProject: (id: string) => void;
  updateActiveProject: (updater: (prev: ProjectRecord) => ProjectRecord) => Promise<void>;
  createQuestProject: (quest: QuestDefinition) => Promise<ProjectRecord>;
  createStudioProject: (name?: string, clientGoal?: string) => Promise<ProjectRecord>;
  deleteProjectById: (id: string) => Promise<void>;
  refreshProjects: () => Promise<void>;
}

const ProjectContext = createContext<ProjectContextValue | null>(null);

export const ProjectProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [projects, setProjects] = useState<ProjectRecord[]>([]);
  const [activeId, setActiveId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [healthChecked, setHealthChecked] = useState(false);
  const [backendHealth, setBackendHealth] = useState<BackendHealthStatus>({
    ok: false,
    geminiConfigured: false,
    chatModel: 'gemini-2.5-flash',
    imageModel: 'gemini-2.5-flash-image',
  });

  const projectsRef = useRef<ProjectRecord[]>([]);
  const activeIdRef = useRef<string | null>(null);
  projectsRef.current = projects;
  activeIdRef.current = activeId;

  const quests = questDefs as QuestDefinition[];

  const refreshProjects = useCallback(async () => {
    const all = await listProjects();
    projectsRef.current = all;
    setProjects(all);
    const savedActive = getActiveProjectId();
    if (savedActive && all.some((p) => p.id === savedActive)) {
      activeIdRef.current = savedActive;
      setActiveId(savedActive);
    } else if (all.length > 0) {
      activeIdRef.current = all[0].id;
      setActiveId(all[0].id);
      setActiveProjectId(all[0].id);
    }
  }, []);

  useEffect(() => {
    (async () => {
      try {
        await refreshProjects();
        const health = await checkBackendHealth();
        setBackendHealth(health);
        setHealthChecked(true);
      } finally {
        setLoading(false);
      }
    })();
  }, [refreshProjects]);

  const activeProject = projects.find((p) => p.id === activeId) ?? projects[0] ?? null;

  const selectProject = useCallback((id: string) => {
    activeIdRef.current = id;
    setActiveId(id);
    setActiveProjectId(id);
  }, []);

  const updateActiveProject = useCallback(
    async (updater: (prev: ProjectRecord) => ProjectRecord) => {
      const currentList = projectsRef.current;
      const currentActive =
        currentList.find((p) => p.id === activeIdRef.current) ?? currentList[0] ?? null;
      if (!currentActive) return;

      const nextDraft = updater(currentActive);
      const saved = await saveProject(nextDraft);
      const exists = projectsRef.current.some((p) => p.id === saved.id);
      const nextList = (
        exists
          ? projectsRef.current.map((p) => (p.id === saved.id ? saved : p))
          : [saved, ...projectsRef.current]
      ).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));

      projectsRef.current = nextList;
      activeIdRef.current = saved.id;
      setProjects(nextList);
      setActiveId(saved.id);
    },
    []
  );

  const createQuestProject = useCallback(async (quest: QuestDefinition) => {
    const now = new Date().toISOString();
    const id = `proj_${quest.id}_${Date.now()}`;
    const defaultPreset =
      quest.id === 'quest_skincare_002'
        ? (mockPresets as PaletteProposal[])[1]
        : (mockPresets as PaletteProposal[])[0];

    const initSwatches = defaultPreset.swatches.map((sw, idx) => ({
      ...sw,
      id: `sw_${id}_${idx}`,
      targetBlock: quest.targetBlocks[idx]?.label || sw.targetBlock,
      status: 'PENDING_CONFIRMATION' as const,
      sourceMessageId: `msg_quest_init_${id}`,
    }));

    const initMessages = [
      {
        id: `msg_quest_init_${id}`,
        role: 'assistant' as const,
        content: `歡迎承接「${quest.clientName}」的設計委託！\n委託目標：${quest.clientGoal}。\n限制方向：${quest.constraints.preferredHueDescription}。\n您可以點擊下方建議指令，或直接輸入您的色彩構想開始多輪對話修訂。`,
        timestamp: now,
        provider: 'preset-engine' as const,
      },
    ];

    const graph = buildIdeaGraphFromPalette({
      projectId: id,
      mode: 'QUEST',
      themeName: quest.title,
      clientGoal: quest.clientGoal,
      swatches: initSwatches,
      messages: initMessages,
      activeImageVersionId: `img_base_${id}`,
    });

    const record: ProjectRecord = {
      id,
      name: `${quest.clientName}・${quest.title}`,
      mode: 'QUEST',
      questId: quest.id,
      clientGoal: quest.clientGoal,
      createdAt: now,
      updatedAt: now,
      originalImageDataUrl: quest.baseImageUrl,
      imageVersions: [
        {
          id: `img_base_${id}`,
          createdAt: now,
          label: '委託原始基準圖',
          dataUrl: quest.baseImageUrl,
          paletteHexes: initSwatches.map((s) => s.hex),
        },
      ],
      activeImageVersionId: `img_base_${id}`,
      imageEditLogs: [],
      messages: initMessages,
      activePalette: initSwatches,
      activeProposalName: defaultPreset.name,
      graph,
      isOutOfSync: false,
      lastSyncedHexMap: extractHexMapFromGraph(graph),
    };

    const saved = await saveProject(record);
    const nextList = [saved, ...projectsRef.current];
    projectsRef.current = nextList;
    activeIdRef.current = saved.id;
    setProjects(nextList);
    setActiveId(saved.id);
    return saved;
  }, []);

  const createStudioProject = useCallback(
    async (name = '未命名自由創作提案', clientGoal = '建立具明確選色理由與視覺層次的設計提案') => {
      const now = new Date().toISOString();
      const id = `proj_studio_${Date.now()}`;
      const initPreset = (mockPresets as PaletteProposal[])[2];

      const initSwatches = initPreset.swatches.map((sw, idx) => ({
        ...sw,
        id: `sw_${id}_${idx}`,
        status: 'PENDING_CONFIRMATION' as const,
        sourceMessageId: `msg_studio_init_${id}`,
      }));

      const initMessages = [
        {
          id: `msg_studio_init_${id}`,
          role: 'assistant' as const,
          content:
            '已開啟全新自由創作 Studio！您可以上傳任何 JPG/PNG/WebP 照片，或直接以文字描述您的專題簡報、社群圖卡或海報情境，我將為您產出 3 組結構化色票方案。',
          timestamp: now,
          provider: 'preset-engine' as const,
        },
      ];

      const graph = buildIdeaGraphFromPalette({
        projectId: id,
        mode: 'STUDIO',
        themeName: name,
        clientGoal,
        swatches: initSwatches,
        messages: initMessages,
      });

      const record: ProjectRecord = {
        id,
        name,
        mode: 'STUDIO',
        clientGoal,
        createdAt: now,
        updatedAt: now,
        imageVersions: [],
        imageEditLogs: [],
        messages: initMessages,
        activePalette: initSwatches,
        activeProposalName: initPreset.name,
        graph,
        isOutOfSync: false,
        lastSyncedHexMap: extractHexMapFromGraph(graph),
      };

      const saved = await saveProject(record);
      const nextList = [saved, ...projectsRef.current];
      projectsRef.current = nextList;
      activeIdRef.current = saved.id;
      setProjects(nextList);
      setActiveId(saved.id);
      return saved;
    },
    []
  );

  const deleteProjectById = useCallback(
    async (id: string) => {
      await removeProject(id);
      await refreshProjects();
    },
    [refreshProjects]
  );

  return (
    <ProjectContext.Provider
      value={{
        projects,
        activeProject,
        loading,
        backendHealth,
        healthChecked,
        quests,
        selectProject,
        updateActiveProject,
        createQuestProject,
        createStudioProject,
        deleteProjectById,
        refreshProjects,
      }}
    >
      {children}
    </ProjectContext.Provider>
  );
};

export function useProjects(): ProjectContextValue {
  const ctx = useContext(ProjectContext);
  if (!ctx) throw new Error('useProjects must be used inside ProjectProvider');
  return ctx;
}
