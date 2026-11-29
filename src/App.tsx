import { useEffect, useRef, useState } from 'react';
import type { FormEvent } from 'react';
import { useTranslation } from 'react-i18next';
import { Board } from './components/Board.tsx';
import { EventModal } from './components/EventModal.tsx';
import { FinancePanel } from './components/FinancePanel.tsx';
import { calculateFinancialSummary } from './engine/GameEngine.ts';
import { JOB_LIST } from './engine/jobs.ts';
import { useGameStore } from './store/gameStore.ts';
import { isSupabaseConfigured } from './supabaseClient.ts';
import './App.css';

type LobbyTab = 'local' | 'create' | 'join';

function rollLocalDie(): number {
  if (typeof crypto !== 'undefined' && typeof crypto.getRandomValues === 'function') {
    const buf = new Uint32Array(1);
    crypto.getRandomValues(buf);
    return (buf[0] % 6) + 1;
  }
  return Math.floor(Math.random() * 6) + 1;
}

export function App() {
  const { t, i18n } = useTranslation();
  const {
    mode,
    roomId,
    localPlayerId,
    gameState,
    isLoading,
    isSubmitting,
    error,
    clearError,
    startLocalGame,
    createCloudRoom,
    joinCloudRoom,
    dispatchAction,
    leaveRoom,
    unsubscribe,
  } = useGameStore();

  const [lobbyTab, setLobbyTab] = useState<LobbyTab>('local');
  const [playerName, setPlayerName] = useState('');
  const [companionName, setCompanionName] = useState('');
  const [roomName, setRoomName] = useState('');
  const [joinRoomId, setJoinRoomId] = useState('');
  const [selectedJobId, setSelectedJobId] = useState(JOB_LIST[0].id);
  const [formError, setFormError] = useState<string | null>(null);
  const [copiedRoom, setCopiedRoom] = useState(false);

  const [isRolling, setIsRolling] = useState(false);
  const [displayedDice, setDisplayedDice] = useState(1);
  const rollIntervalRef = useRef<number | null>(null);
  const rollTimeoutRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (rollIntervalRef.current !== null) window.clearInterval(rollIntervalRef.current);
      if (rollTimeoutRef.current !== null) window.clearTimeout(rollTimeoutRef.current);
      unsubscribe();
    };
  }, [unsubscribe]);

  useEffect(() => {
    if (gameState?.lastDiceRoll) {
      setDisplayedDice(gameState.lastDiceRoll.value);
    }
  }, [gameState?.lastDiceRoll]);

  const toggleLanguage = () => {
    const nextLang = i18n.language === 'zh-CN' ? 'en' : 'zh-CN';
    void i18n.changeLanguage(nextLang);
  };

  const handleLobbySubmit = async (e: FormEvent) => {
    e.preventDefault();
    setFormError(null);
    clearError();

    if (!playerName.trim()) {
      setFormError(t('errors.nameRequired'));
      return;
    }

    if (lobbyTab === 'local') {
      startLocalGame(playerName, selectedJobId, companionName);
      return;
    }

    if (lobbyTab === 'create') {
      await createCloudRoom(roomName, playerName, selectedJobId);
      return;
    }

    await joinCloudRoom(joinRoomId, playerName, selectedJobId);
  };

  const handleCopyRoomId = async () => {
    if (!roomId || !navigator.clipboard) return;
    await navigator.clipboard.writeText(roomId);
    setCopiedRoom(true);
    window.setTimeout(() => setCopiedRoom(false), 1800);
  };

  const currentPlayerId = gameState
    ? gameState.playerOrder[gameState.currentPlayerIndex]
    : null;
  const activePlayer =
    gameState && currentPlayerId ? gameState.players[currentPlayerId] : null;
  const viewedPlayer =
    gameState && mode === 'cloud' && localPlayerId && gameState.players[localPlayerId]
      ? gameState.players[localPlayerId]
      : activePlayer;

  const canActAsCurrentPlayer = Boolean(
    gameState &&
      gameState.status === 'PLAYING' &&
      currentPlayerId &&
      (mode === 'local' || currentPlayerId === localPlayerId),
  );

  const canRoll = Boolean(
    canActAsCurrentPlayer && !gameState?.pendingEvent && !isSubmitting,
  );

  const handleRollDice = () => {
    if (!canRoll || !currentPlayerId || isRolling) return;
    setIsRolling(true);

    rollIntervalRef.current = window.setInterval(() => {
      setDisplayedDice((prev) => (prev % 6) + 1);
    }, 75);

    rollTimeoutRef.current = window.setTimeout(() => {
      if (rollIntervalRef.current !== null) {
        window.clearInterval(rollIntervalRef.current);
        rollIntervalRef.current = null;
      }
      const diceValue = rollLocalDie();
      const eventSeed = Math.floor(Math.random() * 1_000_000);
      setDisplayedDice(diceValue);
      setIsRolling(false);

      void dispatchAction({
        type: 'ROLL_DICE',
        payload: { playerId: currentPlayerId, diceValue, eventSeed },
      });
    }, 420);
  };

  const handleResolveEvent = (decision: 'ACCEPT' | 'DECLINE') => {
    if (!gameState?.pendingEvent) return;
    void dispatchAction({
      type: 'RESOLVE_EVENT',
      payload: { playerId: gameState.pendingEvent.playerId, decision },
    });
  };

  const handleBorrowBankLoan = () => {
    if (!viewedPlayer) return;
    void dispatchAction({
      type: 'ADD_LIABILITY',
      payload: {
        playerId: viewedPlayer.id,
        liabilityType: 'bankLoan',
        amount: 1000,
        interest: 100,
      },
    });
  };

  const handleRepayBankLoan = () => {
    if (!viewedPlayer) return;
    void dispatchAction({
      type: 'PAY_OFF_LIABILITY',
      payload: {
        playerId: viewedPlayer.id,
        liabilityType: 'bankLoan',
        amount: 1000,
      },
    });
  };

  const activeError = formError ?? (error ? t(error, { defaultValue: error }) : null);
  const winner =
    gameState?.winnerId && gameState.players[gameState.winnerId]
      ? gameState.players[gameState.winnerId]
      : null;

  const canSeePendingModal = Boolean(
    gameState?.pendingEvent &&
      (mode === 'local' || gameState.pendingEvent.playerId === localPlayerId),
  );

  return (
    <div className="app-shell">
      <header className="topbar">
        <div className="topbar-brand">
          <span className="topbar-title">{t('app.title')}</span>
          {gameState && (
            <span className="topbar-meta">
              <span>{mode === 'cloud' ? t('app.cloudMode') : t('app.localMode')}</span>
              <span>·</span>
              <span className="num">{t('app.turnLabel', { turn: gameState.turn })}</span>
            </span>
          )}
        </div>

        <div className="topbar-actions">
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={toggleLanguage}
            aria-label={t('app.language')}
          >
            {i18n.language === 'zh-CN' ? 'EN' : '中文'}
          </button>
          {gameState && (
            <button
              type="button"
              className="btn btn-secondary btn-sm"
              onClick={leaveRoom}
            >
              {t('app.leaveRoom')}
            </button>
          )}
        </div>
      </header>

      {activeError && (
        <div className="banner-error" role="alert">
          <span>{activeError}</span>
          <button
            type="button"
            className="btn btn-ghost btn-sm"
            onClick={() => {
              setFormError(null);
              clearError();
            }}
          >
            ✕
          </button>
        </div>
      )}

      {!gameState && (
        <main className="lobby-container">
          <div className="lobby-header">
            <h1>{t('app.title')}</h1>
            <p>{t('app.subtitle')}</p>
          </div>

          <section className="lobby-panel" aria-label={t('app.title')}>
            <div className="tab-bar" role="tablist">
              {(['local', 'create', 'join'] as const).map((tab) => (
                <button
                  key={tab}
                  type="button"
                  role="tab"
                  aria-selected={lobbyTab === tab}
                  className="tab-btn"
                  onClick={() => {
                    setLobbyTab(tab);
                    setFormError(null);
                    clearError();
                  }}
                >
                  {t(`lobby.tabs.${tab}`)}
                </button>
              ))}
            </div>

            <form className="lobby-form" onSubmit={handleLobbySubmit}>
              {lobbyTab !== 'local' && !isSupabaseConfigured && (
                <div className="notice-box">{t('lobby.cloudUnavailable')}</div>
              )}

              <div className="field-grid">
                <div className="field">
                  <label htmlFor="player-name-input">{t('lobby.playerNameLabel')}</label>
                  <input
                    id="player-name-input"
                    type="text"
                    value={playerName}
                    onChange={(e) => setPlayerName(e.target.value)}
                    placeholder={t('lobby.playerNamePlaceholder')}
                    maxLength={24}
                    required
                  />
                </div>

                {lobbyTab === 'local' && (
                  <div className="field">
                    <label htmlFor="companion-name-input">
                      {t('lobby.companionNameLabel')}
                    </label>
                    <input
                      id="companion-name-input"
                      type="text"
                      value={companionName}
                      onChange={(e) => setCompanionName(e.target.value)}
                      placeholder={t('lobby.companionNamePlaceholder')}
                      maxLength={24}
                    />
                  </div>
                )}

                {lobbyTab === 'create' && (
                  <div className="field">
                    <label htmlFor="room-name-input">{t('lobby.roomNameLabel')}</label>
                    <input
                      id="room-name-input"
                      type="text"
                      value={roomName}
                      onChange={(e) => setRoomName(e.target.value)}
                      placeholder={t('lobby.roomNamePlaceholder')}
                      maxLength={40}
                    />
                  </div>
                )}

                {lobbyTab === 'join' && (
                  <div className="field">
                    <label htmlFor="room-id-input">{t('lobby.roomIdLabel')}</label>
                    <input
                      id="room-id-input"
                      type="text"
                      value={joinRoomId}
                      onChange={(e) => setJoinRoomId(e.target.value)}
                      placeholder={t('lobby.roomIdPlaceholder')}
                      required
                    />
                  </div>
                )}
              </div>

              <div className="field">
                <label>{t('lobby.professionLabel')}</label>
                <div className="job-grid">
                  {JOB_LIST.map((job) => {
                    const summary = calculateFinancialSummary(job.initialStatement);
                    return (
                      <button
                        key={job.id}
                        type="button"
                        className="job-option"
                        aria-pressed={selectedJobId === job.id}
                        onClick={() => setSelectedJobId(job.id)}
                      >
                        <span className="job-name">{t(job.nameKey)}</span>
                        <span className="job-summary">{t(job.summaryKey)}</span>
                        <span className="job-meta num">
                          {t('lobby.salaryMeta', {
                            salary: job.initialStatement.income.salary.toLocaleString('en-US'),
                            expenses: summary.totalExpenses.toLocaleString('en-US'),
                            cash: job.initialStatement.assets.cash.toLocaleString('en-US'),
                          })}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div>
                <button
                  type="submit"
                  className="btn btn-primary"
                  disabled={
                    isLoading || (lobbyTab !== 'local' && !isSupabaseConfigured)
                  }
                  id="lobby-submit-btn"
                >
                  {lobbyTab === 'local'
                    ? t('lobby.startLocal')
                    : lobbyTab === 'create'
                      ? t('lobby.createRoom')
                      : t('lobby.joinRoom')}
                </button>
              </div>
            </form>
          </section>
        </main>
      )}

      {gameState && gameState.status === 'WAITING' && (
        <main className="waiting-card">
          <h1>{t('lobby.waitingTitle')}</h1>
          <p className="modal-description">{t('lobby.waitingHint')}</p>

          {roomId && (
            <div className="waiting-room-id">
              <span className="num">{roomId}</span>
              <button
                type="button"
                className="btn btn-secondary btn-sm"
                onClick={handleCopyRoomId}
              >
                {copiedRoom ? t('app.copied') : t('app.copyRoomId')}
              </button>
            </div>
          )}

          <div>
            <h3>
              {t('lobby.playersJoined', { count: gameState.playerOrder.length })}
            </h3>
            <ul className="player-roster">
              {gameState.playerOrder.map((id) => {
                const player = gameState.players[id];
                if (!player) return null;
                return (
                  <li key={player.id}>
                    <span className="finance-player-meta">
                      <span
                        className="player-dot"
                        style={{ backgroundColor: player.color }}
                      />
                      <span>{player.name}</span>
                    </span>
                    <span className="empty-hint">
                      {player.jobId ? t(`jobs.${player.jobId}.name`) : ''}
                    </span>
                  </li>
                );
              })}
            </ul>
          </div>

          <div>
            <button
              type="button"
              className="btn btn-primary"
              disabled={isSubmitting}
              onClick={() => void dispatchAction({ type: 'START_GAME' })}
            >
              {t('lobby.startMatch')}
            </button>
          </div>
        </main>
      )}

      {gameState && gameState.status !== 'WAITING' && (
        <main className="game-layout">
          <Board
            gameState={gameState}
            canRoll={canRoll}
            isRolling={isRolling}
            displayedDice={displayedDice}
            onRollDice={handleRollDice}
          />

          {viewedPlayer && (
            <FinancePanel
              player={viewedPlayer}
              canManageDebt={
                gameState.status === 'PLAYING' &&
                !isSubmitting &&
                (mode === 'local' || viewedPlayer.id === localPlayerId)
              }
              onBorrowBankLoan={handleBorrowBankLoan}
              onRepayBankLoan={handleRepayBankLoan}
            />
          )}
        </main>
      )}

      {canSeePendingModal && gameState?.pendingEvent && (
        <EventModal
          event={gameState.pendingEvent}
          player={gameState.players[gameState.pendingEvent.playerId] ?? null}
          isSubmitting={isSubmitting}
          onResolve={handleResolveEvent}
        />
      )}

      {gameState?.status === 'FINISHED' && winner && (
        <div className="modal-backdrop">
          <div
            className="modal-card"
            role="dialog"
            aria-modal="true"
            aria-labelledby="victory-modal-title"
            data-testid="victory-modal"
          >
            <span className="modal-kicker modal-kicker--opportunity">
              {t('app.title')}
            </span>
            <h2 id="victory-modal-title" className="modal-title">
              {t('modal.victoryTitle')}
            </h2>
            <p className="modal-description">
              {t('modal.victoryBody', { name: winner.name })}
            </p>
            <div className="modal-actions">
              <button
                type="button"
                className="btn btn-primary"
                onClick={leaveRoom}
              >
                {t('modal.playAgain')}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

export default App;
