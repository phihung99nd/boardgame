import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertOctagon, ArrowLeft, LogOut } from 'lucide-react';
import { BrutalButton, BrutalCard } from '@/shared/ui';

export interface GameErrorBoundaryProps {
  gameName: string;
  isHost: boolean;
  onReturnToLobby: () => void;
  onLeaveRoom: () => void;
  resetKey?: string | number;
  children: ReactNode;
}

interface GameErrorBoundaryState {
  hasError: boolean;
  errorMessage: string | null;
}

export class GameErrorBoundary extends Component<
  GameErrorBoundaryProps,
  GameErrorBoundaryState
> {
  state: GameErrorBoundaryState = {
    hasError: false,
    errorMessage: null,
  };

  static getDerivedStateFromError(error: Error): GameErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'Lỗi không xác định',
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo): void {
    console.error(
      `[GameErrorBoundary] Lỗi khi render game "${this.props.gameName}":`,
      error,
      errorInfo
    );
  }

  componentDidUpdate(prevProps: GameErrorBoundaryProps): void {
    if (
      this.state.hasError &&
      prevProps.resetKey !== this.props.resetKey
    ) {
      this.setState({ hasError: false, errorMessage: null });
    }
  }

  render(): ReactNode {
    if (!this.state.hasError) {
      return this.props.children;
    }

    const { gameName, isHost, onReturnToLobby, onLeaveRoom } = this.props;

    return (
      <div
        role="alert"
        className="flex h-full w-full items-center justify-center bg-bg p-4 sm:p-6"
      >
        <BrutalCard elevation="lg" className="w-full max-w-lg p-6 text-center">
          <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full border-[3px] border-border bg-danger text-danger-ink shadow-brutal">
            <AlertOctagon className="h-7 w-7" aria-hidden="true" />
          </div>

          <h2 className="mt-4 font-display text-xl sm:text-2xl font-bold tracking-tight text-ink">
            Bàn chơi gặp sự cố: {gameName}
          </h2>
          <p className="mt-2 text-sm text-ink-muted leading-relaxed">
            {isHost
              ? 'Giao diện trò chơi vừa phát sinh lỗi. Phòng chơi vẫn an toàn — bạn có thể đưa cả nhóm quay lại phòng chờ để chọn trò khác hoặc thử lại.'
              : 'Giao diện trò chơi vừa phát sinh lỗi. Bạn có thể chờ Chủ phòng đưa cả nhóm về phòng chờ hoặc rời phòng.'}
          </p>

          {this.state.errorMessage ? (
            <div className="mt-4 rounded-md border-2 border-border bg-surface-alt px-3 py-2 text-left font-mono text-xs text-ink break-words">
              {this.state.errorMessage}
            </div>
          ) : null}

          <div className="mt-5 flex flex-wrap items-center justify-center gap-3">
            {isHost ? (
              <BrutalButton variant="primary" onClick={onReturnToLobby}>
                <ArrowLeft className="h-4 w-4" aria-hidden="true" />
                <span>Quay lại phòng chờ</span>
              </BrutalButton>
            ) : null}
            <BrutalButton variant="danger" onClick={onLeaveRoom}>
              <LogOut className="h-4 w-4" aria-hidden="true" />
              <span>Rời phòng</span>
            </BrutalButton>
          </div>
        </BrutalCard>
      </div>
    );
  }
}
