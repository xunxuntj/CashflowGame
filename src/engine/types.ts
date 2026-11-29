export interface GameConfig {
  enableMovement: boolean;
  enableJobs: boolean;
  enableFinance: boolean;
  enableAssetTrade: boolean;
  enableVictoryCheck: boolean;
}

export interface AssetHolding {
  id: string;
  nameKey: string;
  cost: number;
  passiveIncome: number;
  quantity: number;
}

export interface FinancialStatement {
  income: {
    salary: number;
    passiveIncome: number;
  };
  expenses: {
    taxes: number;
    homeMortgagePayment: number;
    schoolLoanPayment: number;
    carLoanPayment: number;
    creditCardPayment: number;
    otherExpenses: number;
    childExpenses: number;
  };
  assets: {
    cash: number;
    holdings: AssetHolding[];
  };
  liabilities: {
    homeMortgage: number;
    schoolLoans: number;
    carLoans: number;
    creditCards: number;
    bankLoan: number;
  };
  childrenCount: number;
}

export interface FinancialSummary {
  totalIncome: number;
  totalExpenses: number;
  monthlyCashflow: number;
  totalLiabilities: number;
  freedomProgress: number;
}

export interface Job {
  id: string;
  nameKey: string;
  summaryKey: string;
  initialStatement: FinancialStatement;
}

export type TileType = 'START' | 'OPPORTUNITY' | 'DOODAD' | 'PAYDAY' | 'MARKET';

export interface BoardTile {
  index: number;
  type: TileType;
  labelKey: string;
}

export type EventType = 'OPPORTUNITY' | 'DOODAD' | 'PAYDAY' | 'MARKET';

export interface GameEvent {
  id: string;
  type: EventType;
  playerId: string;
  titleKey: string;
  descriptionKey: string;
  assetId?: string;
  cost?: number;
  passiveIncome?: number;
  bonusCash?: number;
}

export interface GameLogEntry {
  id: string;
  turn: number;
  playerId: string;
  messageKey: string;
  params?: Record<string, string | number>;
}

export interface Player {
  id: string;
  name: string;
  position: number;
  color: string;
  jobId?: string;
  statement?: FinancialStatement;
}

export interface LastDiceRoll {
  playerId: string;
  value: number;
  passedStart: boolean;
}

export interface GameState {
  roomId: string;
  status: 'WAITING' | 'PLAYING' | 'FINISHED';
  version: number;
  turn: number;
  config: GameConfig;
  players: Record<string, Player>;
  playerOrder: string[];
  currentPlayerIndex: number;
  lastDiceRoll: LastDiceRoll | null;
  pendingEvent: GameEvent | null;
  winnerId: string | null;
  logs: GameLogEntry[];
}

export type GameAction =
  | { type: 'JOIN_ROOM'; payload: { playerId: string; playerName: string } }
  | { type: 'START_GAME' }
  | { type: 'ASSIGN_JOB'; payload: { playerId: string; jobId: string } }
  | {
      type: 'ROLL_DICE';
      payload: { playerId: string; diceValue: number; eventSeed?: number };
    }
  | {
      type: 'RESOLVE_EVENT';
      payload: { playerId: string; decision: 'ACCEPT' | 'DECLINE' };
    }
  | { type: 'PAYDAY'; payload: { playerId: string } }
  | {
      type: 'ADD_LIABILITY';
      payload: {
        playerId: string;
        liabilityType: keyof FinancialStatement['liabilities'];
        amount: number;
        interest: number;
      };
    }
  | {
      type: 'PAY_OFF_LIABILITY';
      payload: {
        playerId: string;
        liabilityType: keyof FinancialStatement['liabilities'];
        amount: number;
      };
    }
  | {
      type: 'BUY_ASSET';
      payload: {
        playerId: string;
        assetId: string;
        nameKey?: string;
        cost: number;
        passiveIncome: number;
      };
    };
