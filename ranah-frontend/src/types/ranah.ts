export interface ToolCallTrace {
  tool: string;
  engine: string;
  duration_ms: number;
  summary: string;
}

export interface Citation {
  filename: string;
  section: string;
  source_type: string;
  score: number;
  excerpt: string;
}

export interface DLClassification {
  intent: string;
  intent_confidence: number;
  domain: string;
  domain_confidence: number;
  model: string;
}

export interface ChartPayload {
  type: 'bar' | 'line';
  title: string;
  categories: string[];
  series: { name: string; data: number[] }[];
}

export interface VisualPayload {
  type: 'systems_map' | 'data_analysis' | 'scenario' | 'program';
  data: any;
}

export interface ContextSufficiency {
  ready_for_mapping: boolean;
  score: number;
  location?: string | null;
  known: string[];
  missing: string[];
}

export interface MessageMetadata {
  provider?: string;
  classification?: DLClassification;
  tool_calls?: ToolCallTrace[];
  user_steps?: string[];
  citations?: Citation[];
  visual_payload?: VisualPayload | null;
  context_sufficiency?: ContextSufficiency | null;
  suggested_followups?: string[];
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  metadata?: MessageMetadata;
  created_at?: string;
}

export interface ConversationItem {
  id: string;
  title: string;
  created_at: string;
  message_count: number;
}

export interface KnowledgeDoc {
  id: string;
  filename: string;
  source_type: string;
  file_ext: string;
  chunk_count: number;
  char_count: number;
  topic: string;
  created_at: string;
}

export interface DatasetItem {
  id: string;
  name: string;
  filename: string;
  provenance: string;
  row_count: number;
  column_count: number;
  created_at: string;
}
