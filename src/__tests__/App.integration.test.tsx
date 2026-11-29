import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import '../i18n/index.ts';
import App from '../App.tsx';
import { useGameStore } from '../store/gameStore.ts';

describe('CashflowGame App Integration', () => {
  beforeEach(() => {
    useGameStore.getState().leaveRoom();
  });

  it('renders accessible lobby form labels and starts a local match with board and ledger', () => {
    render(<App />);

    const nameInput = screen.getByLabelText('你的昵称');
    fireEvent.change(nameInput, { target: { value: '林致远' } });

    const startButton = screen.getByRole('button', { name: '开始本地对局' });
    fireEvent.click(startButton);

    // 24-tile board and finance panel should both be rendered.
    expect(screen.getByTestId('board-tile-0')).toBeInTheDocument();
    expect(screen.getByTestId('board-tile-23')).toBeInTheDocument();
    expect(screen.getByTestId('finance-cash')).toHaveTextContent('$560');

    // Borrow $1,000 bank loan and verify cash updates immediately.
    const borrowButton = screen.getByRole('button', { name: /借入 \$1,000/ });
    fireEvent.click(borrowButton);
    expect(screen.getByTestId('finance-cash')).toHaveTextContent('$1,560');
  });

  it('switches UI language between Simplified Chinese and English', () => {
    render(<App />);

    const langButton = screen.getByRole('button', { name: '语言' });
    fireEvent.click(langButton);

    expect(screen.getByRole('heading', { name: 'Cashflow Tabletop' })).toBeInTheDocument();
    expect(screen.getByLabelText('Your display name')).toBeInTheDocument();
  });
});
