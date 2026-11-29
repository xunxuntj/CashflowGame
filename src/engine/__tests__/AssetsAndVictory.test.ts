import { describe, it, expect, beforeEach } from 'vitest';
import { createInitialGameState, reduceGameState } from '../GameEngine.ts';
import type { GameState } from '../types.ts';

describe('GameEngine - Asset Trading, Events & Victory', () => {
  let initialState: GameState;

  beforeEach(() => {
    initialState = createInitialGameState('room3');
  });

  it('buys an asset when cash is sufficient and tracks holdings', () => {
    let state = reduceGameState(initialState, {
      type: 'JOIN_ROOM',
      payload: { playerId: 'p1', playerName: 'Alice' },
    });
    state = reduceGameState(state, {
      type: 'ASSIGN_JOB',
      payload: { playerId: 'p1', jobId: 'janitor' },
    });
    state = reduceGameState(state, { type: 'START_GAME' });

    // Janitor starts with $560 cash.
    state = reduceGameState(state, {
      type: 'BUY_ASSET',
      payload: {
        playerId: 'p1',
        assetId: 'pizza_store',
        nameKey: 'cards.opportunity.indexFund.title',
        cost: 500,
        passiveIncome: 100,
      },
    });

    const player = state.players['p1'];
    expect(player.statement?.assets.cash).toBe(60);
    expect(player.statement?.income.passiveIncome).toBe(100);
    expect(player.statement?.assets.holdings).toHaveLength(1);
    expect(player.statement?.assets.holdings[0].id).toBe('pizza_store');
    expect(player.statement?.assets.holdings[0].quantity).toBe(1);
  });

  it('rejects asset purchases when cash is insufficient', () => {
    let state = reduceGameState(initialState, {
      type: 'JOIN_ROOM',
      payload: { playerId: 'p1', playerName: 'Alice' },
    });
    state = reduceGameState(state, {
      type: 'ASSIGN_JOB',
      payload: { playerId: 'p1', jobId: 'janitor' },
    });
    state = reduceGameState(state, { type: 'START_GAME' });

    const next = reduceGameState(state, {
      type: 'BUY_ASSET',
      payload: {
        playerId: 'p1',
        assetId: 'big_house',
        cost: 1000,
        passiveIncome: 500,
      },
    });

    expect(next).toBe(state);
    expect(next.players['p1'].statement?.assets.cash).toBe(560);
    expect(next.players['p1'].statement?.income.passiveIncome).toBe(0);
  });

  it('holds the turn until a pending OPPORTUNITY event is resolved', () => {
    let state = reduceGameState(initialState, {
      type: 'JOIN_ROOM',
      payload: { playerId: 'p1', playerName: 'Alice' },
    });
    state = reduceGameState(state, {
      type: 'JOIN_ROOM',
      payload: { playerId: 'p2', playerName: 'Bob' },
    });
    state = reduceGameState(state, {
      type: 'ASSIGN_JOB',
      payload: { playerId: 'p1', jobId: 'doctor' },
    });
    state = reduceGameState(state, {
      type: 'ASSIGN_JOB',
      payload: { playerId: 'p2', jobId: 'janitor' },
    });
    state = reduceGameState(state, { type: 'START_GAME' });

    // Tile 1 is OPPORTUNITY. Seed 0 selects index_fund ($800, +$90/mo).
    state = reduceGameState(state, {
      type: 'ROLL_DICE',
      payload: { playerId: 'p1', diceValue: 1, eventSeed: 0 },
    });

    expect(state.pendingEvent?.type).toBe('OPPORTUNITY');
    expect(state.currentPlayerIndex).toBe(0);

    // Second roll while event is pending must be ignored.
    const blockedRoll = reduceGameState(state, {
      type: 'ROLL_DICE',
      payload: { playerId: 'p1', diceValue: 2, eventSeed: 1 },
    });
    expect(blockedRoll).toBe(state);

    // Accepting the deal buys the asset and advances the turn to Bob.
    state = reduceGameState(state, {
      type: 'RESOLVE_EVENT',
      payload: { playerId: 'p1', decision: 'ACCEPT' },
    });
    expect(state.pendingEvent).toBeNull();
    expect(state.currentPlayerIndex).toBe(1);
    expect(state.players['p1'].statement?.income.passiveIncome).toBe(90);
    expect(state.players['p1'].statement?.assets.holdings).toHaveLength(1);
  });

  it('marks the game FINISHED with winnerId when passive income reaches total expenses', () => {
    let state = reduceGameState(initialState, {
      type: 'JOIN_ROOM',
      payload: { playerId: 'p1', playerName: 'Alice' },
    });
    state = reduceGameState(state, {
      type: 'ASSIGN_JOB',
      payload: { playerId: 'p1', jobId: 'janitor' },
    });
    state = reduceGameState(state, { type: 'START_GAME' });

    // Use a legitimate loan action instead of mutating state directly.
    state = reduceGameState(state, {
      type: 'ADD_LIABILITY',
      payload: {
        playerId: 'p1',
        liabilityType: 'bankLoan',
        amount: 5000,
        interest: 500,
      },
    });
    expect(state.status).toBe('PLAYING');

    // Total expenses are now 900 + 500 = 1400. Buy an asset yielding 1500/mo.
    state = reduceGameState(state, {
      type: 'BUY_ASSET',
      payload: {
        playerId: 'p1',
        assetId: 'huge_business',
        cost: 5000,
        passiveIncome: 1500,
      },
    });

    expect(state.status).toBe('FINISHED');
    expect(state.winnerId).toBe('p1');
  });
});
