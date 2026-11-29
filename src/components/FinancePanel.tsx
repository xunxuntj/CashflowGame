import { useTranslation } from 'react-i18next';
import { calculateFinancialSummary } from '../engine/GameEngine.ts';
import { JOBS } from '../engine/jobs.ts';
import type { Player } from '../engine/types.ts';

interface FinancePanelProps {
  player: Player;
  canManageDebt: boolean;
  onBorrowBankLoan: () => void;
  onRepayBankLoan: () => void;
}

function formatMoney(value: number): string {
  const sign = value < 0 ? '-' : '';
  return `${sign}$${Math.abs(value).toLocaleString('en-US')}`;
}

export function FinancePanel({
  player,
  canManageDebt,
  onBorrowBankLoan,
  onRepayBankLoan,
}: FinancePanelProps) {
  const { t } = useTranslation();

  if (!player.statement) {
    return null;
  }

  const { statement } = player;
  const summary = calculateFinancialSummary(statement);
  const job = player.jobId ? JOBS[player.jobId] : null;
  const loansPayment =
    statement.expenses.schoolLoanPayment + statement.expenses.carLoanPayment;
  const canRepay =
    canManageDebt &&
    statement.liabilities.bankLoan > 0 &&
    statement.assets.cash >= Math.min(1000, statement.liabilities.bankLoan);

  return (
    <aside className="finance-panel" aria-label={t('finance.title')}>
      <div className="finance-header">
        <h2>{t('finance.title')}</h2>
        <span className="finance-player-meta">
          <span className="player-dot" style={{ backgroundColor: player.color }} />
          <span>{player.name}</span>
          {job ? <span>· {t(job.nameKey)}</span> : null}
        </span>
      </div>

      <div className="freedom-block">
        <div className="freedom-row">
          <span>{t('finance.freedomGoal')}</span>
          <strong className="num">{summary.freedomProgress}%</strong>
        </div>
        <div
          className="freedom-track"
          role="progressbar"
          aria-valuenow={summary.freedomProgress}
          aria-valuemin={0}
          aria-valuemax={100}
          aria-label={t('finance.freedomGoal')}
        >
          <div
            className="freedom-fill"
            style={{ width: `${summary.freedomProgress}%` }}
          />
        </div>
        <span className="empty-hint num">
          {t('finance.freedomRatio', {
            passive: statement.income.passiveIncome.toLocaleString('en-US'),
            expenses: summary.totalExpenses.toLocaleString('en-US'),
          })}
        </span>
      </div>

      <div className="kpi-strip">
        <div className="kpi-item">
          <span className="kpi-label">{t('finance.cash')}</span>
          <span className="kpi-value num" data-testid="finance-cash">
            {formatMoney(statement.assets.cash)}
          </span>
        </div>
        <div className="kpi-item">
          <span className="kpi-label">{t('finance.monthlyCashflow')}</span>
          <span
            className={[
              'kpi-value num',
              summary.monthlyCashflow >= 0
                ? 'kpi-value--positive'
                : 'kpi-value--negative',
            ].join(' ')}
            data-testid="finance-cashflow"
          >
            {summary.monthlyCashflow >= 0 ? '+' : ''}
            {formatMoney(summary.monthlyCashflow)}
          </span>
        </div>
      </div>

      <div className="ledger-section">
        <h3>{t('finance.income')}</h3>
        <div className="ledger-table">
          <div className="ledger-row">
            <span>{t('finance.salary')}</span>
            <span className="num">{formatMoney(statement.income.salary)}</span>
          </div>
          <div className="ledger-row">
            <span>{t('finance.passiveIncome')}</span>
            <span className="num">{formatMoney(statement.income.passiveIncome)}</span>
          </div>
          <div className="ledger-row ledger-row--total">
            <span>{t('finance.totalIncome')}</span>
            <span className="num">{formatMoney(summary.totalIncome)}</span>
          </div>
        </div>
      </div>

      <div className="ledger-section">
        <h3>{t('finance.expenses')}</h3>
        <div className="ledger-table">
          <div className="ledger-row">
            <span>{t('finance.taxes')}</span>
            <span className="num">{formatMoney(statement.expenses.taxes)}</span>
          </div>
          <div className="ledger-row">
            <span>{t('finance.housing')}</span>
            <span className="num">
              {formatMoney(statement.expenses.homeMortgagePayment)}
            </span>
          </div>
          <div className="ledger-row">
            <span>{t('finance.loans')}</span>
            <span className="num">{formatMoney(loansPayment)}</span>
          </div>
          <div className="ledger-row">
            <span>{t('finance.creditCard')}</span>
            <span className="num">
              {formatMoney(statement.expenses.creditCardPayment)}
            </span>
          </div>
          <div className="ledger-row">
            <span>{t('finance.otherExpenses')}</span>
            <span className="num">
              {formatMoney(statement.expenses.otherExpenses)}
            </span>
          </div>
          <div className="ledger-row ledger-row--total">
            <span>{t('finance.totalExpenses')}</span>
            <span className="num">{formatMoney(summary.totalExpenses)}</span>
          </div>
        </div>
      </div>

      <div className="ledger-section">
        <h3>{t('finance.assets')}</h3>
        {statement.assets.holdings.length === 0 ? (
          <p className="empty-hint">{t('finance.noAssets')}</p>
        ) : (
          <ul className="holdings-list">
            {statement.assets.holdings.map((holding) => (
              <li key={holding.id}>
                <span>{t(holding.nameKey, { defaultValue: holding.id })}</span>
                <span className="num">
                  {t('finance.holdingMeta', {
                    income: holding.passiveIncome * holding.quantity,
                    qty: holding.quantity,
                  })}
                </span>
              </li>
            ))}
          </ul>
        )}
      </div>

      <div className="ledger-section">
        <h3>{t('finance.liabilities')}</h3>
        <div className="ledger-table">
          <div className="ledger-row">
            <span>{t('finance.bankLoan')}</span>
            <span className="num">{formatMoney(statement.liabilities.bankLoan)}</span>
          </div>
          <div className="ledger-row ledger-row--total">
            <span>{t('finance.totalLiabilities')}</span>
            <span className="num">{formatMoney(summary.totalLiabilities)}</span>
          </div>
        </div>
        <div className="debt-actions">
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onBorrowBankLoan}
            disabled={!canManageDebt}
            id="borrow-loan-btn"
          >
            {t('finance.borrowBank')}
          </button>
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={onRepayBankLoan}
            disabled={!canRepay}
            id="repay-loan-btn"
          >
            {t('finance.repayBank')}
          </button>
        </div>
      </div>
    </aside>
  );
}
