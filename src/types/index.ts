export type ColorRole = 'PRIMARY' | 'SECONDARY' | 'ACCENT';
export type ReasonStatus = 'PENDING_CONFIRMATION' | 'CONFIRMED';
export type AppMode = 'QUEST' | 'STUDIO';

export interface ColorSwatch {
  id: string;
  name: string;
  hex: string; // Must match ^#([A-Fa-f0-9]{6})$
  role: ColorRole;
  targetBlock: string;
  reason: string;
  status: ReasonStatus;
  locked?: boolean;
  sourceMessageId?: string;
  sampledHex?: string;
}

export interface PaletteProposal {
  id: string;
  name: string;
  mood: string;
  summary: string;
  swatches: ColorSwatch[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  timestamp: string;
  proposals?: PaletteProposal[];
  provider?: 'gemini' | 'preset-engine';
  lockedSnapshot?: string[];
}

export interface QuestTargetBlock {
  id: string;
  label: string;
  description: string;
}

export interface QuestDefinition {
  id: string;
  title: string;
  category: string;
  difficulty: string;
  estimatedMinutes: number;
  clientName: string;
  clientBrief: string;
  clientGoal: string;
  baseImageUrl: string;
  targetBlocks: QuestTargetBlock[];
  constraints: {
    preferredHueFamilies: string[];
    preferredHueDescription: string;
    maxSaturation: number;
    minContrastRatio: number;
    requiredRoles: ColorRole[];
  };
  scoringWeights: {
    constraintMatch: number;
    readability: number;
    roleCompleteness: number;
    rationaleIntegrity: number;
  };
  starterPrompts: string[];
}

export interface ImageEditAttemptLog {
  id: string;
  timestamp: string;
  status: 'SUCCESS' | 'FAILED';
  attempts: number;
  durationMs: number;
  promptSummary: string;
  errorCode?: string;
  errorMessage?: string;
  paletteSnapshot: { hex: string; role: ColorRole; targetBlock: string }[];
}

export interface ImageVersion {
  id: string;
  createdAt: string;
  label: string;
  dataUrl: string;
  paletteHexes: string[];
  promptUsed?: string;
}

export type GraphNodeType = 'THEME' | 'BLOCK' | 'COLOR' | 'REASON' | 'EVIDENCE';

export interface GraphNode {
  id: string;
  type: GraphNodeType;
  label: string;
  hex?: string;
  role?: ColorRole;
  sampledHex?: string;
  content?: string;
  status?: ReasonStatus;
  messageId?: string;
  quote?: string;
  imageVersionId?: string;
}

export type GraphEdgeRelation =
  | 'HAS_BLOCK'
  | 'APPLIES_COLOR'
  | 'EXPRESSES_IDEA'
  | 'BASED_ON_DIALOGUE';

export interface GraphEdge {
  source: string;
  target: string;
  relation: GraphEdgeRelation;
}

export interface IdeaGraphData {
  projectId: string;
  mode: AppMode;
  theme: {
    name: string;
    clientGoal: string;
  };
  nodes: GraphNode[];
  edges: GraphEdge[];
}

export interface QuestEvaluationScore {
  totalScore: number;
  dimensions: {
    constraintMatch: { score: number; weight: number; feedback: string };
    readability: { score: number; weight: number; bestContrast: number; feedback: string };
    roleCompleteness: { score: number; weight: number; feedback: string };
    rationaleIntegrity: { score: number; weight: number; confirmedCount: number; totalCount: number; feedback: string };
  };
  qualitativeNote: string;
  evaluatedAt: string;
}

export interface ProjectRecord {
  id: string;
  name: string;
  mode: AppMode;
  questId?: string;
  clientGoal: string;
  createdAt: string;
  updatedAt: string;
  originalImageDataUrl?: string;
  editedImageDataUrl?: string;
  imageVersions: ImageVersion[];
  activeImageVersionId?: string;
  imageEditLogs: ImageEditAttemptLog[];
  messages: ChatMessage[];
  activePalette: ColorSwatch[];
  activeProposalName?: string;
  graph: IdeaGraphData;
  isOutOfSync: boolean;
  lastSyncedHexMap: Record<string, string>;
  evaluation?: QuestEvaluationScore;
}
