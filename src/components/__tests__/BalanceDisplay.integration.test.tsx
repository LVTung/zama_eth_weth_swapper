import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { BalanceDisplay } from '../BalanceDisplay';

describe('BalanceDisplay Integration', () => {
  it('integrates correctly with useSwap hook data structure', () => {
    // Mock data that would come from useSwap hook
    const mockSwapData = {
      ethBalance: '1.234567890123456789',
      wethBalance: '0.987654321098765432',
      isLoadingBalances: false,
      error: null
    };

    render(
      <BalanceDisplay
        ethBalance={mockSwapData.ethBalance}
        wethBalance={mockSwapData.wethBalance}
        isLoading={mockSwapData.isLoadingBalances}
        error={mockSwapData.error || undefined}
      />
    );

    // Verify the component displays the formatted balances correctly
    expect(screen.getByText('1.234567890123456789')).toBeInTheDocument();
    expect(screen.getByText('0.987654321098765432')).toBeInTheDocument();
    
    // Verify no loading or error states are shown
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
    expect(screen.queryByText('Unable to fetch balances. Displaying fallback values.')).not.toBeInTheDocument();
  });

  it('handles useSwap loading state correctly', () => {
    const mockSwapData = {
      ethBalance: '0',
      wethBalance: '0',
      isLoadingBalances: true,
      error: null
    };

    render(
      <BalanceDisplay
        ethBalance={mockSwapData.ethBalance}
        wethBalance={mockSwapData.wethBalance}
        isLoading={mockSwapData.isLoadingBalances}
        error={mockSwapData.error || undefined}
      />
    );

    // Should show loading indicators
    const loadingTexts = screen.getAllByText('Loading...');
    expect(loadingTexts).toHaveLength(2);
  });

  it('handles useSwap error state correctly', () => {
    const mockSwapData = {
      ethBalance: '0',
      wethBalance: '0',
      isLoadingBalances: false,
      error: 'Failed to fetch balances. Please try again.'
    };

    render(
      <BalanceDisplay
        ethBalance={mockSwapData.ethBalance}
        wethBalance={mockSwapData.wethBalance}
        isLoading={mockSwapData.isLoadingBalances}
        error={mockSwapData.error}
      />
    );

    // Should show error fallback values and error message
    const fallbackValues = screen.getAllByText('0.0000');
    expect(fallbackValues).toHaveLength(2);
    expect(screen.getByText('Unable to fetch balances. Displaying fallback values.')).toBeInTheDocument();
  });

  it('displays very small balance amounts correctly', () => {
    const mockSwapData = {
      ethBalance: '0.000000000000000001',
      wethBalance: '0.000000000000000999',
      isLoadingBalances: false,
      error: null
    };

    render(
      <BalanceDisplay
        ethBalance={mockSwapData.ethBalance}
        wethBalance={mockSwapData.wethBalance}
        isLoading={mockSwapData.isLoadingBalances}
        error={mockSwapData.error || undefined}
      />
    );

    expect(screen.getByText('0.000000000000000001')).toBeInTheDocument();
    expect(screen.getByText('0.000000000000000999')).toBeInTheDocument();
  });

  it('displays very large balance amounts correctly', () => {
    const mockSwapData = {
      ethBalance: '999999.999999999999999999',
      wethBalance: '1000000.000000000000000001',
      isLoadingBalances: false,
      error: null
    };

    render(
      <BalanceDisplay
        ethBalance={mockSwapData.ethBalance}
        wethBalance={mockSwapData.wethBalance}
        isLoading={mockSwapData.isLoadingBalances}
        error={mockSwapData.error || undefined}
      />
    );

    expect(screen.getByText('999999.999999999999999999')).toBeInTheDocument();
    expect(screen.getByText('1000000.000000000000000001')).toBeInTheDocument();
  });
});