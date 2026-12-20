import type { ChatMessage, QuickReaction } from './room';

export type ProtocolEvent =
  | {
      type: 'ROOM_SYNC';
      payload: {
        reason?: string;
        triggeredBySeatId?: string;
      };
    }
  | {
      type: 'SEAT_KICKED';
      payload: {
        targetSeatId: string;
        reason?: string;
      };
    }
  | {
      type: 'PLAYER_ACTION';
      payload: {
        actionId: string;
        actorSeatId: string;
        payload: unknown;
        clientStateVersion: number;
      };
    }
  | {
      type: 'STATE_SYNC';
      payload: {
        stateVersion: number;
        gameState: unknown;
        lastActorSeatId: string | null;
        actionId?: string;
      };
    }
  | {
      type: 'ACTION_REJECTED';
      payload: {
        actionId: string;
        targetSeatId: string;
        reason: string;
      };
    }
  | {
      type: 'CHAT_MESSAGE';
      payload: ChatMessage;
    }
  | {
      type: 'QUICK_REACTION';
      payload: QuickReaction;
    };

export interface PresenceState {
  seatId: string;
  onlineAt: string;
}

export interface RoomTransport {
  connect(roomId: string, seatId: string): Promise<void>;
  disconnect(): Promise<void>;
  send(event: ProtocolEvent): Promise<void>;
  onEvent(listener: (event: ProtocolEvent) => void): () => void;
  onPresenceChange(listener: (onlineSeatIds: string[]) => void): () => void;
  getOnlineSeatIds(): string[];
}
