import { useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import { calculateFinancialSummary } from '../engine/GameEngine.ts';
import type { GameEvent, Player } from '../engine/types.ts';

interface EventModalProps {
  event: GameEvent | null;
  player: Player | null;
  isSubmitting: boolean;
  onResolve: (decision: 'ACCEPT' | 'DECLINE') => void;
}

function formatMoney(value: number): string {
  const sign = value < 0 ? '-' : '';
  return `${sign}$${Math.abs(value).toLocaleString('en-US')}`;
}

export function EventModal({
  event,
  player,
  isSubmitting,
  onResolve,
}: EventModalProps) {
  const { t } = useTranslation();

  useEffect(() => {
    if (!event || event.type !== 'OPPORTUNITY') return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !isSubmitting) {
        onResolve('DECLINE');
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [event, isSubmitting, onResolve]);

  if (!event || !player?.statement) {
    return null;
  }

  const cash = player.statement.assets.cash;
  const cost = event.cost ?? 0;
  const passiveIncome = event.passiveIncome ?? 0;
  const canAfford = cash >= cost;
  const deficit = Math.max(0, cost - cash);
  const monthlyYield = cost > 0 ? ((passiveIncome / cost) * 100).toFixed(1) : '0.0';
  const summary = calculateFinancialSummary(player.statement);

  const kickerMap = {
    OPPORTUNITY: 'modal.opportunityTag',
    DOODAD: 'modal.doodadTag',
    PAYDAY: 'modal.paydayTag',
    MARKET: 'modal.marketTag',
  } as const;

  return (
    <div className="modal-backdrop">
      <div
        className="modal-card"
        role="dialog"
        aria-modal="true"
        aria-labelledby="event-modal-title"
        data-testid="event-modal"
      >
        <span
          className={`modal-kicker modal-kicker--${event.type.toLowerCase()}`}
        >
          {t(kickerMap[event.type])}
        </span>

        <h2 id="event-modal-title" className="modal-title">
          {t(event.titleKey)}
        </h2>

        <p className="modal-description">{t(event.descriptionKey)}</p>

        <div className="modal-metrics">
          {event.type === 'OPPORTUNITY' && (
            <>
              <div className="modal-metric-row">
                <span>{t('modal.cost')}</span>
                <strong className="num">{formatMoney(cost)}</strong>
              </div>
              <div className="modal-metric-row">
                <span>{t('modal.monthlyPassive')}</span>
                <strong className="num">+{formatMoney(passiveIncome)}</strong>
              </div>
              <div className="modal-metric-row">
                <span>{t('modal.roi')}</span>
                <strong className="num">{monthlyYield}%</strong>
              </div>
            </>
          )}

          {event.type === 'DOODAD' && (
            <div className="modal-metric-row">
              <span>{t('modal.cost')}</span>
              <strong className="num">-{formatMoney(cost)}</strong>
            </div>
          )}

          {event.type === 'PAYDAY' && (
            <div className="modal-metric-row">
              <span>{t('modal.paydayAmount')}</span>
              <strong className="num">
                {summary.monthlyCashflow >= 0 ? '+' : ''}
                {formatMoney(summary.monthlyCashflow)}
              </strong>
            </div>
          )}

          {event.type === 'MARKET' && (
            <div className="modal-metric-row">
              <span>{t('modal.bonus')}</span>
              <strong className="num">+{formatMoney(event.bonusCash ?? 0)}</strong>
            </div>
          )}
        </div>

        {event.type === 'OPPORTUNITY' && !canAfford && (
          <p className="modal-hint">
            {t('modal.insufficientCash', {
              deficit: deficit.toLocaleString('en-US'),
            })}
          </p>
        )}

        {event.type === 'DOODAD' && !canAfford && (
          <p className="modal-hint">{t('modal.doodadLoanHint')}</p>
        )}

        <div className="modal-actions">
          {event.type === 'OPPORTUNITY' && (
            <>
              <button
                type="button"
                className="btn btn-secondary"
                onClick={() => onResolve('DECLINE')}
                disabled={isSubmitting}
              >
                {t('modal.skip')}
              </button>
              <button
                type="button"
                className="btn btn-primary"
                onClick={() => onResolve('ACCEPT')}
                disabled={!canAfford || isSubmitting}
                id="buy-asset-btn"
              >
                {t('modal.buyAsset')}
              </button>
            </>
          )}

          {event.type === 'DOODAD' && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onResolve('ACCEPT')}
              disabled={isSubmitting}
            >
              {t('modal.payExpense')}
            </button>
          )}

          {event.type === 'PAYDAY' && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onResolve('ACCEPT')}
              disabled={isSubmitting}
            >
              {t('modal.collectPayday')}
            </button>
          )}

          {event.type === 'MARKET' && (
            <button
              type="button"
              className="btn btn-primary"
              onClick={() => onResolve('ACCEPT')}
              disabled={isSubmitting}
            >
              {t('modal.collectBonus')}
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
