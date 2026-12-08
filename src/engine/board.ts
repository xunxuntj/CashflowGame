import type { BoardTile, GameEvent } from './types.ts';

export const BOARD_SIZE = 24;

export const BOARD_TILES: readonly BoardTile[] = [
  { index: 0, type: 'START', labelKey: 'board.tiles.start' },
  { index: 1, type: 'OPPORTUNITY', labelKey: 'board.tiles.opportunity' },
  { index: 2, type: 'DOODAD', labelKey: 'board.tiles.doodad' },
  { index: 3, type: 'OPPORTUNITY', labelKey: 'board.tiles.opportunity' },
  { index: 4, type: 'MARKET', labelKey: 'board.tiles.market' },
  { index: 5, type: 'OPPORTUNITY', labelKey: 'board.tiles.opportunity' },
  { index: 6, type: 'PAYDAY', labelKey: 'board.tiles.payday' },
  { index: 7, type: 'OPPORTUNITY', labelKey: 'board.tiles.opportunity' },
  { index: 8, type: 'DOODAD', labelKey: 'board.tiles.doodad' },
  { index: 9, type: 'OPPORTUNITY', labelKey: 'board.tiles.opportunity' },
  { index: 10, type: 'OPPORTUNITY', labelKey: 'board.tiles.opportunity' },
  { index: 11, type: 'DOODAD', labelKey: 'board.tiles.doodad' },
  { index: 12, type: 'PAYDAY', labelKey: 'board.tiles.payday' },
  { index: 13, type: 'OPPORTUNITY', labelKey: 'board.tiles.opportunity' },
  { index: 14, type: 'MARKET', labelKey: 'board.tiles.market' },
  { index: 15, type: 'OPPORTUNITY', labelKey: 'board.tiles.opportunity' },
  { index: 16, type: 'DOODAD', labelKey: 'board.tiles.doodad' },
  { index: 17, type: 'OPPORTUNITY', labelKey: 'board.tiles.opportunity' },
  { index: 18, type: 'PAYDAY', labelKey: 'board.tiles.payday' },
  { index: 19, type: 'OPPORTUNITY', labelKey: 'board.tiles.opportunity' },
  { index: 20, type: 'DOODAD', labelKey: 'board.tiles.doodad' },
  { index: 21, type: 'OPPORTUNITY', labelKey: 'board.tiles.opportunity' },
  { index: 22, type: 'MARKET', labelKey: 'board.tiles.market' },
  { index: 23, type: 'OPPORTUNITY', labelKey: 'board.tiles.opportunity' },
] as const;

interface OpportunityCard {
  assetId: string;
  titleKey: string;
  descriptionKey: string;
  cost: number;
  passiveIncome: number;
}

interface DoodadCard {
  id: string;
  titleKey: string;
  descriptionKey: string;
  cost: number;
}

interface MarketCard {
  id: string;
  titleKey: string;
  descriptionKey: string;
  bonusCash: number;
}

export const OPPORTUNITY_DECK: readonly OpportunityCard[] = [
  {
    assetId: 'index_fund',
    titleKey: 'cards.opportunity.indexFund.title',
    descriptionKey: 'cards.opportunity.indexFund.description',
    cost: 800,
    passiveIncome: 90,
  },
  {
    assetId: 'vending_route',
    titleKey: 'cards.opportunity.vendingRoute.title',
    descriptionKey: 'cards.opportunity.vendingRoute.description',
    cost: 1500,
    passiveIncome: 180,
  },
  {
    assetId: 'studio_rental',
    titleKey: 'cards.opportunity.studioRental.title',
    descriptionKey: 'cards.opportunity.studioRental.description',
    cost: 3200,
    passiveIncome: 380,
  },
  {
    assetId: 'laundromat_share',
    titleKey: 'cards.opportunity.laundromatShare.title',
    descriptionKey: 'cards.opportunity.laundromatShare.description',
    cost: 2400,
    passiveIncome: 290,
  },
  {
    assetId: 'duplex_downpayment',
    titleKey: 'cards.opportunity.duplex.title',
    descriptionKey: 'cards.opportunity.duplex.description',
    cost: 5000,
    passiveIncome: 620,
  },
  {
    assetId: 'saas_micro_product',
    titleKey: 'cards.opportunity.saasProduct.title',
    descriptionKey: 'cards.opportunity.saasProduct.description',
    cost: 1200,
    passiveIncome: 150,
  },
];

export const DOODAD_DECK: readonly DoodadCard[] = [
  {
    id: 'espresso_machine',
    titleKey: 'cards.doodad.espresso.title',
    descriptionKey: 'cards.doodad.espresso.description',
    cost: 350,
  },
  {
    id: 'weekend_resort',
    titleKey: 'cards.doodad.resort.title',
    descriptionKey: 'cards.doodad.resort.description',
    cost: 700,
  },
  {
    id: 'car_repair',
    titleKey: 'cards.doodad.carRepair.title',
    descriptionKey: 'cards.doodad.carRepair.description',
    cost: 500,
  },
  {
    id: 'new_phone',
    titleKey: 'cards.doodad.phone.title',
    descriptionKey: 'cards.doodad.phone.description',
    cost: 900,
  },
];

export const MARKET_DECK: readonly MarketCard[] = [
  {
    id: 'dividend_bonus',
    titleKey: 'cards.market.dividend.title',
    descriptionKey: 'cards.market.dividend.description',
    bonusCash: 600,
  },
  {
    id: 'tax_refund',
    titleKey: 'cards.market.taxRefund.title',
    descriptionKey: 'cards.market.taxRefund.description',
    bonusCash: 450,
  },
  {
    id: 'consulting_gig',
    titleKey: 'cards.market.consulting.title',
    descriptionKey: 'cards.market.consulting.description',
    bonusCash: 800,
  },
];

/**
 * Deterministically creates a board event for a tile using a numeric seed.
 * Keeping randomness outside the reducer preserves pure-function determinism.
 */
export function createTileEvent(
  tile: BoardTile,
  playerId: string,
  turn: number,
  seed: number,
): GameEvent | null {
  const normalizedSeed = Math.abs(Math.floor(seed));

  switch (tile.type) {
    case 'START':
      return null;

    case 'PAYDAY':
      return {
        id: `payday-${turn}-${tile.index}`,
        type: 'PAYDAY',
        playerId,
        titleKey: 'cards.payday.title',
        descriptionKey: 'cards.payday.description',
      };

    case 'OPPORTUNITY': {
      const card = OPPORTUNITY_DECK[normalizedSeed % OPPORTUNITY_DECK.length];
      return {
        id: `opp-${turn}-${card.assetId}`,
        type: 'OPPORTUNITY',
        playerId,
        titleKey: card.titleKey,
        descriptionKey: card.descriptionKey,
        assetId: card.assetId,
        cost: card.cost,
        passiveIncome: card.passiveIncome,
      };
    }

    case 'DOODAD': {
      const card = DOODAD_DECK[normalizedSeed % DOODAD_DECK.length];
      return {
        id: `doodad-${turn}-${card.id}`,
        type: 'DOODAD',
        playerId,
        titleKey: card.titleKey,
        descriptionKey: card.descriptionKey,
        cost: card.cost,
      };
    }

    case 'MARKET': {
      const card = MARKET_DECK[normalizedSeed % MARKET_DECK.length];
      return {
        id: `market-${turn}-${card.id}`,
        type: 'MARKET',
        playerId,
        titleKey: card.titleKey,
        descriptionKey: card.descriptionKey,
        bonusCash: card.bonusCash,
      };
    }
  }
}
