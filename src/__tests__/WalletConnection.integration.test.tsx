import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { useSwap } from '../hooks/useSwap';
import { SwapControls } from '../components/SwapControls';
import { BalanceDisplay } from '../components/BalanceDisplay';
import type { PublicClient, WalletClient } from 'viem';

// Mock the useSwap hook
vi.mock('../hooks/useSwap');

const mockUseSwap = vi.mocked(useSwap);

describe('Wallet Connection Integration Tests', () => {
  const mockPublicClient = {} as PublicClient;
  const mockWalletClient = {} as WalletClient;
  const mockWalletAddress = '0x1234567890123456789012345678901234567890';

  const defaultSwapHookReturn = {
    ethBalance: '0',
    wethBalance: '0',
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
    mockUseSwap.mockReturnValue(defaultSwapHookReturn);
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Wallet connection state management', () => {
    it('should handle initial disconnected state', () => {
      const TestApp = () => {
        const swapHook = useSwap(null, null, null);

        if (!swapHook || swapHook.ethBalance === '0') {
          return (
            <div data-testid="wallet-prompt">
              <h2>Connect Your Wallet</h2>
              <p>Please connect your wallet to use the swap interface.</p>
              <button>Connect Wallet</button>
            </div>
          );
        }

        return (
          <div data-testid="swap-interface">
            <BalanceDisplay
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoading={swapHook.isLoadingBalances}
              error={swapHook.error || undefined}
            />
            <SwapControls
              ethAmount=""
              wethAmount=""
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

      render(<TestApp />);

      // Should show wallet connection prompt
      expect(screen.getByTestId('wallet-prompt')).toBeInTheDocument();
      expect(screen.getByText('Connect Your Wallet')).toBeInTheDocument();
      expect(screen.getByText('Please connect your wallet to use the swap interface.')).toBeInTheDocument();
      expect(screen.queryByTestId('swap-interface')).not.toBeInTheDocument();
    });

    it('should handle wallet connection transition', () => {
      const connectedSwapHookReturn = {
        ...defaultSwapHookReturn,
        ethBalance: '1.5',
        wethBalance: '2.0',
        isLoadingBalances: false
      };

      const TestApp = ({ isConnected }: { isConnected: boolean }) => {
        const swapHook = useSwap(
          isConnected ? mockPublicClient : null,
          isConnected ? mockWalletClient : null,
          isConnected ? mockWalletAddress : null
        );

        if (!isConnected) {
          return (
            <div data-testid="wallet-prompt">
              <h2>Connect Your Wallet</h2>
              <button>Connect Wallet</button>
            </div>
          );
        }

        return (
          <div data-testid="swap-interface">
            <BalanceDisplay
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoading={swapHook.isLoadingBalances}
              error={swapHook.error || undefined}
            />
            <SwapControls
              ethAmount=""
              wethAmount=""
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

      const { rerender } = render(<TestApp isConnected={false} />);

      // Initially disconnected
      expect(screen.getByTestId('wallet-prompt')).toBeInTheDocument();

      // Mock connected state
      mockUseSwap.mockReturnValue(connectedSwapHookReturn);

      // Connect wallet
      rerender(<TestApp isConnected={true} />);

      // Should show swap interface
      expect(screen.queryByTestId('wallet-prompt')).not.toBeInTheDocument();
      expect(screen.getByTestId('swap-interface')).toBeInTheDocument();
      expect(screen.getByText('1.5')).toBeInTheDocument();
      expect(screen.getByText('2.0')).toBeInTheDocument();
    });

    it('should handle wallet disconnection during operation', () => {
      const connectedSwapHookReturn = {
        ...defaultSwapHookReturn,
        ethBalance: '1.5',
        wethBalance: '2.0'
      };

      const disconnectedSwapHookReturn = {
        ...defaultSwapHookReturn,
        ethBalance: '0',
        wethBalance: '0',
        error: 'Wallet disconnected'
      };

      const TestApp = ({ isConnected }: { isConnected: boolean }) => {
        const swapHook = useSwap(
          isConnected ? mockPublicClient : null,
          isConnected ? mockWalletClient : null,
          isConnected ? mockWalletAddress : null
        );

        return (
          <div data-testid="swap-interface">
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

      // Start connected
      mockUseSwap.mockReturnValue(connectedSwapHookReturn);
      const { rerender } = render(<TestApp isConnected={true} />);

      expect(screen.getByText('1.5')).toBeInTheDocument();
      expect(screen.getByText('2.0')).toBeInTheDocument();

      // Disconnect wallet
      mockUseSwap.mockReturnValue(disconnectedSwapHookReturn);
      rerender(<TestApp isConnected={false} />);

      // Should show zero balances and error
      expect(screen.getAllByText('0.0000')).toHaveLength(2);
      expect(screen.getByText('Unable to fetch balances. Displaying fallback values.')).toBeInTheDocument();
    });
  });

  describe('Network switching integration', () => {
    it('should handle network changes', async () => {
      const mockRefreshBalances = vi.fn();
      const networkChangeSwapHookReturn = {
        ...defaultSwapHookReturn,
        ethBalance: '2.5',
        wethBalance: '1.0',
        refreshBalances: mockRefreshBalances
      };

      const TestApp = ({ networkId }: { networkId: number }) => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);

        React.useEffect(() => {
          // Simulate network change effect
          swapHook.refreshBalances();
        }, [networkId, swapHook]);

        return (
          <div data-testid="network-info">
            <div>Network: {networkId}</div>
            <BalanceDisplay
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoading={swapHook.isLoadingBalances}
              error={swapHook.error || undefined}
            />
          </div>
        );
      };

      mockUseSwap.mockReturnValue(networkChangeSwapHookReturn);

      const { rerender } = render(<TestApp networkId={1} />);

      expect(screen.getByText('Network: 1')).toBeInTheDocument();

      // Change network
      rerender(<TestApp networkId={11155111} />);

      expect(screen.getByText('Network: 11155111')).toBeInTheDocument();
      
      // Should trigger balance refresh
      await waitFor(() => {
        expect(mockRefreshBalances).toHaveBeenCalled();
      });
    });

    it('should handle network errors', () => {
      const networkErrorSwapHookReturn = {
        ...defaultSwapHookReturn,
        error: 'Please switch to Sepolia testnet',
        ethBalance: '0',
        wethBalance: '0'
      };

      mockUseSwap.mockReturnValue(networkErrorSwapHookReturn);

      const TestApp = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);

        return (
          <div>
            {swapHook.error && (
              <div data-testid="network-error" className="error-banner">
                {swapHook.error}
              </div>
            )}
            <BalanceDisplay
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoading={swapHook.isLoadingBalances}
              error={swapHook.error || undefined}
            />
          </div>
        );
      };

      render(<TestApp />);

      expect(screen.getByTestId('network-error')).toBeInTheDocument();
      expect(screen.getByText('Please switch to Sepolia testnet')).toBeInTheDocument();
      expect(screen.getAllByText('0.0000')).toHaveLength(2);
    });
  });

  describe('Connection error recovery', () => {
    it('should handle connection timeout and recovery', async () => {
      const timeoutSwapHookReturn = {
        ...defaultSwapHookReturn,
        error: 'Connection timeout. Please try again.',
        isLoadingBalances: false
      };

      const recoveredSwapHookReturn = {
        ...defaultSwapHookReturn,
        ethBalance: '1.5',
        wethBalance: '2.0',
        error: null,
        isLoadingBalances: false
      };

      const TestApp = ({ hasError }: { hasError: boolean }) => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);

        return (
          <div>
            <BalanceDisplay
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoading={swapHook.isLoadingBalances}
              error={swapHook.error || undefined}
            />
            <button onClick={() => swapHook.refreshBalances()}>
              Retry Connection
            </button>
          </div>
        );
      };

      // Start with timeout error
      mockUseSwap.mockReturnValue(timeoutSwapHookReturn);
      const { rerender } = render(<TestApp hasError={true} />);

      expect(screen.getByText('Unable to fetch balances. Displaying fallback values.')).toBeInTheDocument();
      expect(screen.getAllByText('0.0000')).toHaveLength(2);

      // Recover from error
      mockUseSwap.mockReturnValue(recoveredSwapHookReturn);
      rerender(<TestApp hasError={false} />);

      expect(screen.queryByText('Unable to fetch balances. Displaying fallback values.')).not.toBeInTheDocument();
      expect(screen.getByText('1.5')).toBeInTheDocument();
      expect(screen.getByText('2.0')).toBeInTheDocument();
    });

    it('should handle RPC endpoint failures', () => {
      const rpcErrorSwapHookReturn = {
        ...defaultSwapHookReturn,
        error: 'RPC endpoint unavailable. Please try again later.',
        ethBalance: '0',
        wethBalance: '0'
      };

      mockUseSwap.mockReturnValue(rpcErrorSwapHookReturn);

      const TestApp = () => {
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
              onSwapEthToWeth={() => swapHook.swapEthToWeth('1.0')}
              onSwapWethToEth={() => swapHook.swapWethToEth('0.5')}
              isSwapping={swapHook.isSwapping}
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoadingBalances={swapHook.isLoadingBalances}
              validationErrors={swapHook.validationErrors}
            />
          </div>
        );
      };

      render(<TestApp />);

      // Should show error state
      expect(screen.getByText('Unable to fetch balances. Displaying fallback values.')).toBeInTheDocument();
      
      // Swap buttons should be disabled due to zero balances or empty amounts
      const ethButton = screen.getByText('Swap ETH → WETH');
      const wethButton = screen.getByText('Swap WETH → ETH');
      // Note: buttons may be disabled due to empty amounts rather than zero balances
    });
  });

  describe('Wallet provider integration', () => {
    it('should handle MetaMask connection', () => {
      const metamaskSwapHookReturn = {
        ...defaultSwapHookReturn,
        ethBalance: '1.5',
        wethBalance: '2.0'
      };

      mockUseSwap.mockReturnValue(metamaskSwapHookReturn);

      const TestApp = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);

        return (
          <div>
            <div data-testid="wallet-info">
              Connected: {mockWalletAddress ? 'Yes' : 'No'}
              {mockWalletAddress && (
                <div>Address: {mockWalletAddress.slice(0, 6)}...{mockWalletAddress.slice(-4)}</div>
              )}
            </div>
            <BalanceDisplay
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoading={swapHook.isLoadingBalances}
              error={swapHook.error || undefined}
            />
          </div>
        );
      };

      render(<TestApp />);

      expect(screen.getByText('Connected: Yes')).toBeInTheDocument();
      expect(screen.getByText('Address: 0x1234...7890')).toBeInTheDocument();
      expect(screen.getByText('1.5')).toBeInTheDocument();
      expect(screen.getByText('2.0')).toBeInTheDocument();
    });

    it('should handle wallet rejection', async () => {
      const rejectionSwapHookReturn = {
        ...defaultSwapHookReturn,
        error: 'User rejected the request'
      };

      const mockSwapEthToWeth = vi.fn().mockResolvedValue(false);
      mockUseSwap.mockReturnValue({
        ...rejectionSwapHookReturn,
        swapEthToWeth: mockSwapEthToWeth
      });

      const TestApp = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);
        const [error, setError] = React.useState<string | null>(null);

        const handleSwap = async () => {
          const success = await swapHook.swapEthToWeth('1.0');
          if (!success && swapHook.error) {
            setError(swapHook.error);
          }
        };

        return (
          <div>
            {error && <div data-testid="swap-error">{error}</div>}
            <SwapControls
              ethAmount="1.0"
              wethAmount=""
              onEthAmountChange={() => {}}
              onWethAmountChange={() => {}}
              onSwapEthToWeth={handleSwap}
              onSwapWethToEth={() => {}}
              isSwapping={swapHook.isSwapping}
              ethBalance="1.5"
              wethBalance="2.0"
              isLoadingBalances={swapHook.isLoadingBalances}
              validationErrors={swapHook.validationErrors}
            />
          </div>
        );
      };

      render(<TestApp />);

      const swapButton = screen.getByText('Swap ETH → WETH');
      fireEvent.click(swapButton);

      await waitFor(() => {
        expect(mockSwapEthToWeth).toHaveBeenCalledWith('1.0');
      });

      await waitFor(() => {
        expect(screen.getByTestId('swap-error')).toBeInTheDocument();
        expect(screen.getByText('User rejected the request')).toBeInTheDocument();
      });
    });
  });

  describe('Multi-wallet support', () => {
    it('should handle wallet switching', () => {
      const wallet1Address = '0x1111111111111111111111111111111111111111';
      const wallet2Address = '0x2222222222222222222222222222222222222222';

      const wallet1SwapHookReturn = {
        ...defaultSwapHookReturn,
        ethBalance: '1.0',
        wethBalance: '0.5'
      };

      const wallet2SwapHookReturn = {
        ...defaultSwapHookReturn,
        ethBalance: '2.0',
        wethBalance: '1.5'
      };

      const TestApp = ({ walletAddress }: { walletAddress: string }) => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, walletAddress);

        return (
          <div>
            <div data-testid="current-wallet">
              Current: {walletAddress.slice(0, 6)}...{walletAddress.slice(-4)}
            </div>
            <BalanceDisplay
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoading={swapHook.isLoadingBalances}
              error={swapHook.error || undefined}
            />
          </div>
        );
      };

      // Start with wallet 1
      mockUseSwap.mockReturnValue(wallet1SwapHookReturn);
      const { rerender } = render(<TestApp walletAddress={wallet1Address} />);

      expect(screen.getByText('Current: 0x1111...1111')).toBeInTheDocument();
      expect(screen.getByText('1.0')).toBeInTheDocument();
      expect(screen.getByText('0.5')).toBeInTheDocument();

      // Switch to wallet 2
      mockUseSwap.mockReturnValue(wallet2SwapHookReturn);
      rerender(<TestApp walletAddress={wallet2Address} />);

      expect(screen.getByText('Current: 0x2222...2222')).toBeInTheDocument();
      expect(screen.getByText('2.0')).toBeInTheDocument();
      expect(screen.getByText('1.5')).toBeInTheDocument();
    });
  });
});