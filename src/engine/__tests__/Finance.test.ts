import { describe, it, expect, beforeEach } from 'vitest';
import { createInitialGameState, reduceGameState } from '../GameEngine.ts';
import type { GameState } from '../types.ts';

describe('GameEngine - Jobs, Finance & Debt Management', () => {
  let initialState: GameState;

  beforeEach(() => {
    initialState = createInitialGameState('room2');
  });

  it('assigns a profession and initializes the financial statement', () => {
    let state = reduceGameState(initialState, {
      type: 'JOIN_ROOM',
      payload: { playerId: 'p1', playerName: 'Alice' },
    });
    state = reduceGameState(state, {
      type: 'ASSIGN_JOB',
      payload: { playerId: 'p1', jobId: 'doctor' },
    });

    const player = state.players['p1'];
    expect(player.jobId).toBe('doctor');
    expect(player.statement).toBeDefined();
    expect(player.statement?.income.salary).toBe(13200);
    expect(player.statement?.assets.cash).toBe(3500);
  });

  it('calculates monthly cashflow accurately on PAYDAY', () => {
    let state = reduceGameState(initialState, {
      type: 'JOIN_ROOM',
      payload: { playerId: 'p1', playerName: 'Alice' },
    });
    state = reduceGameState(state, {
      type: 'ASSIGN_JOB',
      payload: { playerId: 'p1', jobId: 'janitor' },
    });

    // Janitor: salary 1600, expenses 900 -> cashflow 700, initial cash 560.
    state = reduceGameState(state, {
      type: 'PAYDAY',
      payload: { playerId: 'p1' },
    });

    expect(state.players['p1'].statement?.assets.cash).toBe(1260);
  });

  it('supports borrowing and repaying a bank loan with interest adjustments', () => {
    let state = reduceGameState(initialState, {
      type: 'JOIN_ROOM',
      payload: { playerId: 'p1', playerName: 'Alice' },
    });
    state = reduceGameState(state, {
      type: 'ASSIGN_JOB',
      payload: { playerId: 'p1', jobId: 'janitor' },
    });

    // Borrow $1,000 at $100/month interest.
    state = reduceGameState(state, {
      type: 'ADD_LIABILITY',
      payload: {
        playerId: 'p1',
        liabilityType: 'bankLoan',
        amount: 1000,
        interest: 100,
      },
    });

    expect(state.players['p1'].statement?.liabilities.bankLoan).toBe(1000);
    expect(state.players['p1'].statement?.assets.cash).toBe(1560);
    expect(state.players['p1'].statement?.expenses.otherExpenses).toBe(400);

    // Payday reflects reduced cashflow (600 instead of 700).
    state = reduceGameState(state, {
      type: 'PAYDAY',
      payload: { playerId: 'p1' },
    });
    expect(state.players['p1'].statement?.assets.cash).toBe(2160);

    // Repay $1,000 bank loan: cash drops by 1000, bankLoan returns to 0, interest drops by 100.
    state = reduceGameState(state, {
      type: 'PAY_OFF_LIABILITY',
      payload: {
        playerId: 'p1',
        liabilityType: 'bankLoan',
        amount: 1000,
      },
    });
    expect(state.players['p1'].statement?.liabilities.bankLoan).toBe(0);
    expect(state.players['p1'].statement?.assets.cash).toBe(1160);
    expect(state.players['p1'].statement?.expenses.otherExpenses).toBe(300);
  });

  it('issues an automatic bank loan when a doodad exceeds available cash', () => {
    let state = reduceGameState(initialState, {
      type: 'JOIN_ROOM',
      payload: { playerId: 'p1', playerName: 'Alice' },
    });
    state = reduceGameState(state, {
      type: 'ASSIGN_JOB',
      payload: { playerId: 'p1', jobId: 'janitor' },
    });
    state = reduceGameState(state, { type: 'START_GAME' });

    // Tile 2 is DOODAD. Seed 3 selects new_phone ($900), exceeding Janitor's $560 cash.
    state = reduceGameState(state, {
      type: 'ROLL_DICE',
      payload: { playerId: 'p1', diceValue: 2, eventSeed: 3 },
    });
    expect(state.pendingEvent?.type).toBe('DOODAD');
    expect(state.pendingEvent?.cost).toBe(900);

    state = reduceGameState(state, {
      type: 'RESOLVE_EVENT',
      payload: { playerId: 'p1', decision: 'ACCEPT' },
    });

    // Deficit is $340 -> auto-borrows $1,000 (+$100/mo), final cash = 560 + 1000 - 900 = 660.
    expect(state.pendingEvent).toBeNull();
    expect(state.players['p1'].statement?.liabilities.bankLoan).toBe(1000);
    expect(state.players['p1'].statement?.assets.cash).toBe(660);
    expect(state.players['p1'].statement?.expenses.otherExpenses).toBe(400);
  });
});
