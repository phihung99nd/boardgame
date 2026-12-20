import type { ComponentType } from 'react';
import type { ThemePalette } from '../theme';
import type { BotDifficulty } from './player';

export interface GameManifest<TConfig = Record<string, unknown>> {
  id: string;
  name: string;
  shortDescription: string;
  rulesSummary: string[];
  minPlayers: 2 | 3 | 4;
  maxPlayers: 2 | 3 | 4;
  estimatedMinutes: number;
  tags: string[];
  supportsBots: boolean;
  botDifficulties?: BotDifficulty[];
  renderMode?: '2d' | '3d';
  defaultConfig: TConfig;
  isInternalDemo?: boolean;
}

export interface GamePlayer {
  seatId: string;
  seatIndex: number;
  displayName: string;
  avatarId: string;
  isBot: boolean;
  botDifficulty?: BotDifficulty;
}

export interface GamePhaseStatus {
  status: 'playing' | 'finished';
  /** Danh sách seatId được phép hành động ở trạng thái hiện tại. */
  activeSeatIds: string[];
  winnerSeatIds?: string[];
  resultSummary?: string;
}

export interface GameEngine<TState, TAction, TConfig = Record<string, unknown>> {
  /** Khởi tạo trạng thái ván mới. Phải thuần túy & xác định dựa trên rngSeed. */
  createInitialState(params: {
    players: GamePlayer[];
    config: TConfig;
    rngSeed: number;
  }): TState;

  /** Kiểm tra nước đi có hợp lệ không. Không được sửa đổi state. */
  validateAction(
    state: TState,
    action: TAction,
    actorSeatId: string
  ): { valid: true } | { valid: false; reason: string };

  /** Áp dụng nước đi và trả về state mới (immutable, serialize được sang JSON). */
  applyAction(state: TState, action: TAction, actorSeatId: string): TState;

  /** Cho bộ khung & Bot Runner biết ai đang tới lượt và ván đã kết thúc chưa. */
  getPhaseStatus(state: TState): GamePhaseStatus;

  /** Tùy chọn: lọc trạng thái hiển thị cho từng góc nhìn người chơi. */
  getPlayerView?(state: TState, viewerSeatId: string): TState;
}

export interface GameBotAdapter<TState, TAction> {
  /** Chọn nước đi cho Bot. Khai báo async để dễ mở rộng thuật toán nặng hoặc LLM. */
  chooseAction(params: {
    state: TState;
    botSeatId: string;
    difficulty: BotDifficulty;
    rngSeed: number;
    signal: AbortSignal;
  }): Promise<TAction | null>;
}

export interface GameBoardProps<TState, TAction, TConfig = Record<string, unknown>> {
  state: TState;
  players: GamePlayer[];
  mySeatId: string;
  phaseStatus: GamePhaseStatus;
  config: TConfig;
  isHost: boolean;
  theme: ThemePalette;
  dispatchAction: (action: TAction) => Promise<{ ok: boolean; reason?: string }>;
}

export interface GameModule<
  TState = unknown,
  TAction = unknown,
  TConfig = Record<string, unknown>,
> {
  manifest: GameManifest<TConfig>;
  engine: GameEngine<TState, TAction, TConfig>;
  bot?: GameBotAdapter<TState, TAction>;
  BoardComponent: ComponentType<GameBoardProps<TState, TAction, TConfig>>;
  ConfigEditor?: ComponentType<{
    config: TConfig;
    onChange: (next: TConfig) => void;
    disabled: boolean;
  }>;
}
