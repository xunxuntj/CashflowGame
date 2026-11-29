import { create } from 'zustand';
import type { RealtimeChannel } from '@supabase/supabase-js';
import { isSupabaseConfigured, supabase } from '../supabaseClient.ts';
import { createInitialGameState, reduceGameState } from '../engine/GameEngine.ts';
import type { GameAction, GameState } from '../engine/types.ts';

export type PlayMode = 'local' | 'cloud';
export type RealtimeStatus = 'disconnected' | 'connecting' | 'connected' | 'error';

interface GameStore {
  mode: PlayMode;
  roomId: string | null;
  localPlayerId: string | null;
  gameState: GameState | null;
  isLoading: boolean;
  isSubmitting: boolean;
  error: string | null;
  realtimeStatus: RealtimeStatus;
  clearError: () => void;
  startLocalGame: (
    playerName: string,
    jobId: string,
    companionName?: string,
    companionJobId?: string,
  ) => void;
  createCloudRoom: (
    roomName: string,
    playerName: string,
    jobId: string,
  ) => Promise<boolean>;
  joinCloudRoom: (
    roomId: string,
    playerName: string,
    jobId: string,
  ) => Promise<boolean>;
  dispatchAction: (action: GameAction) => Promise<boolean>;
  subscribeToRoom: (roomId: string) => void;
  unsubscribe: () => void;
  leaveRoom: () => void;
}

let realtimeChannel: RealtimeChannel | null = null;

function generatePlayerId(): string {
  if (typeof crypto !== 'undefined' && typeof crypto.randomUUID === 'function') {
    return `p-${crypto.randomUUID().slice(0, 8)}`;
  }
  return `p-${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 6)}`;
}

function isGameStateRow(value: unknown): value is { state: GameState } {
  if (!value || typeof value !== 'object') return false;
  const candidate = value as Record<string, unknown>;
  if (!candidate.state || typeof candidate.state !== 'object') return false;
  const state = candidate.state as Record<string, unknown>;
  return (
    typeof state.roomId === 'string' &&
    typeof state.status === 'string' &&
    typeof state.players === 'object'
  );
}

export const useGameStore = create<GameStore>((set, get) => ({
  mode: 'local',
  roomId: null,
  localPlayerId: null,
  gameState: null,
  isLoading: false,
  isSubmitting: false,
  error: null,
  realtimeStatus: 'disconnected',

  clearError: () => set({ error: null }),

  startLocalGame: (
    playerName: string,
    jobId: string,
    companionName?: string,
    companionJobId?: string,
  ) => {
    get().unsubscribe();
    const roomId = `local-${Date.now().toString(36)}`;
    const primaryId = generatePlayerId();
    let state = createInitialGameState(roomId);
    state = reduceGameState(state, {
      type: 'JOIN_ROOM',
      payload: { playerId: primaryId, playerName: playerName.trim() },
    });
    state = reduceGameState(state, {
      type: 'ASSIGN_JOB',
      payload: { playerId: primaryId, jobId },
    });

    if (companionName && companionName.trim()) {
      const companionId = generatePlayerId();
      state = reduceGameState(state, {
        type: 'JOIN_ROOM',
        payload: { playerId: companionId, playerName: companionName.trim() },
      });
      state = reduceGameState(state, {
        type: 'ASSIGN_JOB',
        payload: {
          playerId: companionId,
          jobId: companionJobId ?? (jobId === 'doctor' ? 'teacher' : 'doctor'),
        },
      });
    }

    state = reduceGameState(state, { type: 'START_GAME' });

    set({
      mode: 'local',
      roomId,
      localPlayerId: primaryId,
      gameState: state,
      error: null,
      realtimeStatus: 'disconnected',
    });
  },

  createCloudRoom: async (roomName: string, playerName: string, jobId: string) => {
    if (!isSupabaseConfigured || !supabase) {
      set({ error: 'errors.supabaseNotConfigured' });
      return false;
    }

    set({ isLoading: true, error: null });
    try {
      const { data: roomData, error: roomError } = await supabase
        .from('rooms')
        .insert({ name: roomName.trim() || 'Cashflow Room', status: 'WAITING' })
        .select('id')
        .single();

      if (roomError || !roomData?.id) {
        throw new Error(roomError?.message || 'Failed to create room');
      }

      const roomId = String(roomData.id);
      const playerId = generatePlayerId();

      let initialState = createInitialGameState(roomId);
      initialState = reduceGameState(initialState, {
        type: 'JOIN_ROOM',
        payload: { playerId, playerName: playerName.trim() },
      });
      initialState = reduceGameState(initialState, {
        type: 'ASSIGN_JOB',
        payload: { playerId, jobId },
      });

      const { error: stateError } = await supabase
        .from('game_states')
        .insert({ room_id: roomId, state: initialState });

      if (stateError) {
        throw new Error(stateError.message);
      }

      set({
        mode: 'cloud',
        roomId,
        localPlayerId: playerId,
        gameState: initialState,
        isLoading: false,
      });

      get().subscribeToRoom(roomId);
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'errors.roomCreateFailed';
      set({ isLoading: false, error: message });
      return false;
    }
  },

  joinCloudRoom: async (roomId: string, playerName: string, jobId: string) => {
    if (!isSupabaseConfigured || !supabase) {
      set({ error: 'errors.supabaseNotConfigured' });
      return false;
    }

    const trimmedRoomId = roomId.trim();
    if (!trimmedRoomId) {
      set({ error: 'errors.roomIdRequired' });
      return false;
    }

    set({ isLoading: true, error: null });
    try {
      const { data, error: fetchError } = await supabase
        .from('game_states')
        .select('state')
        .eq('room_id', trimmedRoomId)
        .single();

      if (fetchError || !isGameStateRow(data)) {
        throw new Error(fetchError?.message || 'errors.roomNotFound');
      }

      const playerId = generatePlayerId();
      set({
        mode: 'cloud',
        roomId: trimmedRoomId,
        localPlayerId: playerId,
        gameState: data.state,
        isLoading: false,
      });

      get().subscribeToRoom(trimmedRoomId);

      const joined = await get().dispatchAction({
        type: 'JOIN_ROOM',
        payload: { playerId, playerName: playerName.trim() },
      });
      if (!joined) return false;

      await get().dispatchAction({
        type: 'ASSIGN_JOB',
        payload: { playerId, jobId },
      });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'errors.roomJoinFailed';
      set({ isLoading: false, error: message });
      return false;
    }
  },

  dispatchAction: async (action: GameAction) => {
    const { mode, roomId, gameState } = get();
    if (!gameState || !roomId) return false;

    if (mode === 'local') {
      const nextState = reduceGameState(gameState, action);
      if (nextState === gameState) {
        return false;
      }
      set({ gameState: nextState, error: null });
      return true;
    }

    if (!supabase) {
      set({ error: 'errors.supabaseNotConfigured' });
      return false;
    }

    set({ isSubmitting: true, error: null });
    try {
      const { data, error } = await supabase.functions.invoke('game-action', {
        body: {
          roomId,
          expectedVersion: gameState.version,
          action,
        },
      });

      if (error) {
        throw new Error(error.message || 'errors.actionFailed');
      }

      if (data && typeof data === 'object' && 'state' in data) {
        const nextState = (data as { state: GameState }).state;
        set({ gameState: nextState, isSubmitting: false });
        return true;
      }

      set({ isSubmitting: false });
      return true;
    } catch (err) {
      const message = err instanceof Error ? err.message : 'errors.actionFailed';
      set({ isSubmitting: false, error: message });
      return false;
    }
  },

  subscribeToRoom: (roomId: string) => {
    get().unsubscribe();
    if (!supabase) return;

    set({ roomId, realtimeStatus: 'connecting' });

    realtimeChannel = supabase
      .channel(`room:${roomId}`)
      .on(
        'postgres_changes',
        {
          event: '*',
          schema: 'public',
          table: 'game_states',
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          if (isGameStateRow(payload.new)) {
            set({ gameState: payload.new.state });
          }
        },
      )
      .subscribe((status) => {
        if (status === 'SUBSCRIBED') {
          set({ realtimeStatus: 'connected' });
        } else if (status === 'CHANNEL_ERROR' || status === 'TIMED_OUT') {
          set({ realtimeStatus: 'error' });
        }
      });
  },

  unsubscribe: () => {
    if (realtimeChannel && supabase) {
      void supabase.removeChannel(realtimeChannel);
      realtimeChannel = null;
    }
    set({ realtimeStatus: 'disconnected' });
  },

  leaveRoom: () => {
    get().unsubscribe();
    set({
      roomId: null,
      localPlayerId: null,
      gameState: null,
      error: null,
      isLoading: false,
      isSubmitting: false,
      realtimeStatus: 'disconnected',
    });
  },
}));
