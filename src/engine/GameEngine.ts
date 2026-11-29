import type {
  FinancialStatement,
  FinancialSummary,
  GameAction,
  GameConfig,
  GameLogEntry,
  GameState,
  Player,
} from './types.ts';
import { BOARD_SIZE, BOARD_TILES, createTileEvent } from './board.ts';
import { JOBS } from './jobs.ts';

export { BOARD_SIZE };

export const DEFAULT_CONFIG: GameConfig = {
  enableMovement: true,
  enableJobs: true,
  enableFinance: true,
  enableAssetTrade: true,
  enableVictoryCheck: true,
};

const PLAYER_COLORS = ['#0f766e', '#1d4ed8', '#b45309', '#be123c'] as const;
const MAX_LOG_ENTRIES = 30;
const BANK_LOAN_STEP = 1000;
const BANK_LOAN_INTEREST_RATE = 0.1;

const LIABILITY_EXPENSE_MAP: Partial<
  Record<
    keyof FinancialStatement['liabilities'],
    keyof FinancialStatement['expenses']
  >
> = {
  homeMortgage: 'homeMortgagePayment',
  schoolLoans: 'schoolLoanPayment',
  carLoans: 'carLoanPayment',
  creditCards: 'creditCardPayment',
};

export function createInitialGameState(
  roomId: string,
  config?: Partial<GameConfig>,
): GameState {
  return {
    roomId,
    status: 'WAITING',
    version: 0,
    turn: 1,
    config: { ...DEFAULT_CONFIG, ...config },
    players: {},
    playerOrder: [],
    currentPlayerIndex: 0,
    lastDiceRoll: null,
    pendingEvent: null,
    winnerId: null,
    logs: [],
  };
}

export function calculateFinancialSummary(
  statement: FinancialStatement,
): FinancialSummary {
  const totalIncome = statement.income.salary + statement.income.passiveIncome;
  const totalExpenses = Object.values(statement.expenses).reduce(
    (sum, val) => sum + val,
    0,
  );
  const monthlyCashflow = totalIncome - totalExpenses;
  const totalLiabilities = Object.values(statement.liabilities).reduce(
    (sum, val) => sum + val,
    0,
  );
  const freedomProgress =
    totalExpenses > 0
      ? Math.min(100, Math.round((statement.income.passiveIncome / totalExpenses) * 100))
      : 0;

  return {
    totalIncome,
    totalExpenses,
    monthlyCashflow,
    totalLiabilities,
    freedomProgress,
  };
}

function cloneStatement(statement: FinancialStatement): FinancialStatement {
  return {
    income: { ...statement.income },
    expenses: { ...statement.expenses },
    assets: {
      cash: statement.assets.cash,
      holdings: statement.assets.holdings.map((item) => ({ ...item })),
    },
    liabilities: { ...statement.liabilities },
    childrenCount: statement.childrenCount,
  };
}

function appendLog(
  logs: GameLogEntry[],
  entry: Omit<GameLogEntry, 'id'>,
): GameLogEntry[] {
  const nextEntry: GameLogEntry = {
    ...entry,
    id: `log-${entry.turn}-${logs.length + 1}-${entry.playerId}`,
  };
  return [nextEntry, ...logs].slice(0, MAX_LOG_ENTRIES);
}

function applyPayday(player: Player): { player: Player; cashflow: number } {
  if (!player.statement) {
    return { player, cashflow: 0 };
  }
  const { monthlyCashflow } = calculateFinancialSummary(player.statement);
  const statement = cloneStatement(player.statement);
  statement.assets.cash += monthlyCashflow;
  return {
    player: { ...player, statement },
    cashflow: monthlyCashflow,
  };
}

function applyBuyAsset(
  player: Player,
  assetId: string,
  nameKey: string,
  cost: number,
  passiveIncome: number,
): Player | null {
  if (!player.statement) return null;
  if (cost < 0 || passiveIncome < 0) return null;
  if (player.statement.assets.cash < cost) return null;

  const statement = cloneStatement(player.statement);
  statement.assets.cash -= cost;
  statement.income.passiveIncome += passiveIncome;

  const existing = statement.assets.holdings.find((item) => item.id === assetId);
  if (existing) {
    existing.quantity += 1;
  } else {
    statement.assets.holdings.push({
      id: assetId,
      nameKey,
      cost,
      passiveIncome,
      quantity: 1,
    });
  }

  return { ...player, statement };
}

function advanceTurn(state: GameState): GameState {
  if (state.playerOrder.length === 0) return state;
  const nextIndex = (state.currentPlayerIndex + 1) % state.playerOrder.length;
  const wrappedRound = nextIndex === 0;
  return {
    ...state,
    currentPlayerIndex: nextIndex,
    turn: wrappedRound ? state.turn + 1 : state.turn,
    pendingEvent: null,
  };
}

function evaluateVictory(state: GameState): GameState {
  if (!state.config.enableVictoryCheck || state.status === 'FINISHED') {
    return state;
  }

  for (const playerId of state.playerOrder) {
    const player = state.players[playerId];
    if (!player?.statement) continue;

    const { totalExpenses } = calculateFinancialSummary(player.statement);
    if (totalExpenses > 0 && player.statement.income.passiveIncome >= totalExpenses) {
      return {
        ...state,
        status: 'FINISHED',
        winnerId: playerId,
        pendingEvent: null,
        logs: appendLog(state.logs, {
          turn: state.turn,
          playerId,
          messageKey: 'logs.victory',
          params: { name: player.name },
        }),
      };
    }
  }

  return state;
}

/**
 * Pure, deterministic state reducer shared by both the browser client
 * (offline/sandbox mode) and the Supabase Edge Function (authoritative mode).
 */
export function reduceGameState(state: GameState, action: GameAction): GameState {
  let nextState: GameState = { ...state };
  let mutated = false;

  switch (action.type) {
    case 'JOIN_ROOM': {
      if (state.status !== 'WAITING') return state;
      const trimmedName = action.payload.playerName.trim();
      const { playerId } = action.payload;
      if (!playerId || !trimmedName) return state;
      if (state.players[playerId]) return state;

      const color = PLAYER_COLORS[state.playerOrder.length % PLAYER_COLORS.length];
      nextState = {
        ...nextState,
        players: {
          ...state.players,
          [playerId]: {
            id: playerId,
            name: trimmedName,
            position: 0,
            color,
          },
        },
        playerOrder: [...state.playerOrder, playerId],
        logs: appendLog(state.logs, {
          turn: state.turn,
          playerId,
          messageKey: 'logs.joined',
          params: { name: trimmedName },
        }),
      };
      mutated = true;
      break;
    }

    case 'ASSIGN_JOB': {
      if (state.status !== 'WAITING') return state;
      if (!state.config.enableJobs) return state;

      const { playerId, jobId } = action.payload;
      const player = state.players[playerId];
      const job = JOBS[jobId];
      if (!player || !job) return state;

      nextState = {
        ...nextState,
        players: {
          ...state.players,
          [playerId]: {
            ...player,
            jobId: job.id,
            statement: cloneStatement(job.initialStatement),
          },
        },
      };
      mutated = true;
      break;
    }

    case 'START_GAME': {
      if (state.status !== 'WAITING' || state.playerOrder.length === 0) {
        return state;
      }

      // Ensure every player has a job when jobs are enabled so finance panels never crash.
      const jobIds = Object.keys(JOBS);
      const playersWithJobs: Record<string, Player> = { ...state.players };
      if (state.config.enableJobs) {
        state.playerOrder.forEach((playerId, idx) => {
          const player = playersWithJobs[playerId];
          if (player && !player.statement) {
            const fallbackJob = JOBS[jobIds[idx % jobIds.length]];
            playersWithJobs[playerId] = {
              ...player,
              jobId: fallbackJob.id,
              statement: cloneStatement(fallbackJob.initialStatement),
            };
          }
        });
      }

      nextState = {
        ...nextState,
        status: 'PLAYING',
        players: playersWithJobs,
        logs: appendLog(state.logs, {
          turn: state.turn,
          playerId: state.playerOrder[0],
          messageKey: 'logs.gameStarted',
        }),
      };
      mutated = true;
      break;
    }

    case 'ROLL_DICE': {
      if (state.status !== 'PLAYING') return state;
      if (!state.config.enableMovement) return state;
      if (state.pendingEvent) return state;

      const { playerId, diceValue, eventSeed } = action.payload;
      if (!Number.isInteger(diceValue) || diceValue < 1 || diceValue > 12) {
        return state;
      }

      const currentPlayerId = state.playerOrder[state.currentPlayerIndex];
      if (playerId !== currentPlayerId) return state;

      const existingPlayer = state.players[playerId];
      if (!existingPlayer) return state;

      const rawNext = existingPlayer.position + diceValue;
      const passedStart = rawNext >= BOARD_SIZE;
      const nextPosition = rawNext % BOARD_SIZE;

      let updatedPlayer: Player = {
        ...existingPlayer,
        position: nextPosition,
      };
      let logs = appendLog(state.logs, {
        turn: state.turn,
        playerId,
        messageKey: 'logs.rolled',
        params: { name: existingPlayer.name, dice: diceValue, tile: nextPosition },
      });

      // Passing or landing on Start pays monthly cashflow when finance is enabled.
      if (passedStart && state.config.enableFinance && updatedPlayer.statement) {
        const paydayResult = applyPayday(updatedPlayer);
        updatedPlayer = paydayResult.player;
        logs = appendLog(logs, {
          turn: state.turn,
          playerId,
          messageKey: 'logs.passedStartPayday',
          params: { name: updatedPlayer.name, amount: paydayResult.cashflow },
        });
      }

      const tile = BOARD_TILES[nextPosition];
      const seed = eventSeed ?? state.turn * 31 + nextPosition * 7 + diceValue;
      const canTriggerEvent =
        updatedPlayer.statement !== undefined &&
        ((tile.type === 'OPPORTUNITY' && state.config.enableAssetTrade) ||
          ((tile.type === 'PAYDAY' || tile.type === 'DOODAD' || tile.type === 'MARKET') &&
            state.config.enableFinance));

      const pendingEvent = canTriggerEvent
        ? createTileEvent(tile, playerId, state.turn, seed)
        : null;

      nextState = {
        ...nextState,
        players: {
          ...state.players,
          [playerId]: updatedPlayer,
        },
        lastDiceRoll: { playerId, value: diceValue, passedStart },
        pendingEvent,
        logs,
      };

      if (!pendingEvent) {
        nextState = advanceTurn(nextState);
      }

      mutated = true;
      break;
    }

    case 'RESOLVE_EVENT': {
      if (state.status !== 'PLAYING' || !state.pendingEvent) return state;
      const { playerId, decision } = action.payload;
      const event = state.pendingEvent;
      if (event.playerId !== playerId) return state;

      const player = state.players[playerId];
      if (!player || !player.statement) return state;

      let updatedPlayer: Player = player;
      let logs = state.logs;

      if (event.type === 'PAYDAY') {
        const result = applyPayday(player);
        updatedPlayer = result.player;
        logs = appendLog(logs, {
          turn: state.turn,
          playerId,
          messageKey: 'logs.payday',
          params: { name: player.name, amount: result.cashflow },
        });
      } else if (event.type === 'MARKET') {
        const bonus = event.bonusCash ?? 0;
        const statement = cloneStatement(player.statement);
        statement.assets.cash += bonus;
        updatedPlayer = { ...player, statement };
        logs = appendLog(logs, {
          turn: state.turn,
          playerId,
          messageKey: 'logs.marketBonus',
          params: { name: player.name, amount: bonus },
        });
      } else if (event.type === 'DOODAD') {
        const cost = event.cost ?? 0;
        const statement = cloneStatement(player.statement);

        // Automatically take a bank loan in $1,000 increments if cash cannot cover a doodad.
        if (statement.assets.cash < cost) {
          const deficit = cost - statement.assets.cash;
          const loanAmount = Math.ceil(deficit / BANK_LOAN_STEP) * BANK_LOAN_STEP;
          const loanInterest = Math.round(loanAmount * BANK_LOAN_INTEREST_RATE);
          statement.liabilities.bankLoan += loanAmount;
          statement.expenses.otherExpenses += loanInterest;
          statement.assets.cash += loanAmount;
          logs = appendLog(logs, {
            turn: state.turn,
            playerId,
            messageKey: 'logs.autoLoan',
            params: { name: player.name, amount: loanAmount, interest: loanInterest },
          });
        }

        statement.assets.cash -= cost;
        updatedPlayer = { ...player, statement };
        logs = appendLog(logs, {
          turn: state.turn,
          playerId,
          messageKey: 'logs.doodadPaid',
          params: { name: player.name, amount: cost },
        });
      } else if (event.type === 'OPPORTUNITY') {
        if (decision === 'ACCEPT') {
          const purchased = applyBuyAsset(
            player,
            event.assetId ?? event.id,
            event.titleKey,
            event.cost ?? 0,
            event.passiveIncome ?? 0,
          );
          if (!purchased) {
            return state;
          }
          updatedPlayer = purchased;
          logs = appendLog(logs, {
            turn: state.turn,
            playerId,
            messageKey: 'logs.assetBought',
            params: {
              name: player.name,
              cost: event.cost ?? 0,
              income: event.passiveIncome ?? 0,
            },
          });
        } else {
          logs = appendLog(logs, {
            turn: state.turn,
            playerId,
            messageKey: 'logs.opportunitySkipped',
            params: { name: player.name },
          });
        }
      }

      nextState = advanceTurn({
        ...nextState,
        players: {
          ...state.players,
          [playerId]: updatedPlayer,
        },
        logs,
      });
      mutated = true;
      break;
    }

    case 'PAYDAY': {
      if (!state.config.enableFinance) return state;
      const { playerId } = action.payload;
      const player = state.players[playerId];
      if (!player || !player.statement) return state;

      const result = applyPayday(player);
      nextState = {
        ...nextState,
        players: {
          ...state.players,
          [playerId]: result.player,
        },
        logs: appendLog(state.logs, {
          turn: state.turn,
          playerId,
          messageKey: 'logs.payday',
          params: { name: player.name, amount: result.cashflow },
        }),
      };
      mutated = true;
      break;
    }

    case 'ADD_LIABILITY': {
      if (!state.config.enableFinance) return state;
      const { playerId, liabilityType, amount, interest } = action.payload;
      if (amount <= 0 || interest < 0) return state;

      const player = state.players[playerId];
      if (!player || !player.statement) return state;

      const statement = cloneStatement(player.statement);
      statement.liabilities[liabilityType] += amount;
      statement.expenses.otherExpenses += interest;
      statement.assets.cash += amount;

      nextState = {
        ...nextState,
        players: {
          ...state.players,
          [playerId]: {
            ...player,
            statement,
          },
        },
        logs: appendLog(state.logs, {
          turn: state.turn,
          playerId,
          messageKey: 'logs.loanTaken',
          params: { name: player.name, amount, interest },
        }),
      };
      mutated = true;
      break;
    }

    case 'PAY_OFF_LIABILITY': {
      if (!state.config.enableFinance) return state;
      const { playerId, liabilityType, amount } = action.payload;
      if (amount <= 0) return state;

      const player = state.players[playerId];
      if (!player || !player.statement) return state;

      const currentDebt = player.statement.liabilities[liabilityType];
      if (currentDebt <= 0) return state;

      const payoffAmount = Math.min(amount, currentDebt);
      if (player.statement.assets.cash < payoffAmount) return state;

      const statement = cloneStatement(player.statement);
      statement.assets.cash -= payoffAmount;
      statement.liabilities[liabilityType] = currentDebt - payoffAmount;

      if (liabilityType === 'bankLoan') {
        const interestReduction = Math.round(payoffAmount * BANK_LOAN_INTEREST_RATE);
        statement.expenses.otherExpenses = Math.max(
          0,
          statement.expenses.otherExpenses - interestReduction,
        );
      } else if (statement.liabilities[liabilityType] === 0) {
        const expenseKey = LIABILITY_EXPENSE_MAP[liabilityType];
        if (expenseKey) {
          statement.expenses[expenseKey] = 0;
        }
      }

      nextState = {
        ...nextState,
        players: {
          ...state.players,
          [playerId]: {
            ...player,
            statement,
          },
        },
        logs: appendLog(state.logs, {
          turn: state.turn,
          playerId,
          messageKey: 'logs.debtPaid',
          params: { name: player.name, amount: payoffAmount },
        }),
      };
      mutated = true;
      break;
    }

    case 'BUY_ASSET': {
      if (!state.config.enableAssetTrade) return state;
      const { playerId, assetId, nameKey, cost, passiveIncome } = action.payload;
      const player = state.players[playerId];
      if (!player) return state;

      const updated = applyBuyAsset(
        player,
        assetId,
        nameKey ?? assetId,
        cost,
        passiveIncome,
      );
      if (!updated) return state;

      nextState = {
        ...nextState,
        players: {
          ...state.players,
          [playerId]: updated,
        },
        logs: appendLog(state.logs, {
          turn: state.turn,
          playerId,
          messageKey: 'logs.assetBought',
          params: { name: player.name, cost, income: passiveIncome },
        }),
      };
      mutated = true;
      break;
    }
  }

  if (!mutated) return state;

  nextState = {
    ...nextState,
    version: state.version + 1,
  };

  return evaluateVictory(nextState);
}
