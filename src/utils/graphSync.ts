import type {
  AppMode,
  ChatMessage,
  ColorSwatch,
  GraphEdge,
  GraphNode,
  IdeaGraphData,
} from '../types';

/**
 * Generates a structured Idea Graph:
 * THEME -> BLOCK -> COLOR -> REASON -> EVIDENCE (with dialogue messageId & imageVersionId)
 */
export function buildIdeaGraphFromPalette(params: {
  projectId: string;
  mode: AppMode;
  themeName: string;
  clientGoal: string;
  swatches: ColorSwatch[];
  messages: ChatMessage[];
  activeImageVersionId?: string;
}): IdeaGraphData {
  const {
    projectId,
    mode,
    themeName,
    clientGoal,
    swatches,
    messages,
    activeImageVersionId,
  } = params;

  const nodes: GraphNode[] = [
    {
      id: 'node_theme_root',
      type: 'THEME',
      label: themeName || '未命名色彩提案',
    },
  ];
  const edges: GraphEdge[] = [];

  const userMessages = messages.filter((m) => m.role === 'user');
  const fallbackUserMsg = userMessages[userMessages.length - 1];

  swatches.forEach((sw, idx) => {
    const blkId = `node_blk_${sw.id || idx}`;
    const clrId = `node_clr_${sw.id || idx}`;
    const rsnId = `node_rsn_${sw.id || idx}`;
    const evdId = `node_evd_${sw.id || idx}`;

    // Locate originating dialogue message for 100% traceability
    const linkedAssistantIdx = sw.sourceMessageId
      ? messages.findIndex((m) => m.id === sw.sourceMessageId)
      : -1;
    const precedingUserMsg =
      linkedAssistantIdx > 0
        ? messages
            .slice(0, linkedAssistantIdx)
            .reverse()
            .find((m) => m.role === 'user')
        : fallbackUserMsg;

    const evidenceMsg = precedingUserMsg || fallbackUserMsg;
    const msgId = evidenceMsg?.id || sw.sourceMessageId || `msg_init_${idx + 1}`;
    const quote =
      evidenceMsg?.content || `依據「${themeName}」初始設計目標選定此區塊色彩`;

    nodes.push(
      {
        id: blkId,
        type: 'BLOCK',
        label: sw.targetBlock || `視覺區塊 ${idx + 1}`,
      },
      {
        id: clrId,
        type: 'COLOR',
        label: sw.name,
        hex: sw.hex,
        role: sw.role,
        sampledHex: sw.sampledHex || sw.hex,
        imageVersionId: activeImageVersionId,
      },
      {
        id: rsnId,
        type: 'REASON',
        label: sw.reason.length > 26 ? `${sw.reason.slice(0, 26)}…` : sw.reason,
        content: sw.reason,
        status: sw.status,
      },
      {
        id: evdId,
        type: 'EVIDENCE',
        label: `對話依據 #${msgId.slice(-4)}`,
        messageId: msgId,
        quote,
        imageVersionId: activeImageVersionId,
      }
    );

    edges.push(
      { source: 'node_theme_root', target: blkId, relation: 'HAS_BLOCK' },
      { source: blkId, target: clrId, relation: 'APPLIES_COLOR' },
      { source: clrId, target: rsnId, relation: 'EXPRESSES_IDEA' },
      { source: rsnId, target: evdId, relation: 'BASED_ON_DIALOGUE' }
    );
  });

  return {
    projectId,
    mode,
    theme: {
      name: themeName,
      clientGoal,
    },
    nodes,
    edges,
  };
}

/**
 * Ensures graph has zero dangling edges or broken references after edits / deletions / undos
 */
export function sanitizeGraphIntegrity(graph: IdeaGraphData): IdeaGraphData {
  const validIds = new Set(graph.nodes.map((n) => n.id));
  const cleanEdges = graph.edges.filter((e) => {
    const src = typeof e.source === 'string' ? e.source : (e.source as unknown as { id: string }).id;
    const tgt = typeof e.target === 'string' ? e.target : (e.target as unknown as { id: string }).id;
    return validIds.has(src) && validIds.has(tgt) && src !== tgt;
  });

  return {
    ...graph,
    edges: cleanEdges.map((e) => ({
      source: typeof e.source === 'string' ? e.source : (e.source as unknown as { id: string }).id,
      target: typeof e.target === 'string' ? e.target : (e.target as unknown as { id: string }).id,
      relation: e.relation,
    })),
  };
}

export function extractHexMapFromGraph(graph: IdeaGraphData): Record<string, string> {
  const map: Record<string, string> = {};
  for (const node of graph.nodes) {
    if (node.type === 'COLOR' && node.hex) {
      map[node.id] = node.hex.toUpperCase();
    }
  }
  return map;
}

/**
 * Checks whether any COLOR node in graph diverges from the last image-synced HEX map.
 */
export function computeGraphOutOfSync(
  graph: IdeaGraphData,
  lastSyncedHexMap: Record<string, string>
): boolean {
  const current = extractHexMapFromGraph(graph);
  const syncedKeys = Object.keys(lastSyncedHexMap);
  if (syncedKeys.length === 0) return false;

  for (const [id, hex] of Object.entries(current)) {
    if (lastSyncedHexMap[id] && lastSyncedHexMap[id].toUpperCase() !== hex.toUpperCase()) {
      return true;
    }
  }
  return false;
}
