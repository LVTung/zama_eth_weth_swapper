import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SwapControls } from '../components/SwapControls';
import { BalanceDisplay } from '../components/BalanceDisplay';
import { useSwap } from '../hooks/useSwap';
import type { PublicClient, WalletClient } from 'viem';

// Mock the useSwap hook
vi.mock('../hooks/useSwap');

const mockUseSwap = vi.mocked(useSwap);

describe('Swap Flow Integration Tests', () => {
  const mockPublicClient = {} as PublicClient;
  const mockWalletClient = {} as WalletClient;
  const mockWalletAddress = '0x1234567890123456789012345678901234567890';

  const mockSwapHookReturn = {
    ethBalance: '1.5',
    wethBalance: '2.0',
    isSwapping: false,
    swapEthToWeth: vi.fn(),
    swapWethToEth: vi.fn(),
    refreshBalances: vi.fn(),
    error: null,
    transactionStatus: 'idle' as const,
    validateBalance: vi.fn(),
    validationErrors: {},
    isLoadingBalances: false
  };

  beforeEach(() => {
    vi.clearAllMocks();
    mockUseSwap.mockReturnValue(mockSwapHookReturn);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Complete swap interface integration', () => {
    it('should integrate SwapControls and BalanceDisplay with useSwap hook', () => {
      const TestComponent = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);
        const [ethAmount, setEthAmount] = React.useState('');
        const [wethAmount, setWethAmount] = React.useState('');

        return (
          <div>
            <BalanceDisplay
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoading={swapHook.isLoadingBalances}
              error={swapHook.error || undefined}
            />
            <SwapControls
              ethAmount={ethAmount}
              wethAmount={wethAmount}
              onEthAmountChange={setEthAmount}
              onWethAmountChange={setWethAmount}
              onSwapEthToWeth={() => swapHook.swapEthToWeth(ethAmount)}
              onSwapWethToEth={() => swapHook.swapWethToEth(wethAmount)}
              isSwapping={swapHook.isSwapping}
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoadingBalances={swapHook.isLoadingBalances}
              validationErrors={swapHook.validationErrors}
            />
          </div>
        );
      };

      render(<TestComponent />);

      // Verify BalanceDisplay shows correct balances
      expect(screen.getByText('1.5')).toBeInTheDocument();
      expect(screen.getByText('2.0')).toBeInTheDocument();

      // Verify SwapControls shows correct balances
      expect(screen.getByText('Balance: 1.5 ETH')).toBeInTheDocument();
      expect(screen.getByText('Balance: 2.0 WETH')).toBeInTheDocument();

      // Verify useSwap hook was called with correct parameters
      expect(mockUseSwap).toHaveBeenCalledWith(mockPublicClient, mockWalletClient, mockWalletAddress);
    });

    it('should handle complete ETH to WETH swap flow', async () => {
      const mockSwapEthToWeth = vi.fn().mockResolvedValue(true);
      mockUseSwap.mockReturnValue({
        ...mockSwapHookReturn,
        swapEthToWeth: mockSwapEthToWeth
      });

      const TestComponent = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);
        const [ethAmount, setEthAmount] = React.useState('');

        return (
          <SwapControls
            ethAmount={ethAmount}
            wethAmount=""
            onEthAmountChange={setEthAmount}
            onWethAmountChange={() => {}}
            onSwapEthToWeth={() => swapHook.swapEthToWeth(ethAmount)}
            onSwapWethToEth={() => swapHook.swapWethToEth('')}
            isSwapping={swapHook.isSwapping}
            ethBalance={swapHook.ethBalance}
            wethBalance={swapHook.wethBalance}
            isLoadingBalances={swapHook.isLoadingBalances}
            validationErrors={swapHook.validationErrors}
          />
        );
      };

      render(<TestComponent />);

      // Enter ETH amount
      const ethInput = screen.getByLabelText('ETH Amount');
      fireEvent.change(ethInput, { target: { value: '1.0' } });

      // Click swap button
      const swapButton = screen.getByText('Swap ETH → WETH');
      fireEvent.click(swapButton);

      // Verify swap function was called
      await waitFor(() => {
        expect(mockSwapEthToWeth).toHaveBeenCalledWith('1.0');
      });
    });

    it('should handle complete WETH to ETH swap flow', async () => {
      const mockSwapWethToEth = vi.fn().mockResolvedValue(true);
      mockUseSwap.mockReturnValue({
        ...mockSwapHookReturn,
        swapWethToEth: mockSwapWethToEth
      });

      const TestComponent = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);
        const [wethAmount, setWethAmount] = React.useState('');

        return (
          <SwapControls
            ethAmount=""
            wethAmount={wethAmount}
            onEthAmountChange={() => {}}
            onWethAmountChange={setWethAmount}
            onSwapEthToWeth={() => swapHook.swapEthToWeth('')}
            onSwapWethToEth={() => swapHook.swapWethToEth(wethAmount)}
            isSwapping={swapHook.isSwapping}
            ethBalance={swapHook.ethBalance}
            wethBalance={swapHook.wethBalance}
            isLoadingBalances={swapHook.isLoadingBalances}
            validationErrors={swapHook.validationErrors}
          />
        );
      };

      render(<TestComponent />);

      // Enter WETH amount
      const wethInput = screen.getByLabelText('WETH Amount');
      fireEvent.change(wethInput, { target: { value: '0.5' } });

      // Click swap button
      const swapButton = screen.getByText('Swap WETH → ETH');
      fireEvent.click(swapButton);

      // Verify swap function was called
      await waitFor(() => {
        expect(mockSwapWethToEth).toHaveBeenCalledWith('0.5');
      });
    });
  });

  describe('Loading state integration', () => {
    it('should show loading states across all components', () => {
      mockUseSwap.mockReturnValue({
        ...mockSwapHookReturn,
        isLoadingBalances: true
      });

      const TestComponent = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);

        return (
          <div>
            <BalanceDisplay
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoading={swapHook.isLoadingBalances}
              error={swapHook.error || undefined}
            />
            <SwapControls
              ethAmount="1.0"
              wethAmount="0.5"
              onEthAmountChange={() => {}}
              onWethAmountChange={() => {}}
              onSwapEthToWeth={() => {}}
              onSwapWethToEth={() => {}}
              isSwapping={swapHook.isSwapping}
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoadingBalances={swapHook.isLoadingBalances}
              validationErrors={swapHook.validationErrors}
            />
          </div>
        );
      };

      render(<TestComponent />);

      // BalanceDisplay should show loading
      expect(screen.getAllByText('Loading...')).toHaveLength(2); // 2 in BalanceDisplay

      // SwapControls buttons should be disabled
      const ethButton = screen.getByText('Swap ETH → WETH');
      const wethButton = screen.getByText('Swap WETH → ETH');
      expect(ethButton).toBeDisabled();
      expect(wethButton).toBeDisabled();
    });

    it('should show swapping states across all components', () => {
      mockUseSwap.mockReturnValue({
        ...mockSwapHookReturn,
        isSwapping: true,
        transactionStatus: 'pending'
      });

      const TestComponent = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);

        return (
          <SwapControls
            ethAmount="1.0"
            wethAmount="0.5"
            onEthAmountChange={() => {}}
            onWethAmountChange={() => {}}
            onSwapEthToWeth={() => {}}
            onSwapWethToEth={() => {}}
            isSwapping={swapHook.isSwapping}
            ethBalance={swapHook.ethBalance}
            wethBalance={swapHook.wethBalance}
            isLoadingBalances={swapHook.isLoadingBalances}
            validationErrors={swapHook.validationErrors}
          />
        );
      };

      render(<TestComponent />);

      // Should show processing state
      expect(screen.getAllByText('Processing...')).toHaveLength(2);

      // Inputs should be disabled
      const ethInput = screen.getByLabelText('ETH Amount');
      const wethInput = screen.getByLabelText('WETH Amount');
      expect(ethInput).toBeDisabled();
      expect(wethInput).toBeDisabled();
    });
  });

  describe('Error state integration', () => {
    it('should show error states across all components', () => {
      const errorMessage = 'Failed to fetch balances';
      mockUseSwap.mockReturnValue({
        ...mockSwapHookReturn,
        error: errorMessage,
        ethBalance: '0',
        wethBalance: '0'
      });

      const TestComponent = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);

        return (
          <BalanceDisplay
            ethBalance={swapHook.ethBalance}
            wethBalance={swapHook.wethBalance}
            isLoading={swapHook.isLoadingBalances}
            error={swapHook.error || undefined}
          />
        );
      };

      render(<TestComponent />);

      // BalanceDisplay should show error state
      expect(screen.getByText('Unable to fetch balances. Displaying fallback values.')).toBeInTheDocument();
      expect(screen.getAllByText('0.0000')).toHaveLength(2);
    });

    it('should show validation errors in SwapControls', () => {
      const validationErrors = {
        eth: 'Insufficient ETH balance',
        weth: 'Invalid amount format'
      };

      mockUseSwap.mockReturnValue({
        ...mockSwapHookReturn,
        validationErrors
      });

      const TestComponent = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);

        return (
          <SwapControls
            ethAmount="2.0"
            wethAmount="invalid"
            onEthAmountChange={() => {}}
            onWethAmountChange={() => {}}
            onSwapEthToWeth={() => {}}
            onSwapWethToEth={() => {}}
            isSwapping={swapHook.isSwapping}
            ethBalance={swapHook.ethBalance}
            wethBalance={swapHook.wethBalance}
            isLoadingBalances={swapHook.isLoadingBalances}
            validationErrors={swapHook.validationErrors}
          />
        );
      };

      render(<TestComponent />);

      // Should show validation errors
      expect(screen.getByText('Insufficient ETH balance')).toBeInTheDocument();
      expect(screen.getByText('Invalid amount format')).toBeInTheDocument();

      // Buttons should be disabled
      const ethButton = screen.getByText('Swap ETH → WETH');
      const wethButton = screen.getByText('Swap WETH → ETH');
      expect(ethButton).toBeDisabled();
      expect(wethButton).toBeDisabled();
    });
  });

  describe('Wallet connection integration', () => {
    it('should handle wallet disconnection', () => {
      mockUseSwap.mockReturnValue({
        ...mockSwapHookReturn,
        ethBalance: '0',
        wethBalance: '0',
        error: 'Wallet not connected. Please connect your wallet first.'
      });

      const TestComponent = () => {
        const swapHook = useSwap(null, null, null);

        return (
          <div>
            <BalanceDisplay
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoading={swapHook.isLoadingBalances}
              error={swapHook.error || undefined}
            />
            <SwapControls
              ethAmount="1.0"
              wethAmount="0.5"
              onEthAmountChange={() => {}}
              onWethAmountChange={() => {}}
              onSwapEthToWeth={() => {}}
              onSwapWethToEth={() => {}}
              isSwapping={swapHook.isSwapping}
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoadingBalances={swapHook.isLoadingBalances}
              validationErrors={swapHook.validationErrors}
            />
          </div>
        );
      };

      render(<TestComponent />);

      // Should show zero balances in BalanceDisplay
      expect(screen.getAllByText('0.0000')).toHaveLength(2); // 2 in BalanceDisplay

      // Should show error message
      expect(screen.getByText('Unable to fetch balances. Displaying fallback values.')).toBeInTheDocument();
    });

    it('should handle wallet connection state changes', () => {
      const { rerender } = render(
        <div>
          <BalanceDisplay
            ethBalance="0"
            wethBalance="0"
            isLoading={false}
            error="Wallet not connected"
          />
        </div>
      );

      // Initially disconnected
      expect(screen.getAllByText('0.0000')).toHaveLength(2);

      // Connect wallet
      rerender(
        <div>
          <BalanceDisplay
            ethBalance="1.5"
            wethBalance="2.0"
            isLoading={false}
          />
        </div>
      );

      // Should show actual balances
      expect(screen.getByText('1.5')).toBeInTheDocument();
      expect(screen.getByText('2.0')).toBeInTheDocument();
    });
  });

  describe('Real-time validation integration', () => {
    it('should validate input in real-time with balance checking', () => {
      const mockValidateBalance = vi.fn();
      mockUseSwap.mockReturnValue({
        ...mockSwapHookReturn,
        validateBalance: mockValidateBalance
      });

      const TestComponent = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);
        const [ethAmount, setEthAmount] = React.useState('');

        const handleEthAmountChange = (value: string) => {
          setEthAmount(value);
          if (value) {
            swapHook.validateBalance(value, 'eth');
          }
        };

        return (
          <SwapControls
            ethAmount={ethAmount}
            wethAmount=""
            onEthAmountChange={handleEthAmountChange}
            onWethAmountChange={() => {}}
            onSwapEthToWeth={() => {}}
            onSwapWethToEth={() => {}}
            isSwapping={swapHook.isSwapping}
            ethBalance={swapHook.ethBalance}
            wethBalance={swapHook.wethBalance}
            isLoadingBalances={swapHook.isLoadingBalances}
            validationErrors={swapHook.validationErrors}
          />
        );
      };

      render(<TestComponent />);

      // Enter amount
      const ethInput = screen.getByLabelText('ETH Amount');
      fireEvent.change(ethInput, { target: { value: '1.0' } });

      // Should trigger validation
      expect(mockValidateBalance).toHaveBeenCalledWith('1.0', 'eth');
    });
  });

  describe('Transaction status integration', () => {
    it('should reflect transaction status across components', () => {
      mockUseSwap.mockReturnValue({
        ...mockSwapHookReturn,
        transactionStatus: 'success',
        error: null
      });

      const TestComponent = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);

        return (
          <div data-testid="transaction-status">
            Status: {swapHook.transactionStatus}
            {swapHook.error && <div>Error: {swapHook.error}</div>}
          </div>
        );
      };

      render(<TestComponent />);

      expect(screen.getByText('Status: success')).toBeInTheDocument();
      expect(screen.queryByText(/Error:/)).not.toBeInTheDocument();
    });

    it('should handle transaction error status', () => {
      mockUseSwap.mockReturnValue({
        ...mockSwapHookReturn,
        transactionStatus: 'error',
        error: 'Transaction failed'
      });

      const TestComponent = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);

        return (
          <div data-testid="transaction-status">
            Status: {swapHook.transactionStatus}
            {swapHook.error && <div>Error: {swapHook.error}</div>}
          </div>
        );
      };

      render(<TestComponent />);

      expect(screen.getByText('Status: error')).toBeInTheDocument();
      expect(screen.getByText('Error: Transaction failed')).toBeInTheDocument();
    });
  });
});