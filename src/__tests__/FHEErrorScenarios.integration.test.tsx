import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { FHEProvider } from '../providers/FHEProvider';
import { SwapControls } from '../components/SwapControls';
import { BalanceDisplay } from '../components/BalanceDisplay';
import { useSwap } from '../hooks/useSwap';
import { createFHEInstance, FHEError } from '../utils/fhe';
import type { PublicClient, WalletClient } from 'viem';

// Mock the FHE utilities
vi.mock('../utils/fhe', () => ({
  createFHEInstance: vi.fn(),
  FHEError: class FHEError extends Error {
    constructor(message: string, public readonly cause?: unknown) {
      super(message);
      this.name = 'FHEError';
    }
  }
}));

// Mock WETH contract address
vi.mock('../contracts/WETH', () => ({
  WETH_ADDRESS: '0x1234567890123456789012345678901234567890'
}));

// Mock balance service
vi.mock('../services/balanceService', () => ({
  formatBalance: vi.fn((balance: bigint) => {
    const eth = Number(balance) / 1e18;
    return eth.toFixed(4);
  })
}));

// Mock the useSwap hook
vi.mock('../hooks/useSwap');
const mockUseSwap = vi.mocked(useSwap);

// Mock FHE instance
const mockFHEInstance = {
  createEncryptedInput: vi.fn(),
  getPublicKey: vi.fn(),
};

// Mock encrypted balance hook
const mockUseEncryptedBalance = {
  encryptedBalance: null,
  decryptedBalance: null,
  isDecrypting: false,
  decryptionError: null,
  hasAccess: false,
  decryptBalance: vi.fn(),
  updateEncryptedBalance: vi.fn(),
  clearBalance: vi.fn(),
  canDecrypt: false,
  fheReady: true,
  fheError: null,
};

vi.mock('../hooks/useEncryptedBalance', () => ({
  useEncryptedBalance: () => mockUseEncryptedBalance
}));

describe('FHE Error Scenarios Integration Tests', () => {
  const mockPublicClient = {} as PublicClient;
  const mockWalletClient = {} as WalletClient;
  const mockWalletAddress = '0xabcdef1234567890abcdef1234567890abcdef12' as const;

  const defaultSwapHookReturn = {
    ethBalance: '1.5000',
    wethBalance: '2.0000',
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
    
    // Reset mock hook state
    Object.assign(mockUseEncryptedBalance, {
      encryptedBalance: null,
      decryptedBalance: null,
      isDecrypting: false,
      decryptionError: null,
      hasAccess: false,
      canDecrypt: false,
      fheReady: true,
      fheError: null,
    });
    
    mockUseEncryptedBalance.decryptBalance.mockReset();
    mockUseEncryptedBalance.updateEncryptedBalance.mockReset();
    mockUseEncryptedBalance.clearBalance.mockReset();
  });

  describe('FHE Initialization Failures', () => {
    it('should handle FHE library not available', async () => {
      const fheError = new FHEError('FHE library not found');
      vi.mocked(createFHEInstance).mockRejectedValue(fheError);

      const TestApp = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);

        return (
          <FHEProvider>
            <div data-testid="fhe-error-app">
              <BalanceDisplay
                ethBalance={swapHook.ethBalance}
                wethBalance={swapHook.wethBalance}
                isLoading={swapHook.isLoadingBalances}
                walletAddress={mockWalletAddress}
                encryptedWethBalance="encrypted_balance"
              />
              <SwapControls
                ethAmount="1.0"
                wethAmount=""
                onEthAmountChange={() => {}}
                onWethAmountChange={() => {}}
                onSwapEthToWeth={() => swapHook.swapEthToWeth('1.0')}
                onSwapWethToEth={() => {}}
                isSwapping={swapHook.isSwapping}
                ethBalance={swapHook.ethBalance}
                wethBalance={swapHook.wethBalance}
                isLoadingBalances={swapHook.isLoadingBalances}
                validationErrors={swapHook.validationErrors}
                fheAvailable={false} // FHE not available
              />
            </div>
          </FHEProvider>
        );
      };

      render(<TestApp />);

      // Should show FHE error in balance display
      await waitFor(() => {
        expect(screen.getByText('FHE operations unavailable. Some features may be limited.')).toBeInTheDocument();
      });

      // Should not show FHE-specific features in swap controls
      expect(screen.queryByText('Privacy Protected')).not.toBeInTheDocument();
      expect(screen.queryByText('🛡️')).not.toBeInTheDocument();

      // Should still allow basic swap functionality
      const swapButton = screen.getByText('Swap ETH → WETH');
      expect(swapButton).not.toBeDisabled();
    });

    it('should handle network connectivity issues during FHE init', async () => {
      const networkError = new Error('Network request failed');
      vi.mocked(createFHEInstance).mockRejectedValue(networkError);

      const TestApp = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);

        return (
          <FHEProvider>
            <BalanceDisplay
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoading={swapHook.isLoadingBalances}
              walletAddress={mockWalletAddress}
              encryptedWethBalance="encrypted_balance"
            />
          </FHEProvider>
        );
      };

      render(<TestApp />);

      await waitFor(() => {
        expect(screen.getByText('FHE operations unavailable. Some features may be limited.')).toBeInTheDocument();
      });

      // Should show generic FHE initialization error
      expect(screen.getByText('🔧')).toBeInTheDocument();
    });

    it('should handle FHE service timeout', async () => {
      let timeoutReject: (reason: any) => void;
      const timeoutPromise = new Promise((_, reject) => {
        timeoutReject = reject;
      });
      
      vi.mocked(createFHEInstance).mockReturnValue(timeoutPromise);

      const TestApp = () => (
        <FHEProvider>
          <div data-testid="loading-state">
            <BalanceDisplay
              ethBalance="1.5000"
              wethBalance="2.0000"
              isLoading={false}
              walletAddress={mockWalletAddress}
              encryptedWethBalance="encrypted_balance"
            />
          </div>
        </FHEProvider>
      );

      render(<TestApp />);

      // Should be in loading state initially
      expect(screen.getByTestId('loading-state')).toBeInTheDocument();

      // Simulate timeout
      setTimeout(() => {
        timeoutReject!(new Error('FHE service timeout'));
      }, 100);

      // Should eventually show error
      await waitFor(() => {
        expect(screen.getByText('FHE operations unavailable. Some features may be limited.')).toBeInTheDocument();
      }, { timeout: 2000 });
    });
  });

  describe('Balance Decryption Failures', () => {
    it('should handle access denied errors', async () => {
      const encryptedBalance = 'encrypted_balance_access_denied';
      const accessError = 'Access denied: insufficient permissions';
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance,
        decryptionError: accessError,
        hasAccess: false,
        canDecrypt: true,
        fheReady: true,
      });

      const TestApp = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);

        return (
          <FHEProvider>
            <BalanceDisplay
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoading={swapHook.isLoadingBalances}
              walletAddress={mockWalletAddress}
              encryptedWethBalance={encryptedBalance}
            />
            <SwapControls
              ethAmount=""
              wethAmount="1.0"
              onEthAmountChange={() => {}}
              onWethAmountChange={() => {}}
              onSwapEthToWeth={() => {}}
              onSwapWethToEth={() => swapHook.swapWethToEth('1.0')}
              isSwapping={swapHook.isSwapping}
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoadingBalances={swapHook.isLoadingBalances}
              validationErrors={swapHook.validationErrors}
              fheAvailable={true}
              encryptedWethBalance={encryptedBalance}
              wethDecryptionError={accessError}
            />
          </FHEProvider>
        );
      };

      render(<TestApp />);

      // Should show decryption error in balance display
      expect(screen.getByText('Decrypt Failed')).toBeInTheDocument();
      expect(screen.getByText('Decryption failed')).toBeInTheDocument();

      // Toggle to WETH direction to see error in swap controls
      fireEvent.click(screen.getByText('ETH → WETH'));

      // Should show decrypt failed in balance
      expect(screen.getByText('Balance: Decrypt Failed ⚠️')).toBeInTheDocument();

      // Should still allow swap with limited validation
      const swapButton = screen.getByText('Swap WETH → ETH 🛡️');
      expect(swapButton).not.toBeDisabled();
    });

    it('should handle key rotation during decryption', async () => {
      const encryptedBalance = 'encrypted_balance_key_rotation';
      const keyError = 'Decryption key has been rotated';
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance,
        decryptionError: keyError,
        hasAccess: false,
        canDecrypt: false, // Cannot decrypt due to key rotation
        fheReady: true,
      });

      const TestApp = () => (
        <FHEProvider>
          <BalanceDisplay
            ethBalance="1.5000"
            wethBalance="2.0000"
            isLoading={false}
            walletAddress={mockWalletAddress}
            encryptedWethBalance={encryptedBalance}
          />
        </FHEProvider>
      );

      render(<TestApp />);

      // Should show encrypted status but no decrypt button
      expect(screen.getByText('Encrypted 🔒')).toBeInTheDocument();
      expect(screen.queryByText('Decrypt Balance 🔓')).not.toBeInTheDocument();

      // Should show error in decryption controls
      expect(screen.getByText('Decryption failed')).toBeInTheDocument();
    });

    it('should handle malformed encrypted data', async () => {
      const malformedBalance = 'malformed_encrypted_data_###';
      const formatError = 'Invalid encrypted data format';
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: malformedBalance,
        decryptionError: formatError,
        hasAccess: false,
        canDecrypt: true,
        fheReady: true,
      });

      mockUseEncryptedBalance.decryptBalance.mockRejectedValue(new FHEError(formatError));

      const TestApp = () => (
        <FHEProvider>
          <BalanceDisplay
            ethBalance="1.5000"
            wethBalance="2.0000"
            isLoading={false}
            walletAddress={mockWalletAddress}
            encryptedWethBalance={malformedBalance}
          />
        </FHEProvider>
      );

      render(<TestApp />);

      // Should show decrypt button initially
      expect(screen.getByText('Decrypt Balance 🔓')).toBeInTheDocument();

      // Try to decrypt
      const decryptButton = screen.getByText('Decrypt Balance 🔓');
      fireEvent.click(decryptButton);

      // Should show error after failed decryption attempt
      await waitFor(() => {
        expect(screen.getByText('Decryption failed')).toBeInTheDocument();
      });

      expect(mockUseEncryptedBalance.decryptBalance).toHaveBeenCalledWith(malformedBalance);
    });
  });

  describe('Transaction Failures with FHE', () => {
    it('should handle swap failure with encrypted balance', async () => {
      const encryptedBalance = 'encrypted_balance_swap_fail';
      const swapError = 'Transaction reverted: insufficient balance';
      
      const mockSwapWethToEth = vi.fn().mockRejectedValue(new Error(swapError));
      
      mockUseSwap.mockReturnValue({
        ...defaultSwapHookReturn,
        swapWethToEth: mockSwapWethToEth,
        error: swapError,
        transactionStatus: 'error'
      });

      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance,
        hasAccess: false,
        canDecrypt: true,
        fheReady: true,
      });

      const TestApp = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);
        const [error, setError] = React.useState<string | null>(null);

        const handleSwap = async () => {
          try {
            await swapHook.swapWethToEth('1.0');
          } catch (err) {
            setError(err instanceof Error ? err.message : 'Swap failed');
          }
        };

        return (
          <FHEProvider>
            {error && <div data-testid="swap-error">{error}</div>}
            <BalanceDisplay
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoading={swapHook.isLoadingBalances}
              error={swapHook.error || undefined}
              walletAddress={mockWalletAddress}
              encryptedWethBalance={encryptedBalance}
            />
            <SwapControls
              ethAmount=""
              wethAmount="1.0"
              onEthAmountChange={() => {}}
              onWethAmountChange={() => {}}
              onSwapEthToWeth={() => {}}
              onSwapWethToEth={handleSwap}
              isSwapping={swapHook.isSwapping}
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoadingBalances={swapHook.isLoadingBalances}
              validationErrors={swapHook.validationErrors}
              fheAvailable={true}
              encryptedWethBalance={encryptedBalance}
            />
          </FHEProvider>
        );
      };

      render(<TestApp />);

      // Should show encrypted balance
      expect(screen.getByText('Encrypted 🔒')).toBeInTheDocument();

      // Toggle to WETH direction and attempt swap
      fireEvent.click(screen.getByText('ETH → WETH'));

      const swapButton = screen.getByText('Swap WETH → ETH 🛡️');
      fireEvent.click(swapButton);

      // Should show swap error
      await waitFor(() => {
        expect(screen.getByTestId('swap-error')).toBeInTheDocument();
      });

      // Should also show error in balance display
      expect(screen.getByText('Unable to fetch balances. Displaying fallback values.')).toBeInTheDocument();
    });

    it('should handle gas estimation failure with FHE', async () => {
      const encryptedBalance = 'encrypted_balance_gas_fail';
      const gasError = 'Gas estimation failed';
      
      const mockSwapEthToWeth = vi.fn().mockRejectedValue(new Error(gasError));
      
      mockUseSwap.mockReturnValue({
        ...defaultSwapHookReturn,
        swapEthToWeth: mockSwapEthToWeth,
        validationErrors: {
          eth: 'Gas estimation failed. Transaction may fail.'
        }
      });

      const TestApp = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);

        return (
          <FHEProvider>
            <SwapControls
              ethAmount="1.0"
              wethAmount=""
              onEthAmountChange={() => {}}
              onWethAmountChange={() => {}}
              onSwapEthToWeth={() => swapHook.swapEthToWeth('1.0')}
              onSwapWethToEth={() => {}}
              isSwapping={swapHook.isSwapping}
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoadingBalances={swapHook.isLoadingBalances}
              validationErrors={swapHook.validationErrors}
              fheAvailable={true}
              encryptedWethBalance={encryptedBalance}
            />
          </FHEProvider>
        );
      };

      render(<TestApp />);

      // Should show gas estimation error
      expect(screen.getByText('Gas estimation failed. Transaction may fail.')).toBeInTheDocument();

      // Button should be disabled due to validation error
      const swapButton = screen.getByText('Swap ETH → WETH');
      expect(swapButton).toBeDisabled();
    });
  });

  describe('Network and Connectivity Issues', () => {
    it('should handle FHE service downtime', async () => {
      const encryptedBalance = 'encrypted_balance_service_down';
      
      // Simulate FHE service becoming unavailable
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance,
        fheReady: false,
        fheError: 'FHE service temporarily unavailable',
        canDecrypt: false,
      });

      const TestApp = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);

        return (
          <FHEProvider>
            <BalanceDisplay
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoading={swapHook.isLoadingBalances}
              walletAddress={mockWalletAddress}
              encryptedWethBalance={encryptedBalance}
            />
            <SwapControls
              ethAmount=""
              wethAmount="1.0"
              onEthAmountChange={() => {}}
              onWethAmountChange={() => {}}
              onSwapEthToWeth={() => {}}
              onSwapWethToEth={() => swapHook.swapWethToEth('1.0')}
              isSwapping={swapHook.isSwapping}
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoadingBalances={swapHook.isLoadingBalances}
              validationErrors={swapHook.validationErrors}
              fheAvailable={true}
              encryptedWethBalance={encryptedBalance}
            />
          </FHEProvider>
        );
      };

      render(<TestApp />);

      // Should show FHE unavailable message
      expect(screen.getByText('FHE unavailable')).toBeInTheDocument();
      expect(screen.getByText('🔧')).toBeInTheDocument();

      // Should still show encrypted balance but disable FHE features
      expect(screen.getByText('Encrypted 🔒')).toBeInTheDocument();
      expect(screen.queryByText('Decrypt Balance 🔓')).not.toBeInTheDocument();

      // Toggle to WETH direction
      fireEvent.click(screen.getByText('ETH → WETH'));

      // Should show FHE error in swap controls
      expect(screen.getByText('FHE unavailable. Some privacy features may be limited.')).toBeInTheDocument();

      // Should still allow swap
      const swapButton = screen.getByText('Swap WETH → ETH 🛡️');
      expect(swapButton).not.toBeDisabled();
    });

    it('should handle intermittent FHE connectivity', async () => {
      const encryptedBalance = 'encrypted_balance_intermittent';
      
      // Start with working FHE
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance,
        fheReady: true,
        fheError: null,
        canDecrypt: true,
      });

      const TestApp = ({ fheWorking }: { fheWorking: boolean }) => {
        // Simulate connectivity changes
        React.useEffect(() => {
          if (fheWorking) {
            Object.assign(mockUseEncryptedBalance, {
              fheReady: true,
              fheError: null,
              canDecrypt: true,
            });
          } else {
            Object.assign(mockUseEncryptedBalance, {
              fheReady: false,
              fheError: 'Connection lost',
              canDecrypt: false,
            });
          }
        }, [fheWorking]);

        return (
          <FHEProvider>
            <BalanceDisplay
              ethBalance="1.5000"
              wethBalance="2.0000"
              isLoading={false}
              walletAddress={mockWalletAddress}
              encryptedWethBalance={encryptedBalance}
            />
          </FHEProvider>
        );
      };

      const { rerender } = render(<TestApp fheWorking={true} />);

      // Initially should work
      await waitFor(() => {
        expect(screen.getByText('Decrypt Balance 🔓')).toBeInTheDocument();
      });

      // Simulate connection loss
      rerender(<TestApp fheWorking={false} />);

      await waitFor(() => {
        expect(screen.getByText('FHE unavailable')).toBeInTheDocument();
      });

      // Simulate connection recovery
      rerender(<TestApp fheWorking={true} />);

      await waitFor(() => {
        expect(screen.queryByText('FHE unavailable')).not.toBeInTheDocument();
        expect(screen.getByText('Decrypt Balance 🔓')).toBeInTheDocument();
      });
    });
  });

  describe('Edge Cases and Boundary Conditions', () => {
    it('should handle empty encrypted balance data', async () => {
      const emptyBalance = '';
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: emptyBalance,
        fheReady: true,
        canDecrypt: false,
      });

      const TestApp = () => (
        <FHEProvider>
          <BalanceDisplay
            ethBalance="1.5000"
            wethBalance="2.0000"
            isLoading={false}
            walletAddress={mockWalletAddress}
            encryptedWethBalance={emptyBalance}
          />
        </FHEProvider>
      );

      render(<TestApp />);

      // Should not show FHE features for empty balance
      expect(screen.queryByText('Encrypted 🔒')).not.toBeInTheDocument();
      expect(screen.queryByText('Decrypt Balance 🔓')).not.toBeInTheDocument();
      expect(screen.queryByTitle('FHE Privacy Enabled')).not.toBeInTheDocument();

      // Should show regular balance
      expect(screen.getByText('2.0000')).toBeInTheDocument();
    });

    it('should handle very large encrypted balance values', async () => {
      const largeEncryptedBalance = 'encrypted_' + 'x'.repeat(1000); // Very long encrypted data
      const largeDecryptedBalance = BigInt('999999999999999999999999999999'); // Very large number
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: largeEncryptedBalance,
        decryptedBalance: largeDecryptedBalance,
        hasAccess: true,
        fheReady: true,
      });

      const TestApp = () => (
        <FHEProvider>
          <BalanceDisplay
            ethBalance="1.5000"
            wethBalance="2.0000"
            isLoading={false}
            walletAddress={mockWalletAddress}
            encryptedWethBalance={largeEncryptedBalance}
          />
        </FHEProvider>
      );

      render(<TestApp />);

      // Should handle large values gracefully
      expect(screen.getByText('••••••')).toBeInTheDocument(); // Hidden by default

      // Toggle to show balance
      const privacyToggle = screen.getByTitle('Show balance');
      fireEvent.click(privacyToggle);

      // Should format large number correctly
      expect(screen.getByText('999999999999.0000')).toBeInTheDocument();
    });

    it('should handle concurrent decryption attempts', async () => {
      const encryptedBalance = 'encrypted_balance_concurrent';
      let decryptionCount = 0;
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance,
        isDecrypting: false,
        hasAccess: false,
        canDecrypt: true,
        fheReady: true,
      });

      mockUseEncryptedBalance.decryptBalance.mockImplementation(async () => {
        decryptionCount++;
        // Simulate decryption taking time
        await new Promise(resolve => setTimeout(resolve, 100));
        
        if (decryptionCount === 1) {
          Object.assign(mockUseEncryptedBalance, {
            isDecrypting: true,
          });
        } else {
          Object.assign(mockUseEncryptedBalance, {
            isDecrypting: false,
            decryptionError: 'Concurrent decryption not allowed',
          });
        }
      });

      const TestApp = () => (
        <FHEProvider>
          <BalanceDisplay
            ethBalance="1.5000"
            wethBalance="2.0000"
            isLoading={false}
            walletAddress={mockWalletAddress}
            encryptedWethBalance={encryptedBalance}
          />
        </FHEProvider>
      );

      render(<TestApp />);

      const decryptButton = screen.getByText('Decrypt Balance 🔓');

      // Rapid clicks to simulate concurrent attempts
      fireEvent.click(decryptButton);
      fireEvent.click(decryptButton);
      fireEvent.click(decryptButton);

      // Should handle concurrent attempts gracefully
      await waitFor(() => {
        expect(mockUseEncryptedBalance.decryptBalance).toHaveBeenCalled();
      });

      // Should not crash or show inconsistent state
      expect(screen.getByTestId).not.toThrow();
    });
  });

  describe('Recovery and Retry Mechanisms', () => {
    it('should handle FHE reinitialization after failure', async () => {
      const encryptedBalance = 'encrypted_balance_reinit';
      
      // Start with FHE failure
      vi.mocked(createFHEInstance).mockRejectedValueOnce(new Error('Init failed'));

      const TestApp = ({ retryKey }: { retryKey: number }) => (
        <FHEProvider key={retryKey}>
          <BalanceDisplay
            ethBalance="1.5000"
            wethBalance="2.0000"
            isLoading={false}
            walletAddress={mockWalletAddress}
            encryptedWethBalance={encryptedBalance}
          />
        </FHEProvider>
      );

      const { rerender } = render(<TestApp retryKey={1} />);

      // Should show FHE error initially
      await waitFor(() => {
        expect(screen.getByText('FHE operations unavailable. Some features may be limited.')).toBeInTheDocument();
      });

      // Simulate successful retry
      vi.mocked(createFHEInstance).mockResolvedValue(mockFHEInstance as any);
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance,
        fheReady: true,
        fheError: null,
        canDecrypt: true,
      });

      // Retry with new key (simulates reinitialization)
      rerender(<TestApp retryKey={2} />);

      // Should now show FHE features
      await waitFor(() => {
        expect(screen.queryByText('FHE operations unavailable')).not.toBeInTheDocument();
        expect(screen.getByText('Decrypt Balance 🔓')).toBeInTheDocument();
      });
    });

    it('should handle graceful degradation when FHE fails permanently', async () => {
      const encryptedBalance = 'encrypted_balance_permanent_fail';
      
      // Permanent FHE failure
      vi.mocked(createFHEInstance).mockRejectedValue(new Error('Permanent FHE failure'));
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance,
        fheReady: false,
        fheError: 'FHE permanently unavailable',
        canDecrypt: false,
      });

      const TestApp = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);

        return (
          <FHEProvider>
            <BalanceDisplay
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoading={swapHook.isLoadingBalances}
              walletAddress={mockWalletAddress}
              encryptedWethBalance={encryptedBalance}
            />
            <SwapControls
              ethAmount="1.0"
              wethAmount=""
              onEthAmountChange={() => {}}
              onWethAmountChange={() => {}}
              onSwapEthToWeth={() => swapHook.swapEthToWeth('1.0')}
              onSwapWethToEth={() => {}}
              isSwapping={swapHook.isSwapping}
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoadingBalances={swapHook.isLoadingBalances}
              validationErrors={swapHook.validationErrors}
              fheAvailable={false} // Graceful degradation
            />
          </FHEProvider>
        );
      };

      render(<TestApp />);

      // Should show FHE error but still function
      await waitFor(() => {
        expect(screen.getByText('FHE operations unavailable. Some features may be limited.')).toBeInTheDocument();
      });

      // Should not show FHE-specific features
      expect(screen.queryByText('Privacy Protected')).not.toBeInTheDocument();
      expect(screen.queryByText('🛡️')).not.toBeInTheDocument();

      // Should still allow basic swap
      const swapButton = screen.getByText('Swap ETH → WETH');
      expect(swapButton).not.toBeDisabled();

      fireEvent.click(swapButton);

      // Should work without FHE
      expect(defaultSwapHookReturn.swapEthToWeth).toHaveBeenCalledWith('1.0');
    });
  });
});