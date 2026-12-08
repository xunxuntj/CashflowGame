import { useTranslation } from 'react-i18next';
import { BOARD_TILES } from '../engine/board.ts';
import type { GameState } from '../engine/types.ts';

interface BoardProps {
  gameState: GameState;
  canRoll: boolean;
  isRolling: boolean;
  displayedDice: number;
  onRollDice: () => void;
}

/**
 * Maps a linear tile index (0..23) onto the perimeter of a 7x7 CSS grid.
 */
function getGridPosition(index: number): { gridColumn: number; gridRow: number } {
  if (index <= 6) {
    return { gridColumn: index + 1, gridRow: 1 };
  }
  if (index <= 11) {
    return { gridColumn: 7, gridRow: index - 5 };
  }
  if (index <= 18) {
    return { gridColumn: 19 - index, gridRow: 7 };
  }
  return { gridColumn: 1, gridRow: 25 - index };
}

export function Board({
  gameState,
  canRoll,
  isRolling,
  displayedDice,
  onRollDice,
}: BoardProps) {
  const { t } = useTranslation();
  const currentPlayerId = gameState.playerOrder[gameState.currentPlayerIndex];
  const currentPlayer = currentPlayerId ? gameState.players[currentPlayerId] : null;
  const players = gameState.playerOrder
    .map((id) => gameState.players[id])
    .filter((p) => Boolean(p));

  const lastRollPlayer = gameState.lastDiceRoll
    ? gameState.players[gameState.lastDiceRoll.playerId]
    : null;

  return (
    <section className="board-panel" aria-label={t('app.title')}>
      <div className="board-grid">
        {BOARD_TILES.map((tile) => {
          const coords = getGridPosition(tile.index);
          const occupants = players.filter((player) => player.position === tile.index);
          const isCurrentTile = currentPlayer?.position === tile.index;

          return (
            <div
              key={tile.index}
              style={{
                gridColumn: coords.gridColumn,
                gridRow: coords.gridRow,
              }}
              className={[
                'board-tile',
                `board-tile--${tile.type.toLowerCase()}`,
                isCurrentTile ? 'board-tile--active' : '',
              ]
                .filter(Boolean)
                .join(' ')}
              data-testid={`board-tile-${tile.index}`}
            >
              <div className="tile-header">
                <span className="tile-label">{t(tile.labelKey)}</span>
                <span className="tile-index num">{tile.index}</span>
              </div>

              <div className="tile-tokens">
                {occupants.map((player) => (
                  <span
                    key={player.id}
                    className={[
                      'player-token',
                      player.id === currentPlayerId ? 'player-token--current' : '',
                    ]
                      .filter(Boolean)
                      .join(' ')}
                    style={{ backgroundColor: player.color }}
                    title={player.name}
                    aria-label={player.name}
                  >
                    {player.name.slice(0, 1).toUpperCase()}
                  </span>
                ))}
              </div>
            </div>
          );
        })}

        <div className="board-center">
          <div className="turn-controls">
            {currentPlayer && (
              <div className="turn-indicator">
                <span
                  className="player-dot"
                  style={{ backgroundColor: currentPlayer.color }}
                />
                <span>{t('app.currentTurn', { name: currentPlayer.name })}</span>
              </div>
            )}

            <div
              className={`dice-box num ${isRolling ? 'dice-box--rolling' : ''}`}
              aria-live="polite"
              data-testid="dice-display"
            >
              {displayedDice}
            </div>

            <button
              type="button"
              className="btn btn-primary"
              onClick={onRollDice}
              disabled={!canRoll || isRolling}
              id="roll-dice-btn"
            >
              {isRolling
                ? t('board.rolling')
                : canRoll
                  ? t('board.rollDice')
                  : t('board.waitingForPlayer', { name: currentPlayer?.name ?? '' })}
            </button>

            {gameState.lastDiceRoll && lastRollPlayer && (
              <p className="last-roll-note">
                {t('board.lastRoll', {
                  name: lastRollPlayer.name,
                  value: gameState.lastDiceRoll.value,
                })}
                {gameState.lastDiceRoll.passedStart
                  ? ` · ${t('board.passedStartNote')}`
                  : ''}
              </p>
            )}
          </div>

          <div className="activity-section">
            <h3>{t('board.recentActivity')}</h3>
            {gameState.logs.length === 0 ? (
              <p className="empty-hint">{t('board.noActivity')}</p>
            ) : (
              <ul className="activity-list">
                {gameState.logs.slice(0, 6).map((entry) => (
                  <li key={entry.id}>{t(entry.messageKey, entry.params)}</li>
                ))}
              </ul>
            )}
          </div>
        </div>
      </div>
    </section>
  );
}
