import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act } from '@testing-library/react';
import { useSwap } from '../hooks/useSwap';
import { SwapControls } from '../components/SwapControls';
import { BalanceDisplay } from '../components/BalanceDisplay';
import * as balanceService from '../services/balanceService';
import * as swapService from '../services/swapService';
import type { PublicClient, WalletClient } from 'viem';

// Mock the services
vi.mock('../services/balanceService');
vi.mock('../services/swapService');

const mockBalanceService = vi.mocked(balanceService);
const mockSwapService = vi.mocked(swapService);

describe('Error Scenarios and Recovery Integration Tests', () => {
  const mockPublicClient = {} as PublicClient;
  const mockWalletClient = {} as WalletClient;
  const mockWalletAddress = '0x1234567890123456789012345678901234567890';

  const mockBalanceData = {
    eth: BigInt('1000000000000000000'), // 1 ETH
    weth: BigInt('500000000000000000'), // 0.5 WETH
    formatted: {
      eth: '1.0',
      weth: '0.5'
    }
  };

  beforeEach(() => {
    vi.clearAllMocks();
    
    // Default successful mocks
    mockBalanceService.fetchBalances.mockResolvedValue(mockBalanceData);
    mockBalanceService.parseAmount.mockImplementation((amount: string) => {
      try {
        return BigInt(Math.floor(parseFloat(amount) * 1e18));
      } catch {
        return null;
      }
    });
    mockBalanceService.getBalanceValidationError.mockReturnValue(null);

    mockSwapService.executeSwap.mockResolvedValue({
      success: true,
      txHash: '0xabcdef1234567890',
      transaction: {
        type: 'eth-to-weth',
        amount: BigInt('100000000000000000'),
        txHash: '0xabcdef1234567890',
        status: 'pending'
      }
    });

    mockSwapService.trackTransactionStatus.mockResolvedValue('confirmed');
    mockSwapService.getSwapErrorMessage.mockImplementation((error: any, swapType: string) => {
      return `${swapType} failed: ${error.message}`;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Network connectivity errors', () => {
    it('should handle network disconnection during balance fetch', async () => {
      // Start with successful connection
      const { result, rerender } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      // Simulate network disconnection
      mockBalanceService.fetchBalances.mockRejectedValue(new Error('Network Error'));

      await act(async () => {
        await result.current.refreshBalances();
      });

      expect(result.current.error).toBe('Failed to fetch balances. Please try again.');
      expect(result.current.ethBalance).toBe('0');
      expect(result.current.wethBalance).toBe('0');
    });

    it('should recover from network errors', async () => {
      // Start with network error
      mockBalanceService.fetchBalances.mockRejectedValueOnce(new Error('Network Error'));

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.error).toBe('Failed to fetch balances. Please try again.');
      });

      // Recover network connection
      mockBalanceService.fetchBalances.mockResolvedValue(mockBalanceData);

      await act(async () => {
        await result.current.refreshBalances();
      });

      expect(result.current.error).toBe(null);
      expect(result.current.ethBalance).toBe('1.0');
      expect(result.current.wethBalance).toBe('0.5');
    });

    it('should handle intermittent network issues', async () => {
      let callCount = 0;
      mockBalanceService.fetchBalances.mockImplementation(async () => {
        callCount++;
        if (callCount % 2 === 1) {
          throw new Error('Intermittent network error');
        }
        return mockBalanceData;
      });

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      // First call should fail
      await waitFor(() => {
        expect(result.current.error).toBe('Failed to fetch balances. Please try again.');
      });

      // Second call should succeed
      await act(async () => {
        await result.current.refreshBalances();
      });

      expect(result.current.error).toBe(null);
      expect(result.current.ethBalance).toBe('1.0');
    });
  });

  describe('Transaction failure scenarios', () => {
    it('should handle user rejection of transaction', async () => {
      mockSwapService.executeSwap.mockResolvedValue({
        success: false,
        error: 'User rejected the request'
      });
      mockSwapService.getSwapErrorMessage.mockReturnValue('Transaction was rejected by user');

      const TestComponent = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);
        const [ethAmount, setEthAmount] = React.useState('0.5');
        const [error, setError] = React.useState<string | null>(null);

        const handleSwap = async () => {
          const success = await swapHook.swapEthToWeth(ethAmount);
          if (!success) {
            setError(swapHook.error);
          }
        };

        return (
          <div>
            {error && <div data-testid="swap-error">{error}</div>}
            <SwapControls
              ethAmount={ethAmount}
              wethAmount=""
              onEthAmountChange={setEthAmount}
              onWethAmountChange={() => {}}
              onSwapEthToWeth={handleSwap}
              onSwapWethToEth={() => {}}
              isSwapping={swapHook.isSwapping}
              ethBalance="1.0"
              wethBalance="0.5"
              isLoadingBalances={false}
              validationErrors={{}}
            />
          </div>
        );
      };

      render(<TestComponent />);

      const swapButton = screen.getByText('Swap ETH → WETH');
      fireEvent.click(swapButton);

      await waitFor(() => {
        expect(screen.getByTestId('swap-error')).toBeInTheDocument();
        expect(screen.getByText('Transaction was rejected by user')).toBeInTheDocument();
      });
    });

    it('should handle insufficient gas errors', async () => {
      mockSwapService.executeSwap.mockRejectedValue(new Error('Insufficient gas'));
      mockSwapService.getSwapErrorMessage.mockReturnValue('Insufficient gas for transaction. Please increase gas limit.');

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      let swapResult: boolean;
      await act(async () => {
        swapResult = await result.current.swapEthToWeth('0.5');
      });

      expect(swapResult!).toBe(false);
      expect(result.current.error).toBe('Insufficient gas for transaction. Please increase gas limit.');
      expect(result.current.transactionStatus).toBe('error');
    });

    it('should handle transaction revert errors', async () => {
      mockSwapService.executeSwap.mockResolvedValue({
        success: true,
        txHash: '0xfailed123456',
        transaction: {
          type: 'eth-to-weth',
          amount: BigInt('500000000000000000'),
          txHash: '0xfailed123456',
          status: 'pending'
        }
      });

      mockSwapService.trackTransactionStatus.mockResolvedValue('failed');

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      let swapResult: boolean;
      await act(async () => {
        swapResult = await result.current.swapEthToWeth('0.5');
      });

      expect(swapResult!).toBe(false);
      expect(result.current.transactionStatus).toBe('error');
      expect(result.current.error).toBe('eth-to-weth failed: Transaction failed or was reverted');
    });

    it('should handle nonce errors and recovery', async () => {
      let attemptCount = 0;
      mockSwapService.executeSwap.mockImplementation(async () => {
        attemptCount++;
        if (attemptCount === 1) {
          throw new Error('Nonce too low');
        }
        return {
          success: true,
          txHash: '0xsuccess123456',
          transaction: {
            type: 'eth-to-weth',
            amount: BigInt('500000000000000000'),
            txHash: '0xsuccess123456',
            status: 'pending'
          }
        };
      });

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      // First attempt should fail
      let firstResult: boolean;
      await act(async () => {
        firstResult = await result.current.swapEthToWeth('0.5');
      });

      expect(firstResult!).toBe(false);
      expect(result.current.error).toBeTruthy();

      // Second attempt should succeed
      let secondResult: boolean;
      await act(async () => {
        secondResult = await result.current.swapEthToWeth('0.5');
      });

      expect(secondResult!).toBe(true);
      expect(result.current.transactionStatus).toBe('success');
    });
  });

  describe('Balance validation error scenarios', () => {
    it('should handle insufficient balance with proper error messages', () => {
      const TestComponent = () => {
        const [ethAmount, setEthAmount] = React.useState('2.0'); // More than available
        const [validationErrors, setValidationErrors] = React.useState<any>({});

        React.useEffect(() => {
          if (parseFloat(ethAmount) > 1.0) {
            setValidationErrors({
              eth: 'Insufficient ETH balance. You have 1.0 ETH available (gas fees required).'
            });
          } else {
            setValidationErrors({});
          }
        }, [ethAmount]);

        return (
          <SwapControls
            ethAmount={ethAmount}
            wethAmount=""
            onEthAmountChange={setEthAmount}
            onWethAmountChange={() => {}}
            onSwapEthToWeth={() => {}}
            onSwapWethToEth={() => {}}
            isSwapping={false}
            ethBalance="1.0"
            wethBalance="0.5"
            isLoadingBalances={false}
            validationErrors={validationErrors}
          />
        );
      };

      render(<TestComponent />);

      expect(screen.getByText('Insufficient ETH balance. You have 1.0 ETH available (gas fees required).')).toBeInTheDocument();
      
      const swapButton = screen.getByText('Swap ETH → WETH');
      expect(swapButton).toBeDisabled();
    });

    it('should handle invalid input format errors', () => {
      const TestComponent = () => {
        const [ethAmount, setEthAmount] = React.useState('1.5.2'); // Invalid format
        const [validationErrors, setValidationErrors] = React.useState<any>({
          eth: 'Only one decimal point is allowed'
        });

        return (
          <SwapControls
            ethAmount={ethAmount}
            wethAmount=""
            onEthAmountChange={setEthAmount}
            onWethAmountChange={() => {}}
            onSwapEthToWeth={() => {}}
            onSwapWethToEth={() => {}}
            isSwapping={false}
            ethBalance="1.0"
            wethBalance="0.5"
            isLoadingBalances={false}
            validationErrors={validationErrors}
          />
        );
      };

      render(<TestComponent />);

      expect(screen.getByText('Only one decimal point is allowed')).toBeInTheDocument();
      
      const swapButton = screen.getByText('Swap ETH → WETH');
      expect(swapButton).toBeDisabled();
    });

    it('should clear validation errors when input becomes valid', () => {
      const TestComponent = () => {
        const [ethAmount, setEthAmount] = React.useState('2.0');
        const [validationErrors, setValidationErrors] = React.useState<any>({
          eth: 'Insufficient ETH balance'
        });

        const handleAmountChange = (value: string) => {
          setEthAmount(value);
          if (parseFloat(value) <= 1.0) {
            setValidationErrors({});
          } else {
            setValidationErrors({
              eth: 'Insufficient ETH balance'
            });
          }
        };

        return (
          <SwapControls
            ethAmount={ethAmount}
            wethAmount=""
            onEthAmountChange={handleAmountChange}
            onWethAmountChange={() => {}}
            onSwapEthToWeth={() => {}}
            onSwapWethToEth={() => {}}
            isSwapping={false}
            ethBalance="1.0"
            wethBalance="0.5"
            isLoadingBalances={false}
            validationErrors={validationErrors}
          />
        );
      };

      render(<TestComponent />);

      // Initially should show error
      expect(screen.getByText('Insufficient ETH balance')).toBeInTheDocument();

      // Change to valid amount
      const ethInput = screen.getByLabelText('ETH Amount');
      fireEvent.change(ethInput, { target: { value: '0.5' } });

      // Error should be cleared
      expect(screen.queryByText('Insufficient ETH balance')).not.toBeInTheDocument();
    });
  });

  describe('Component error boundary scenarios', () => {
    it('should handle component rendering errors gracefully', () => {
      const ErrorComponent = () => {
        throw new Error('Component render error');
      };

      const TestApp = () => {
        const [hasError, setHasError] = React.useState(false);

        if (hasError) {
          return (
            <div data-testid="error-fallback">
              <h2>Something went wrong</h2>
              <button onClick={() => setHasError(false)}>Try Again</button>
            </div>
          );
        }

        try {
          return (
            <div>
              <BalanceDisplay
                ethBalance="1.0"
                wethBalance="0.5"
                isLoading={false}
              />
              <ErrorComponent />
            </div>
          );
        } catch (error) {
          setHasError(true);
          return null;
        }
      };

      render(<TestApp />);

      // Should show error fallback
      expect(screen.getByTestId('error-fallback')).toBeInTheDocument();
      expect(screen.getByText('Something went wrong')).toBeInTheDocument();
    });

    it('should handle service errors in components', () => {
      const TestComponent = () => {
        const [error, setError] = React.useState<string | null>(null);

        React.useEffect(() => {
          // Simulate service error
          setError('Service unavailable. Please try again later.');
        }, []);

        return (
          <div>
            {error && (
              <div data-testid="service-error" className="error-banner">
                {error}
              </div>
            )}
            <BalanceDisplay
              ethBalance="0"
              wethBalance="0"
              isLoading={false}
              error={error || undefined}
            />
          </div>
        );
      };

      render(<TestComponent />);

      expect(screen.getByTestId('service-error')).toBeInTheDocument();
      expect(screen.getByText('Service unavailable. Please try again later.')).toBeInTheDocument();
      expect(screen.getByText('Unable to fetch balances. Displaying fallback values.')).toBeInTheDocument();
    });
  });

  describe('Recovery flow scenarios', () => {
    it('should provide retry mechanism for failed operations', async () => {
      let attemptCount = 0;
      mockBalanceService.fetchBalances.mockImplementation(async () => {
        attemptCount++;
        if (attemptCount < 3) {
          throw new Error('Temporary failure');
        }
        return mockBalanceData;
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
            <button 
              onClick={() => swapHook.refreshBalances()}
              data-testid="retry-button"
            >
              Retry
            </button>
            {swapHook.error && (
              <div data-testid="error-message">{swapHook.error}</div>
            )}
          </div>
        );
      };

      render(<TestComponent />);

      // Should initially show error
      await waitFor(() => {
        expect(screen.getByTestId('error-message')).toBeInTheDocument();
      });

      // First retry should still fail
      fireEvent.click(screen.getByTestId('retry-button'));
      
      await waitFor(() => {
        expect(screen.getByTestId('error-message')).toBeInTheDocument();
      });

      // Second retry should succeed
      fireEvent.click(screen.getByTestId('retry-button'));
      
      await waitFor(() => {
        expect(screen.queryByTestId('error-message')).not.toBeInTheDocument();
        expect(screen.getByText('1.0')).toBeInTheDocument();
        expect(screen.getByText('0.5')).toBeInTheDocument();
      });
    });

    it('should handle progressive error recovery', async () => {
      const TestComponent = () => {
        const [connectionState, setConnectionState] = React.useState<'disconnected' | 'connecting' | 'connected'>('disconnected');
        const [error, setError] = React.useState<string | null>('Wallet not connected');

        const handleConnect = async () => {
          setConnectionState('connecting');
          setError(null);
          
          // Simulate connection process
          setTimeout(() => {
            setConnectionState('connected');
            setError(null);
          }, 1000);
        };

        return (
          <div>
            <div data-testid="connection-state">Status: {connectionState}</div>
            {error && <div data-testid="connection-error">{error}</div>}
            {connectionState === 'disconnected' && (
              <button onClick={handleConnect} data-testid="connect-button">
                Connect Wallet
              </button>
            )}
            {connectionState === 'connecting' && (
              <div data-testid="connecting">Connecting...</div>
            )}
            {connectionState === 'connected' && (
              <BalanceDisplay
                ethBalance="1.0"
                wethBalance="0.5"
                isLoading={false}
              />
            )}
          </div>
        );
      };

      render(<TestComponent />);

      // Initially disconnected
      expect(screen.getByText('Status: disconnected')).toBeInTheDocument();
      expect(screen.getByTestId('connection-error')).toBeInTheDocument();

      // Start connection
      fireEvent.click(screen.getByTestId('connect-button'));
      
      expect(screen.getByText('Status: connecting')).toBeInTheDocument();
      expect(screen.getByTestId('connecting')).toBeInTheDocument();

      // Wait for connection to complete
      await waitFor(() => {
        expect(screen.getByText('Status: connected')).toBeInTheDocument();
      }, { timeout: 2000 });

      expect(screen.queryByTestId('connection-error')).not.toBeInTheDocument();
      expect(screen.getByText('1.0')).toBeInTheDocument();
      expect(screen.getByText('0.5')).toBeInTheDocument();
    });
  });

  describe('Concurrent error handling', () => {
    it('should handle multiple simultaneous errors', async () => {
      mockBalanceService.fetchBalances.mockRejectedValue(new Error('Balance fetch failed'));
      mockSwapService.executeSwap.mockRejectedValue(new Error('Swap execution failed'));

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      // Wait for balance fetch error
      await waitFor(() => {
        expect(result.current.error).toBe('Failed to fetch balances. Please try again.');
      });

      // Attempt swap which should also fail
      await act(async () => {
        await result.current.swapEthToWeth('0.5');
      });

      // Should show swap error (most recent)
      expect(result.current.error).toBe('eth-to-weth failed: Swap execution failed');
      expect(result.current.transactionStatus).toBe('error');
    });

    it('should prioritize critical errors', async () => {
      const { result } = renderHook(() => 
        useSwap(null, null, null) // No wallet connected
      );

      // Try to perform swap without wallet
      await act(async () => {
        await result.current.swapEthToWeth('0.5');
      });

      expect(result.current.error).toBe('Wallet not connected. Please connect your wallet first.');
      
      // This error should take priority over balance fetch errors
      expect(result.current.ethBalance).toBe('0');
      expect(result.current.wethBalance).toBe('0');
    });
  });
});