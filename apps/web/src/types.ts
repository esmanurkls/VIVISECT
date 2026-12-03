export type ServiceName = 'CheckoutService' | 'InventoryService' | 'OrdersService';

export type FrameStatus = 'ok' | 'warning' | 'error' | 'healed';

export type AppMode = 'RECORDED' | 'REPLAY' | 'LIVE';

export type ScenePhase =
  | 'PREVIEW_HEALTHY'
  | 'RUNNING'
  | 'COLLISION_CRUMBLING'
  | 'FUEL_DEPLETED'
  | 'EXORCISING'
  | 'HEALED';

export interface CheckpointFrame {
  id: string;
  seq: number;
  runId?: string;
  tMs: number;
  traceId: string;
  reqLabel: string;
  service: ServiceName | string;
  stage: string;
  snapshot: {
    orderId?: string;
    sku?: string;
    stock?: number;
    readStock?: number;
    afterStock?: number;
    reason?: string;
    statusCode?: number;
    lock?: string;
    line?: number;
    [key: string]: unknown;
  };
  status: FrameStatus;
  file?: string | null;
  line?: number | null;
}

export interface SourceExcerpt {
  file: string;
  isPatched: boolean;
  lines: Array<{ line: number; text: string }>;
}

export interface RunRecord {
  runId: string;
  runType: 'before' | 'after';
  acceptedCount: number;
  rejectedCount: number;
  finalStock: number;
  testPassed: boolean;
  durationMs: number;
  frames: CheckpointFrame[];
  observedEvidence: string[];
  firstInconsistency?: {
    service: string;
    message: string;
    observedAtMs: number;
    frameId: string;
    line: number | null;
  } | null;
  probableCause?: string;
  sourceExcerpt?: SourceExcerpt | null;
  testOutput?: string;
}

export interface RecordedCaseBundle {
  generatedAt: string;
  scenario: string;
  sku: string;
  before: RunRecord;
  after: RunRecord;
}
