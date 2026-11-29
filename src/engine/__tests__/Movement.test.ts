import { describe, it, expect, beforeEach } from 'vitest';
import {
  BOARD_SIZE,
  createInitialGameState,
  reduceGameState,
} from '../GameEngine.ts';
import type { GameState } from '../types.ts';

function deepFreeze<T>(obj: T): T {
  if (obj && typeof obj === 'object' && !Object.isFrozen(obj)) {
    Object.freeze(obj);
    for (const value of Object.values(obj as Record<string, unknown>)) {
      deepFreeze(value);
    }
  }
  return obj;
}

describe('GameEngine - Board & Movement', () => {
  let initialState: GameState;

  beforeEach(() => {
    initialState = createInitialGameState('room1', {
      enableMovement: true,
      enableJobs: false,
      enableFinance: false,
      enableAssetTrade: false,
      enableVictoryCheck: false,
    });
  });

  it('allows valid players to join and rejects empty or duplicate joins', () => {
    const withAlice = reduceGameState(deepFreeze(initialState), {
      type: 'JOIN_ROOM',
      payload: { playerId: 'p1', playerName: '  Alice  ' },
    });

    expect(withAlice.players['p1']).toBeDefined();
    expect(withAlice.players['p1'].name).toBe('Alice');
    expect(withAlice.players['p1'].position).toBe(0);
    expect(withAlice.playerOrder).toEqual(['p1']);
    expect(withAlice.version).toBe(1);

    const blankJoin = reduceGameState(withAlice, {
      type: 'JOIN_ROOM',
      payload: { playerId: 'p2', playerName: '   ' },
    });
    expect(blankJoin).toBe(withAlice);

    const duplicateJoin = reduceGameState(withAlice, {
      type: 'JOIN_ROOM',
      payload: { playerId: 'p1', playerName: 'Alice Clone' },
    });
    expect(duplicateJoin).toBe(withAlice);
  });

  it('updates player position without mutating previous state and wraps around the board', () => {
    let state = reduceGameState(initialState, {
      type: 'JOIN_ROOM',
      payload: { playerId: 'p1', playerName: 'Alice' },
    });
    state = reduceGameState(state, { type: 'START_GAME' });

    const beforeRoll = deepFreeze(state);
    state = reduceGameState(beforeRoll, {
      type: 'ROLL_DICE',
      payload: { playerId: 'p1', diceValue: 5 },
    });

    expect(state.players['p1'].position).toBe(5);
    expect(beforeRoll.players['p1'].position).toBe(0);

    // Advance cleanly to near the end of the board without mutating state directly.
    const nearEndState: GameState = deepFreeze({
      ...state,
      players: {
        ...state.players,
        p1: { ...state.players['p1'], position: BOARD_SIZE - 2 },
      },
      currentPlayerIndex: 0,
    });

    const wrappedState = reduceGameState(nearEndState, {
      type: 'ROLL_DICE',
      payload: { playerId: 'p1', diceValue: 3 },
    });

    expect(wrappedState.players['p1'].position).toBe(1);
    expect(wrappedState.lastDiceRoll?.passedStart).toBe(true);
  });

  it('rejects out-of-turn rolls and invalid dice values', () => {
    let state = reduceGameState(initialState, {
      type: 'JOIN_ROOM',
      payload: { playerId: 'p1', playerName: 'Alice' },
    });
    state = reduceGameState(state, {
      type: 'JOIN_ROOM',
      payload: { playerId: 'p2', playerName: 'Bob' },
    });
    state = reduceGameState(state, { type: 'START_GAME' });

    expect(state.currentPlayerIndex).toBe(0);

    expect(
      reduceGameState(state, {
        type: 'ROLL_DICE',
        payload: { playerId: 'p2', diceValue: 6 },
      }),
    ).toBe(state);

    expect(
      reduceGameState(state, {
        type: 'ROLL_DICE',
        payload: { playerId: 'p1', diceValue: 0 },
      }),
    ).toBe(state);

    expect(
      reduceGameState(state, {
        type: 'ROLL_DICE',
        payload: { playerId: 'p1', diceValue: 13 },
      }),
    ).toBe(state);
  });

  it('pays monthly cashflow automatically when passing Start with finance enabled', () => {
    let state = createInitialGameState('room-start-payday');
    state = reduceGameState(state, {
      type: 'JOIN_ROOM',
      payload: { playerId: 'p1', playerName: 'Alice' },
    });
    state = reduceGameState(state, {
      type: 'ASSIGN_JOB',
      payload: { playerId: 'p1', jobId: 'janitor' },
    });
    state = reduceGameState(state, { type: 'START_GAME' });

    const nearStart: GameState = {
      ...state,
      players: {
        ...state.players,
        p1: { ...state.players['p1'], position: BOARD_SIZE - 2 },
      },
    };

    // Janitor starts with $560 cash and $700 monthly cashflow.
    // Rolling 2 lands on tile 0 (START) and passes Start.
    const next = reduceGameState(nearStart, {
      type: 'ROLL_DICE',
      payload: { playerId: 'p1', diceValue: 2, eventSeed: 1 },
    });

    expect(next.players['p1'].position).toBe(0);
    expect(next.players['p1'].statement?.assets.cash).toBe(1260);
    expect(next.pendingEvent).toBeNull();
  });
});
