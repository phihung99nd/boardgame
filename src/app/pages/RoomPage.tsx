import {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
  type FormEvent,
} from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import {
  AVATARS,
  isValidRoomCode,
  normalizeRoomCode,
  validateNickname,
  type BotDifficulty,
  type ChatMessage,
  type GameModule,
  type ProtocolEvent,
  type QuickReaction,
  type QuickReactionEmoji,
  type Room,
  type RoomTransport,
  type Seat,
} from '@/core';
import { BotRunner } from '@/platform/bot/bot-runner';
import {
  MatchController,
  type MatchSnapshot,
} from '@/platform/match/match-controller';
import { profileStorage } from '@/platform/profile/profile-storage';
import { PresenceHostManager } from '@/platform/room/presence-host-manager';
import {
  SupabaseRoomService,
  type RoomService,
} from '@/platform/room/room-service';
import { SupabaseRoomTransport } from '@/platform/room/supabase-transport';
import { gameRegistry, type GameRegistry } from '@/registry/game-registry';
import {
  BrutalBadge,
  BrutalButton,
  BrutalCard,
  BrutalInput,
  BrutalModal,
} from '@/shared/ui';
import { AvatarPicker } from '@/app/components/AvatarPicker';
import { GameShell } from '@/app/components/GameShell';
import { LobbyView } from '@/app/components/LobbyView';
import { ThemeSwitcher } from '@/app/components/ThemeSwitcher';
import { useAppStore } from '@/app/store/useAppStore';

const defaultRoomService = new SupabaseRoomService();
const defaultCreateTransport = (): RoomTransport => new SupabaseRoomTransport();

export interface RoomPageProps {
  roomService?: RoomService;
  createTransport?: () => RoomTransport;
  registry?: GameRegistry;
}

function getNextSeed(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buffer = new Uint32Array(1);
    crypto.getRandomValues(buffer);
    return (buffer[0] % 0x7ffffffe) + 1;
  }
  return (Date.now() % 0x7ffffffe) + 1;
}

export function RoomPage({
  roomService = defaultRoomService,
  createTransport = defaultCreateTransport,
  registry = gameRegistry,
}: RoomPageProps) {
  const { code } = useParams<{ code: string }>();
  const navigate = useNavigate();
  const normalizedCode = normalizeRoomCode(code ?? '');

  const profile = useAppStore((state) => state.profile);
  const setProfile = useAppStore((state) => state.setProfile);
  const tabSession = useAppStore((state) => state.tabSession);
  const setPendingRedirectPath = useAppStore(
    (state) => state.setPendingRedirectPath
  );
  const room = useAppStore((state) => state.room);
  const seats = useAppStore((state) => state.seats);
  const onlineSeatIds = useAppStore((state) => state.onlineSeatIds);
  const messages = useAppStore((state) => state.messages);
  const reactions = useAppStore((state) => state.reactions);
  const setRoomSnapshot = useAppStore((state) => state.setRoomSnapshot);
  const setRoom = useAppStore((state) => state.setRoom);
  const setOnlineSeatIds = useAppStore((state) => state.setOnlineSeatIds);
  const addMessage = useAppStore((state) => state.addMessage);
  const addReaction = useAppStore((state) => state.addReaction);
  const clearRoomState = useAppStore((state) => state.clearRoomState);
  const showToast = useAppStore((state) => state.showToast);

  // Invite-gate profile modal state
  const [modalNickname, setModalNickname] = useState('');
  const [modalAvatarId, setModalAvatarId] = useState(AVATARS[0].id);
  const [modalNicknameError, setModalNicknameError] = useState<string | null>(null);

  // Join & module loading state
  const [mySeatId, setMySeatId] = useState<string | null>(null);
  const [joining, setJoining] = useState(false);
  const [joinError, setJoinError] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [loadedModule, setLoadedModule] = useState<GameModule | null>(null);
  const [moduleLoading, setModuleLoading] = useState(false);
  const [transport, setTransport] = useState<RoomTransport | null>(null);
  const [matchSnapshot, setMatchSnapshot] = useState<MatchSnapshot<unknown> | null>(
    null
  );
  const [errorResetKey, setErrorResetKey] = useState(0);

  // Mutable refs for event handlers & long-lived controllers
  const roomRef = useRef<Room | null>(room);
  const seatsRef = useRef<Seat[]>(seats);
  const mySeatIdRef = useRef<string | null>(mySeatId);
  const transportRef = useRef<RoomTransport | null>(transport);
  const createTransportRef = useRef(createTransport);
  const reconnectedRef = useRef(false);
  const intentionallyLeftRef = useRef(false);
  const matchControllerRef = useRef<MatchController<unknown, unknown> | null>(null);
  const botRunnerRef = useRef<BotRunner<unknown, unknown> | null>(null);
  const presenceManagerRef = useRef<PresenceHostManager | null>(null);

  roomRef.current = room;
  seatsRef.current = seats;
  mySeatIdRef.current = mySeatId;
  transportRef.current = transport;
  createTransportRef.current = createTransport;

  const registryVersion = useSyncExternalStore(
    (onStoreChange) =>
      registry.subscribe ? registry.subscribe(onStoreChange) : () => undefined,
    () => (registry.getVersion ? registry.getVersion() : 0),
    () => 0
  );
  const manifests = useMemo(() => {
    void registryVersion;
    return registry.listManifests();
  }, [registry, registryVersion]);

  // Redirect path for invite link opened without profile
  useEffect(() => {
    if (!profile && normalizedCode) {
      setPendingRedirectPath(`/room/${normalizedCode}`);
    }
  }, [profile, normalizedCode, setPendingRedirectPath]);

  const leaveToHome = useCallback(
    (toastMessage?: string, tone: 'info' | 'warning' | 'danger' = 'info') => {
      intentionallyLeftRef.current = true;
      presenceManagerRef.current?.stop();
      presenceManagerRef.current = null;
      botRunnerRef.current?.stop();
      botRunnerRef.current = null;
      matchControllerRef.current?.stop();
      matchControllerRef.current = null;

      const currentTransport = transportRef.current;
      transportRef.current = null;
      if (currentTransport) {
        void currentTransport.disconnect();
      }

      profileStorage.setActiveRoomCode(null);
      clearRoomState();
      if (toastMessage) {
        showToast(toastMessage, tone);
      }
      navigate('/', { replace: true });
    },
    [clearRoomState, navigate, showToast]
  );

  const safeBroadcast = useCallback(async (event: ProtocolEvent) => {
    const activeTransport = transportRef.current;
    if (!activeTransport) return;
    try {
      await activeTransport.send(event);
    } catch {
      // Non-fatal broadcast error
    }
  }, []);

  const refreshRoomSnapshot = useCallback(
    async (reason?: string, triggeredBySeatId?: string) => {
      const currentRoom = roomRef.current;
      const currentSeatId = mySeatIdRef.current;
      if (!currentRoom || !currentSeatId || intentionallyLeftRef.current) {
        return;
      }

      try {
        const snapshot = await roomService.getRoomSnapshot(currentRoom.id);
        if (intentionallyLeftRef.current) {
          return;
        }
        if (!snapshot) {
          leaveToHome('Phòng chơi đã được đóng.', 'info');
          return;
        }

        const stillSeated = snapshot.seats.some((seat) => seat.id === currentSeatId);
        if (!stillSeated) {
          leaveToHome('Bạn không còn ở trong phòng này.', 'warning');
          return;
        }

        const prevStatus = currentRoom.status;

        roomRef.current = snapshot.room;
        seatsRef.current = snapshot.seats;
        setRoomSnapshot(snapshot.room, snapshot.seats);
        presenceManagerRef.current?.refresh();

        if (
          prevStatus === 'playing' &&
          snapshot.room.status === 'lobby' &&
          triggeredBySeatId !== currentSeatId
        ) {
          if (reason === 'match_aborted_player_left') {
            showToast(
              'Có người chơi rời phòng nên ván đấu đã tạm dừng và quay về phòng chờ.',
              'warning'
            );
          } else {
            showToast('Chủ phòng đã đưa cả phòng quay về phòng chờ.', 'info');
          }
        }

        const controller = matchControllerRef.current;
        if (snapshot.room.status === 'playing' && controller) {
          if (snapshot.room.hostSeatId === currentSeatId) {
            if (!controller.isHostMode()) {
              const localSnap = controller.getSnapshot();
              const dbState = snapshot.room.gameState;
              const dbVersion = snapshot.room.stateVersion;
              const localIsAhead =
                localSnap !== null && localSnap.stateVersion > dbVersion;
              const nextState = localIsAhead ? localSnap.state : dbState;
              const nextVersion = localIsAhead
                ? localSnap.stateVersion
                : dbVersion;

              if (nextState !== null) {
                controller.promoteToHost(nextState, nextVersion);
                if (localIsAhead) {
                  controller.persistCurrentState(dbVersion);
                  void safeBroadcast({
                    type: 'STATE_SYNC',
                    payload: {
                      stateVersion: nextVersion,
                      gameState: nextState,
                      lastActorSeatId: null,
                    },
                  });
                }
                showToast('Bạn đã trở thành Chủ phòng.', 'info');
              }
            }
          } else {
            if (controller.isHostMode()) {
              controller.demoteFromHost();
            }
            const localSnap = controller.getSnapshot();
            if (
              snapshot.room.gameState !== null &&
              localSnap !== null &&
              snapshot.room.stateVersion > localSnap.stateVersion
            ) {
              controller.syncExternalState(
                snapshot.room.gameState,
                snapshot.room.stateVersion
              );
            }
          }
        }
      } catch (err) {
        console.warn('[RoomPage] Không thể đồng bộ phòng:', err);
      }
    },
    [leaveToHome, roomService, safeBroadcast, setRoomSnapshot, showToast]
  );

  // Join / Reconnect when profile is ready
  useEffect(() => {
    if (!profile) {
      return;
    }

    if (!isValidRoomCode(normalizedCode)) {
      setJoinError(
        'Mã phòng không hợp lệ. Mã phòng phải gồm đúng 6 ký tự (không chứa 0, O, 1, I, L).'
      );
      setJoining(false);
      return;
    }

    let cancelled = false;
    intentionallyLeftRef.current = false;
    if (roomRef.current && roomRef.current.code !== normalizedCode) {
      mySeatIdRef.current = null;
      roomRef.current = null;
      seatsRef.current = [];
      setMySeatId(null);
      clearRoomState();
    }
    setJoining(true);
    setJoinError(null);
    setActionError(null);

    void roomService
      .joinRoomByCode({
        code: normalizedCode,
        displayName: profile.nickname,
        avatarId: profile.avatarId,
        sessionId: tabSession.sessionId,
        sessionSecret: tabSession.sessionSecret,
      })
      .then((result) => {
        if (cancelled) return;
        reconnectedRef.current = result.reconnected;
        mySeatIdRef.current = result.seat.id;
        roomRef.current = result.room;
        seatsRef.current = result.seats;
        setMySeatId(result.seat.id);
        setRoomSnapshot(result.room, result.seats);
        profileStorage.setActiveRoomCode(result.room.code);
      })
      .catch((err) => {
        if (cancelled) return;
        setJoinError(
          err instanceof Error
            ? err.message
            : 'Không thể tham gia phòng. Vui lòng kiểm tra lại mã phòng.'
        );
      })
      .finally(() => {
        if (!cancelled) {
          setJoining(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [
    profile,
    normalizedCode,
    roomService,
    setRoomSnapshot,
    clearRoomState,
    tabSession.sessionId,
    tabSession.sessionSecret,
  ]);

  // Connect Realtime transport & PresenceHostManager once joined
  const activeRoomId =
    room && room.code === normalizedCode ? room.id : null;
  useEffect(() => {
    if (!activeRoomId || !mySeatId) {
      return;
    }

    let cancelled = false;
    const nextTransport = createTransportRef.current();
    transportRef.current = nextTransport;
    setTransport(nextTransport);

    const unsubscribePresence = nextTransport.onPresenceChange((ids) => {
      if (!cancelled) {
        setOnlineSeatIds(ids);
      }
    });

    const unsubscribeEvents = nextTransport.onEvent((event) => {
      if (cancelled || intentionallyLeftRef.current) {
        return;
      }

      switch (event.type) {
        case 'ROOM_SYNC':
          void refreshRoomSnapshot(
            event.payload.reason,
            event.payload.triggeredBySeatId
          );
          break;

        case 'SEAT_KICKED':
          if (event.payload.targetSeatId === mySeatId) {
            leaveToHome(
              event.payload.reason || 'Bạn đã bị chủ phòng mời ra khỏi phòng.',
              'warning'
            );
          }
          break;

        case 'CHAT_MESSAGE':
          addMessage(event.payload);
          break;

        case 'QUICK_REACTION':
          addReaction(event.payload);
          break;

        case 'ACTION_REJECTED':
          if (event.payload.targetSeatId === mySeatId) {
            showToast(event.payload.reason, 'warning');
          }
          break;

        default:
          break;
      }
    });

    const presenceManager = new PresenceHostManager({
      roomId: activeRoomId,
      mySeatId,
      sessionSecret: tabSession.sessionSecret,
      transport: nextTransport,
      roomService,
      getRoomState: () => {
        const currentRoom = roomRef.current;
        const selectedId = currentRoom?.selectedGameId ?? null;
        const supportsBots = selectedId
          ? (registry.getManifest(selectedId)?.supportsBots ?? false)
          : false;
        return {
          hostSeatId: currentRoom?.hostSeatId ?? mySeatId,
          status: currentRoom?.status ?? 'lobby',
          seats: seatsRef.current,
          gameSupportsBots: supportsBots,
        };
      },
      onHostChanged: (newHostSeatId) => {
        if (cancelled || intentionallyLeftRef.current) return;
        if (newHostSeatId === mySeatId) {
          void refreshRoomSnapshot('host_migrated_local', mySeatId);
          return;
        }
        const currentRoom = roomRef.current;
        if (currentRoom && currentRoom.hostSeatId !== newHostSeatId) {
          const updatedRoom = { ...currentRoom, hostSeatId: newHostSeatId };
          roomRef.current = updatedRoom;
          setRoom(updatedRoom);
        }
        matchControllerRef.current?.demoteFromHost();
      },
      onRoomChanged: () => {
        if (!cancelled) {
          void refreshRoomSnapshot();
        }
      },
    });
    presenceManagerRef.current = presenceManager;

    void nextTransport
      .connect(activeRoomId, mySeatId)
      .then(() => {
        if (cancelled || intentionallyLeftRef.current) return;
        presenceManager.start();
        if (!reconnectedRef.current) {
          void nextTransport
            .send({
              type: 'ROOM_SYNC',
              payload: { reason: 'player_joined', triggeredBySeatId: mySeatId },
            })
            .catch(() => undefined);
        }
      })
      .catch((err) => {
        if (cancelled || intentionallyLeftRef.current) return;
        setActionError(
          err instanceof Error
            ? `Không thể kết nối realtime: ${err.message}`
            : 'Không thể kết nối kênh realtime của phòng.'
        );
      });

    return () => {
      cancelled = true;
      presenceManager.stop();
      if (presenceManagerRef.current === presenceManager) {
        presenceManagerRef.current = null;
      }
      unsubscribePresence();
      unsubscribeEvents();
      if (transportRef.current === nextTransport) {
        transportRef.current = null;
      }
      void nextTransport.disconnect();
    };
  }, [
    activeRoomId,
    mySeatId,
    registry,
    roomService,
    tabSession.sessionSecret,
    setOnlineSeatIds,
    setRoom,
    addMessage,
    addReaction,
    showToast,
    leaveToHome,
    refreshRoomSnapshot,
  ]);

  // Lazy-load selected game module whenever room.selectedGameId or registry visibility changes
  const selectedGameId = room?.selectedGameId ?? null;
  useEffect(() => {
    if (!selectedGameId || !registry.hasGame(selectedGameId)) {
      setLoadedModule(null);
      setModuleLoading(false);
      return;
    }

    let cancelled = false;
    setModuleLoading(true);
    void registry
      .loadModule(selectedGameId)
      .then((mod) => {
        if (!cancelled) {
          setLoadedModule(mod);
        }
      })
      .catch(() => {
        if (!cancelled) {
          setLoadedModule(null);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setModuleLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [selectedGameId, registry, registryVersion]);

  // Start / stop MatchController & BotRunner for active match
  const roomStatus = room?.status ?? 'lobby';
  const hasMatchingModule =
    loadedModule !== null && loadedModule.manifest.id === selectedGameId;

  useEffect(() => {
    if (
      !activeRoomId ||
      !mySeatId ||
      !transport ||
      roomStatus !== 'playing' ||
      !hasMatchingModule ||
      !loadedModule
    ) {
      botRunnerRef.current?.stop();
      botRunnerRef.current = null;
      matchControllerRef.current?.stop();
      matchControllerRef.current = null;
      setMatchSnapshot(null);
      return;
    }

    const initialRoom = roomRef.current;
    if (!initialRoom || initialRoom.gameState === null) {
      return;
    }

    const controller = new MatchController<unknown, unknown>({
      module: loadedModule,
      transport,
      mySeatId,
      persistSnapshot: async (expectedVersion, nextState, nextVersion) => {
        const res = await roomService.persistGameSnapshot({
          roomId: activeRoomId,
          hostSeatId: mySeatId,
          sessionSecret: tabSession.sessionSecret,
          expectedVersion,
          nextState,
          nextVersion,
        });
        roomRef.current = res.room;
        setRoom(res.room);
      },
    });

    const unsubscribeMatch = controller.subscribe((snapshot) => {
      setMatchSnapshot(snapshot);
    });

    controller.start(
      initialRoom.gameState,
      initialRoom.stateVersion,
      initialRoom.hostSeatId === mySeatId
    );
    matchControllerRef.current = controller;

    const botRunner = new BotRunner<unknown, unknown>({
      module: loadedModule,
      controller,
      getSeats: () => seatsRef.current,
      isHost: () => roomRef.current?.hostSeatId === mySeatId,
      onBotError: (message) => {
        showToast(`Lỗi Bot: ${message}`, 'danger');
      },
    });
    botRunner.start();
    botRunnerRef.current = botRunner;

    return () => {
      botRunner.stop();
      if (botRunnerRef.current === botRunner) {
        botRunnerRef.current = null;
      }
      unsubscribeMatch();
      controller.stop();
      if (matchControllerRef.current === controller) {
        matchControllerRef.current = null;
      }
    };
  }, [
    activeRoomId,
    mySeatId,
    transport,
    roomStatus,
    hasMatchingModule,
    loadedModule,
    roomService,
    tabSession.sessionSecret,
    setRoom,
    showToast,
  ]);

  function handleConfirmProfile(event: FormEvent) {
    event.preventDefault();
    const check = validateNickname(modalNickname);
    if (!check.valid) {
      setModalNicknameError(check.reason);
      return;
    }
    setModalNicknameError(null);
    setProfile({ nickname: check.value, avatarId: modalAvatarId });
    setPendingRedirectPath(null);
  }

  async function handleSelectGame(gameId: string) {
    const currentRoom = roomRef.current;
    if (!currentRoom || !mySeatId) return;
    const manifest = registry.getManifest(gameId);
    if (!manifest) return;

    setBusy(true);
    setActionError(null);
    try {
      const snapshot = await roomService.updateLobbySettings({
        roomId: currentRoom.id,
        hostSeatId: mySeatId,
        sessionSecret: tabSession.sessionSecret,
        selectedGameId: manifest.id,
        gameConfig: { ...manifest.defaultConfig },
        isPublic: currentRoom.isPublic,
        gameMaxPlayers: manifest.maxPlayers,
        gameSupportsBots: manifest.supportsBots,
      });
      setRoomSnapshot(snapshot.room, snapshot.seats);
      await safeBroadcast({
        type: 'ROOM_SYNC',
        payload: { reason: 'game_selected', triggeredBySeatId: mySeatId },
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Không thể đổi trò chơi.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleUpdateConfig(nextConfig: Record<string, unknown>) {
    const currentRoom = roomRef.current;
    if (!currentRoom || !mySeatId || !currentRoom.selectedGameId) return;
    const manifest = registry.getManifest(currentRoom.selectedGameId);
    if (!manifest) return;

    setActionError(null);
    try {
      const snapshot = await roomService.updateLobbySettings({
        roomId: currentRoom.id,
        hostSeatId: mySeatId,
        sessionSecret: tabSession.sessionSecret,
        selectedGameId: manifest.id,
        gameConfig: nextConfig,
        isPublic: currentRoom.isPublic,
        gameMaxPlayers: manifest.maxPlayers,
        gameSupportsBots: manifest.supportsBots,
      });
      setRoomSnapshot(snapshot.room, snapshot.seats);
      await safeBroadcast({
        type: 'ROOM_SYNC',
        payload: { reason: 'config_updated', triggeredBySeatId: mySeatId },
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Không thể cập nhật thiết lập trò chơi.'
      );
    }
  }

  async function handleTogglePublic(isPublic: boolean) {
    const currentRoom = roomRef.current;
    if (!currentRoom || !mySeatId) return;
    const manifest = currentRoom.selectedGameId
      ? registry.getManifest(currentRoom.selectedGameId)
      : null;

    setBusy(true);
    setActionError(null);
    try {
      const snapshot = await roomService.updateLobbySettings({
        roomId: currentRoom.id,
        hostSeatId: mySeatId,
        sessionSecret: tabSession.sessionSecret,
        selectedGameId: currentRoom.selectedGameId,
        gameConfig: currentRoom.gameConfig,
        isPublic,
        gameMaxPlayers: manifest?.maxPlayers ?? currentRoom.maxPlayers,
        gameSupportsBots: manifest?.supportsBots ?? false,
      });
      setRoomSnapshot(snapshot.room, snapshot.seats);
      await safeBroadcast({
        type: 'ROOM_SYNC',
        payload: { reason: 'visibility_updated', triggeredBySeatId: mySeatId },
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Không thể đổi chế độ phòng.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleToggleReady() {
    const currentRoom = roomRef.current;
    if (!currentRoom || !mySeatId) return;
    const me = seatsRef.current.find((seat) => seat.id === mySeatId);
    if (!me) return;

    setBusy(true);
    setActionError(null);
    try {
      const snapshot = await roomService.toggleReady({
        roomId: currentRoom.id,
        seatId: mySeatId,
        sessionSecret: tabSession.sessionSecret,
        isReady: !me.isReady,
      });
      setRoomSnapshot(snapshot.room, snapshot.seats);
      await safeBroadcast({
        type: 'ROOM_SYNC',
        payload: { reason: 'ready_changed', triggeredBySeatId: mySeatId },
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Không thể cập nhật trạng thái sẵn sàng.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleAddBot(difficulty: BotDifficulty) {
    const currentRoom = roomRef.current;
    if (!currentRoom || !mySeatId) return;

    const existingBots = seatsRef.current.filter((seat) => seat.isBot).length;
    const diffLabel = difficulty === 'easy' ? 'Dễ' : 'Thường';

    setBusy(true);
    setActionError(null);
    try {
      const snapshot = await roomService.addBot({
        roomId: currentRoom.id,
        hostSeatId: mySeatId,
        sessionSecret: tabSession.sessionSecret,
        difficulty,
        displayName: `Bot ${diffLabel} ${existingBots + 1}`,
        avatarId: 'robot',
      });
      setRoomSnapshot(snapshot.room, snapshot.seats);
      await safeBroadcast({
        type: 'ROOM_SYNC',
        payload: { reason: 'bot_added', triggeredBySeatId: mySeatId },
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể thêm Bot.');
    } finally {
      setBusy(false);
    }
  }

  async function handleRemoveBot(botSeatId: string) {
    const currentRoom = roomRef.current;
    if (!currentRoom || !mySeatId) return;

    setBusy(true);
    setActionError(null);
    try {
      const snapshot = await roomService.removeBot({
        roomId: currentRoom.id,
        hostSeatId: mySeatId,
        sessionSecret: tabSession.sessionSecret,
        botSeatId,
      });
      setRoomSnapshot(snapshot.room, snapshot.seats);
      await safeBroadcast({
        type: 'ROOM_SYNC',
        payload: { reason: 'bot_removed', triggeredBySeatId: mySeatId },
      });
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Không thể xóa Bot.');
    } finally {
      setBusy(false);
    }
  }

  async function handleKickSeat(targetSeatId: string) {
    const currentRoom = roomRef.current;
    if (!currentRoom || !mySeatId) return;

    setBusy(true);
    setActionError(null);
    try {
      const snapshot = await roomService.kickSeat({
        roomId: currentRoom.id,
        hostSeatId: mySeatId,
        sessionSecret: tabSession.sessionSecret,
        targetSeatId,
      });
      setRoomSnapshot(snapshot.room, snapshot.seats);
      await safeBroadcast({
        type: 'SEAT_KICKED',
        payload: {
          targetSeatId,
          reason: 'Bạn đã bị chủ phòng mời ra khỏi phòng.',
        },
      });
      await safeBroadcast({
        type: 'ROOM_SYNC',
        payload: { reason: 'seat_kicked', triggeredBySeatId: mySeatId },
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Không thể mời người chơi ra khỏi phòng.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleStartMatch() {
    const currentRoom = roomRef.current;
    if (!currentRoom || !mySeatId || !currentRoom.selectedGameId) return;

    setBusy(true);
    setActionError(null);
    try {
      const mod =
        loadedModule && loadedModule.manifest.id === currentRoom.selectedGameId
          ? loadedModule
          : await registry.loadModule(currentRoom.selectedGameId);
      if (!mod) {
        setActionError('Không thể tải module trò chơi đã chọn.');
        return;
      }
      setLoadedModule(mod);

      const players = [...seatsRef.current]
        .sort((a, b) => a.seatIndex - b.seatIndex)
        .map((seat) => ({
          seatId: seat.id,
          seatIndex: seat.seatIndex,
          displayName: seat.displayName,
          avatarId: seat.avatarId,
          isBot: seat.isBot,
          ...(seat.botDifficulty ? { botDifficulty: seat.botDifficulty } : {}),
        }));

      const config = {
        ...mod.manifest.defaultConfig,
        ...currentRoom.gameConfig,
      };

      const initialState = mod.engine.createInitialState({
        players,
        config,
        rngSeed: getNextSeed(),
      });

      const snapshot = await roomService.startMatch({
        roomId: currentRoom.id,
        hostSeatId: mySeatId,
        sessionSecret: tabSession.sessionSecret,
        initialState,
      });

      setErrorResetKey((prev) => prev + 1);
      setRoomSnapshot(snapshot.room, snapshot.seats);
      await safeBroadcast({
        type: 'ROOM_SYNC',
        payload: { reason: 'match_started', triggeredBySeatId: mySeatId },
      });
    } catch (err) {
      setActionError(
        err instanceof Error ? err.message : 'Không thể bắt đầu ván chơi.'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleReplay() {
    const currentRoom = roomRef.current;
    const controller = matchControllerRef.current;
    if (!currentRoom || !mySeatId || !loadedModule || !controller) return;

    setBusy(true);
    try {
      await controller.flushPersistence();

      const currentSnapshot = controller.getSnapshot();
      const latestRoom = roomRef.current ?? currentRoom;
      const expectedVersion = Math.max(
        currentSnapshot?.stateVersion ?? 0,
        latestRoom.stateVersion
      );
      const nextVersion = expectedVersion + 1;

      const players = [...seatsRef.current]
        .sort((a, b) => a.seatIndex - b.seatIndex)
        .map((seat) => ({
          seatId: seat.id,
          seatIndex: seat.seatIndex,
          displayName: seat.displayName,
          avatarId: seat.avatarId,
          isBot: seat.isBot,
          ...(seat.botDifficulty ? { botDifficulty: seat.botDifficulty } : {}),
        }));

      const config = {
        ...loadedModule.manifest.defaultConfig,
        ...latestRoom.gameConfig,
      };

      const freshInitialState = loadedModule.engine.createInitialState({
        players,
        config,
        rngSeed: getNextSeed(),
      });

      const { room: updatedRoom } = await roomService.persistGameSnapshot({
        roomId: currentRoom.id,
        hostSeatId: mySeatId,
        sessionSecret: tabSession.sessionSecret,
        expectedVersion,
        nextState: freshInitialState,
        nextVersion,
      });

      roomRef.current = updatedRoom;
      setRoom(updatedRoom);
      setErrorResetKey((prev) => prev + 1);
      controller.promoteToHost(freshInitialState, nextVersion);
      await safeBroadcast({
        type: 'STATE_SYNC',
        payload: {
          stateVersion: nextVersion,
          gameState: freshInitialState,
          lastActorSeatId: null,
        },
      });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể khởi tạo ván mới.',
        'danger'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleReturnToLobby() {
    const currentRoom = roomRef.current;
    if (!currentRoom || !mySeatId) return;

    setBusy(true);
    setActionError(null);
    try {
      const snapshot = await roomService.returnToLobby({
        roomId: currentRoom.id,
        hostSeatId: mySeatId,
        sessionSecret: tabSession.sessionSecret,
      });
      setRoomSnapshot(snapshot.room, snapshot.seats);
      await safeBroadcast({
        type: 'ROOM_SYNC',
        payload: { reason: 'returned_to_lobby', triggeredBySeatId: mySeatId },
      });
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Không thể đưa phòng về sảnh chờ.',
        'danger'
      );
    } finally {
      setBusy(false);
    }
  }

  async function handleLeaveRoom() {
    const currentRoom = roomRef.current;
    if (!currentRoom || !mySeatId) {
      leaveToHome();
      return;
    }

    setBusy(true);
    const gameSupportsBots = currentRoom.selectedGameId
      ? (registry.getManifest(currentRoom.selectedGameId)?.supportsBots ?? false)
      : false;

    try {
      const result = await roomService.leaveRoom({
        roomId: currentRoom.id,
        seatId: mySeatId,
        sessionSecret: tabSession.sessionSecret,
        gameSupportsBots,
      });
      if (!result.roomDeleted) {
        await safeBroadcast({
          type: 'ROOM_SYNC',
          payload: {
            reason: result.matchAborted
              ? 'match_aborted_player_left'
              : 'player_left',
            triggeredBySeatId: mySeatId,
          },
        });
      }
    } catch (err) {
      console.warn('[RoomPage] Lỗi khi rời phòng:', err);
    } finally {
      setBusy(false);
      leaveToHome();
    }
  }

  async function handleSendMessage(text: string) {
    if (!mySeatId) return;
    const me = seatsRef.current.find((seat) => seat.id === mySeatId);
    const message: ChatMessage = {
      id: crypto.randomUUID(),
      seatId: mySeatId,
      displayName: me?.displayName ?? profile?.nickname ?? 'Người chơi',
      avatarId: me?.avatarId ?? profile?.avatarId ?? AVATARS[0].id,
      text,
      sentAt: new Date().toISOString(),
    };
    addMessage(message);
    await safeBroadcast({ type: 'CHAT_MESSAGE', payload: message });
  }

  async function handleSendReaction(emoji: QuickReactionEmoji) {
    if (!mySeatId) return;
    const me = seatsRef.current.find((seat) => seat.id === mySeatId);
    const reaction: QuickReaction = {
      id: crypto.randomUUID(),
      seatId: mySeatId,
      displayName: me?.displayName ?? profile?.nickname ?? 'Người chơi',
      emoji,
      sentAt: new Date().toISOString(),
    };
    addReaction(reaction);
    await safeBroadcast({ type: 'QUICK_REACTION', payload: reaction });
  }

  const dispatchAction = useCallback(
    async (action: unknown): Promise<{ ok: boolean; reason?: string }> => {
      const controller = matchControllerRef.current;
      if (!controller) {
        return { ok: false, reason: 'Trận đấu chưa sẵn sàng.' };
      }
      const result = await controller.dispatchAction(action);
      if (!result.ok && result.reason) {
        showToast(result.reason, 'warning');
      }
      return result;
    },
    [showToast]
  );

  // Render profile gate when opening invite link without profile
  if (!profile) {
    return (
      <div className="min-h-screen overflow-x-hidden bg-bg text-ink">
        <header className="border-b-[3px] border-border bg-surface">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <Link
              to="/"
              className="font-display text-lg font-bold tracking-tight text-ink"
            >
              Boardgame Hub
            </Link>
            <ThemeSwitcher />
          </div>
        </header>

        <main className="mx-auto flex max-w-2xl flex-col gap-4 px-4 py-8">
          <BrutalCard elevation="lg" className="p-6">
            <div className="flex flex-wrap items-center gap-2">
              <BrutalBadge tone="primary">Mã phòng</BrutalBadge>
              <span className="font-mono text-xl font-bold tracking-[0.2em]">
                {normalizedCode || '------'}
              </span>
            </div>
            <h1 className="mt-3 font-display text-2xl font-bold tracking-tight">
              Đang chuẩn bị phòng chơi
            </h1>
            <p className="mt-2 text-sm text-ink-muted">
              Vui lòng chọn tên hiển thị và avatar để tham gia phòng.
            </p>
          </BrutalCard>
        </main>

        <BrutalModal
          open={true}
          closeOnBackdrop={false}
          title="Chọn tên & Avatar trước khi vào phòng"
          description={`Bạn đang mở lời mời vào phòng ${normalizedCode}.`}
        >
          <form onSubmit={handleConfirmProfile} className="flex flex-col gap-4">
            <BrutalInput
              label="Tên hiển thị (Nickname)"
              placeholder="Nhập tên của bạn..."
              value={modalNickname}
              error={modalNicknameError ?? undefined}
              onChange={(event) => {
                setModalNickname(event.target.value);
                if (modalNicknameError) setModalNicknameError(null);
              }}
            />
            <AvatarPicker value={modalAvatarId} onChange={setModalAvatarId} />
            <div className="flex justify-end gap-2 pt-2">
              <BrutalButton
                type="submit"
                variant="primary"
                className="w-full sm:w-auto"
              >
                Tiếp tục vào phòng
              </BrutalButton>
            </div>
          </form>
        </BrutalModal>
      </div>
    );
  }

  // Render error screen if join failed
  if (joinError) {
    return (
      <div className="min-h-screen overflow-x-hidden bg-bg text-ink">
        <header className="border-b-[3px] border-border bg-surface">
          <div className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
            <Link
              to="/"
              className="font-display text-lg font-bold tracking-tight text-ink"
            >
              Boardgame Hub
            </Link>
            <ThemeSwitcher />
          </div>
        </header>

        <main className="mx-auto flex max-w-xl flex-col gap-4 px-4 py-10">
          <BrutalCard elevation="lg" className="p-6 text-center">
            <BrutalBadge tone="danger">Không thể vào phòng</BrutalBadge>
            <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-ink">
              Phòng {normalizedCode || '------'}
            </h1>
            <p className="mt-2 text-sm text-ink-muted">{joinError}</p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              <Link
                to="/"
                className="inline-flex min-h-[44px] items-center justify-center rounded-md border-2 border-border bg-primary px-4 py-2 text-sm font-bold text-primary-ink shadow-brutal"
              >
                Về Trang chủ
              </Link>
              <Link
                to="/rooms"
                className="inline-flex min-h-[44px] items-center justify-center rounded-md border-2 border-border bg-secondary px-4 py-2 text-sm font-bold text-secondary-ink shadow-brutal"
              >
                Tìm phòng công khai
              </Link>
            </div>
          </BrutalCard>
        </main>
      </div>
    );
  }

  // Render loading state while joining room
  if (joining || !room || !mySeatId) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center bg-bg p-4 text-ink">
        <BrutalCard elevation="md" className="max-w-sm w-full p-6 text-center">
          <BrutalBadge tone="primary">
            <span className="font-mono tracking-[0.2em]">
              {normalizedCode || '------'}
            </span>
          </BrutalBadge>
          <p className="mt-3 font-display text-lg font-bold text-ink">
            Đang kết nối vào phòng chơi...
          </p>
          <p className="mt-1 text-sm text-ink-muted">
            Vui lòng chờ trong giây lát.
          </p>
        </BrutalCard>
      </div>
    );
  }

  // Active match view
  if (room.status === 'playing') {
    if (moduleLoading) {
      return (
        <div className="flex min-h-screen items-center justify-center bg-bg p-4 text-ink">
          <BrutalCard elevation="md" className="max-w-sm w-full p-6 text-center">
            <p className="font-display text-lg font-bold text-ink">
              Đang tải bàn chơi...
            </p>
          </BrutalCard>
        </div>
      );
    }

    if (!hasMatchingModule || !loadedModule || !matchSnapshot) {
      const isHost = room.hostSeatId === mySeatId;
      return (
        <div className="flex min-h-screen items-center justify-center bg-bg p-4 text-ink">
          <BrutalCard elevation="lg" className="max-w-md w-full p-6 text-center">
            <h1 className="font-display text-xl font-bold text-ink">
              Không thể mở bàn chơi hiện tại
            </h1>
            <p className="mt-2 text-sm text-ink-muted">
              Trò chơi của ván này có thể đã bị gỡ khỏi hệ thống hoặc thiếu dữ liệu bàn chơi.
            </p>
            <div className="mt-5 flex flex-wrap justify-center gap-3">
              {isHost ? (
                <BrutalButton
                  variant="primary"
                  onClick={() => void handleReturnToLobby()}
                >
                  Quay lại phòng chờ
                </BrutalButton>
              ) : null}
              <BrutalButton
                variant="danger"
                onClick={() => void handleLeaveRoom()}
              >
                Rời phòng
              </BrutalButton>
            </div>
          </BrutalCard>
        </div>
      );
    }

    const viewState = matchControllerRef.current
      ? matchControllerRef.current.getPlayerViewState(mySeatId)
      : matchSnapshot.state;
    const mergedConfig = {
      ...loadedModule.manifest.defaultConfig,
      ...room.gameConfig,
    };

    return (
      <GameShell
        manifest={loadedModule.manifest}
        BoardComponent={loadedModule.BoardComponent}
        gameState={viewState}
        seats={seats}
        onlineSeatIds={onlineSeatIds}
        mySeatId={mySeatId}
        hostSeatId={room.hostSeatId}
        config={mergedConfig}
        phaseStatus={matchSnapshot.phaseStatus}
        moduleError={matchSnapshot.moduleError}
        errorResetKey={errorResetKey}
        messages={messages}
        reactions={reactions}
        busy={busy}
        dispatchAction={dispatchAction}
        onReplay={handleReplay}
        onReturnToLobby={handleReturnToLobby}
        onLeaveRoom={handleLeaveRoom}
        onSendMessage={handleSendMessage}
        onSendReaction={handleSendReaction}
      />
    );
  }

  // Lobby view
  return (
    <LobbyView
      room={room}
      seats={seats}
      onlineSeatIds={onlineSeatIds}
      mySeatId={mySeatId}
      manifests={manifests}
      selectedModule={hasMatchingModule ? loadedModule : null}
      messages={messages}
      reactions={reactions}
      busy={busy}
      errorMessage={actionError}
      onSelectGame={handleSelectGame}
      onUpdateConfig={handleUpdateConfig}
      onTogglePublic={handleTogglePublic}
      onToggleReady={handleToggleReady}
      onAddBot={handleAddBot}
      onRemoveBot={handleRemoveBot}
      onKickSeat={handleKickSeat}
      onStartMatch={handleStartMatch}
      onLeaveRoom={handleLeaveRoom}
      onSendMessage={handleSendMessage}
      onSendReaction={handleSendReaction}
    />
  );
}
