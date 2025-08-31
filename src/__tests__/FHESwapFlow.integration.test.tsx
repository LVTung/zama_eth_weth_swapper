import React from 'react';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FHEProvider } from '../providers/FHEProvider';
import { SwapControls } from '../components/SwapControls';
import { BalanceDisplay } from '../components/BalanceDisplay';
import { useSwap } from '../hooks/useSwap';
import { useEncryptedBalance } from '../hooks/useEncryptedBalance';
import { createFHEInstance } from '../utils/fhe';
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

describe('FHE Swap Flow Integration Tests', () => {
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
    vi.mocked(createFHEInstance).mockResolvedValue(mockFHEInstance as any);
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

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('Complete ETH to WETH Swap with FHE', () => {
    it('should handle complete ETH to WETH swap flow with FHE encryption', async () => {
      const mockSwapEthToWeth = vi.fn().mockResolvedValue(true);
      const encryptedResult = 'encrypted_weth_balance_123';
      
      mockUseSwap.mockReturnValue({
        ...defaultSwapHookReturn,
        swapEthToWeth: mockSwapEthToWeth
      });

      const TestSwapApp = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);
        const [ethAmount, setEthAmount] = React.useState('');
        const [wethAmount, setWethAmount] = React.useState('');
        const [encryptedWethBalance, setEncryptedWethBalance] = React.useState<string | null>(null);

        const handleSwapEthToWeth = async () => {
          const success = await swapHook.swapEthToWeth(ethAmount);
          if (success) {
            // Simulate receiving encrypted balance after swap
            setEncryptedWethBalance(encryptedResult);
          }
        };

        return (
          <FHEProvider>
            <div data-testid="swap-app">
              <BalanceDisplay
                ethBalance={swapHook.ethBalance}
                wethBalance={swapHook.wethBalance}
                isLoading={swapHook.isLoadingBalances}
                error={swapHook.error || undefined}
                walletAddress={mockWalletAddress}
                encryptedWethBalance={encryptedWethBalance}
              />
              <SwapControls
                ethAmount={ethAmount}
                wethAmount={wethAmount}
                onEthAmountChange={setEthAmount}
                onWethAmountChange={setWethAmount}
                onSwapEthToWeth={handleSwapEthToWeth}
                onSwapWethToEth={() => swapHook.swapWethToEth(wethAmount)}
                isSwapping={swapHook.isSwapping}
                ethBalance={swapHook.ethBalance}
                wethBalance={swapHook.wethBalance}
                isLoadingBalances={swapHook.isLoadingBalances}
                validationErrors={swapHook.validationErrors}
                fheAvailable={true}
                encryptedWethBalance={encryptedWethBalance}
              />
            </div>
          </FHEProvider>
        );
      };

      render(<TestSwapApp />);

      // Wait for FHE to initialize
      await waitFor(() => {
        expect(screen.getByTestId('swap-app')).toBeInTheDocument();
      });

      // Enter ETH amount
      const ethInput = screen.getByPlaceholderText('ETH Amount');
      fireEvent.change(ethInput, { target: { value: '1.0' } });

      // Perform swap
      const swapButton = screen.getByText('Swap ETH → WETH');
      fireEvent.click(swapButton);

      // Verify swap was called
      await waitFor(() => {
        expect(mockSwapEthToWeth).toHaveBeenCalledWith('1.0');
      });

      // After swap, should show encrypted balance
      await waitFor(() => {
        expect(screen.getByText('Encrypted 🔒')).toBeInTheDocument();
      });

      // Should show FHE privacy indicator
      expect(screen.getByTitle('FHE Privacy Enabled')).toBeInTheDocument();
    });

    it('should handle ETH to WETH swap with immediate balance decryption', async () => {
      const mockSwapEthToWeth = vi.fn().mockResolvedValue(true);
      const encryptedBalance = 'encrypted_balance_456';
      const decryptedBalance = BigInt('1000000000000000000'); // 1 ETH
      
      mockUseSwap.mockReturnValue({
        ...defaultSwapHookReturn,
        swapEthToWeth: mockSwapEthToWeth
      });

      // Mock successful decryption
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance,
        decryptedBalance,
        hasAccess: true,
        canDecrypt: true,
      });

      const TestSwapApp = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);
        const [ethAmount, setEthAmount] = React.useState('');
        const [encryptedWethBalance, setEncryptedWethBalance] = React.useState<string | null>(null);

        const handleSwapEthToWeth = async () => {
          const success = await swapHook.swapEthToWeth(ethAmount);
          if (success) {
            setEncryptedWethBalance(encryptedBalance);
          }
        };

        return (
          <FHEProvider>
            <BalanceDisplay
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoading={swapHook.isLoadingBalances}
              walletAddress={mockWalletAddress}
              encryptedWethBalance={encryptedWethBalance}
            />
            <SwapControls
              ethAmount={ethAmount}
              wethAmount=""
              onEthAmountChange={setEthAmount}
              onWethAmountChange={() => {}}
              onSwapEthToWeth={handleSwapEthToWeth}
              onSwapWethToEth={() => {}}
              isSwapping={swapHook.isSwapping}
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoadingBalances={swapHook.isLoadingBalances}
              validationErrors={swapHook.validationErrors}
              fheAvailable={true}
              encryptedWethBalance={encryptedWethBalance}
            />
          </FHEProvider>
        );
      };

      render(<TestSwapApp />);

      // Enter ETH amount and swap
      const ethInput = screen.getByPlaceholderText('ETH Amount');
      fireEvent.change(ethInput, { target: { value: '1.0' } });

      const swapButton = screen.getByText('Swap ETH → WETH');
      fireEvent.click(swapButton);

      await waitFor(() => {
        expect(mockSwapEthToWeth).toHaveBeenCalledWith('1.0');
      });

      // Should show decrypted balance with privacy toggle
      await waitFor(() => {
        expect(screen.getByText('••••••')).toBeInTheDocument(); // Hidden by default
      });

      // Toggle to show balance
      const privacyToggle = screen.getByTitle('Show balance');
      fireEvent.click(privacyToggle);

      expect(screen.getByText('1.0000')).toBeInTheDocument();
    });
  });

  describe('Complete WETH to ETH Swap with FHE', () => {
    it('should handle WETH to ETH swap with encrypted balance validation', async () => {
      const mockSwapWethToEth = vi.fn().mockResolvedValue(true);
      const encryptedBalance = 'encrypted_weth_balance_789';
      
      mockUseSwap.mockReturnValue({
        ...defaultSwapHookReturn,
        swapWethToEth: mockSwapWethToEth,
        validationErrors: {
          weth: 'Balance is encrypted, transaction may proceed but balance verification is limited'
        }
      });

      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance,
        hasAccess: false,
        canDecrypt: true,
      });

      const TestSwapApp = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);
        const [wethAmount, setWethAmount] = React.useState('');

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
              wethAmount={wethAmount}
              onEthAmountChange={() => {}}
              onWethAmountChange={setWethAmount}
              onSwapEthToWeth={() => {}}
              onSwapWethToEth={() => swapHook.swapWethToEth(wethAmount)}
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

      render(<TestSwapApp />);

      // Should show encrypted balance
      await waitFor(() => {
        expect(screen.getByText('Encrypted 🔒')).toBeInTheDocument();
      });

      // Toggle to WETH direction
      fireEvent.click(screen.getByText('ETH → WETH'));

      // Enter WETH amount
      const wethInput = screen.getByPlaceholderText('WETH Amount');
      fireEvent.change(wethInput, { target: { value: '0.5' } });

      // Should show FHE warning
      expect(screen.getByText('Balance is encrypted, transaction may proceed but balance verification is limited')).toBeInTheDocument();
      expect(screen.getByText('🔒')).toBeInTheDocument();

      // Should still allow swap despite warning
      const swapButton = screen.getByText('Swap WETH → ETH 🛡️');
      expect(swapButton).not.toBeDisabled();

      fireEvent.click(swapButton);

      await waitFor(() => {
        expect(mockSwapWethToEth).toHaveBeenCalledWith('0.5');
      });
    });

    it('should handle WETH to ETH swap with balance decryption first', async () => {
      const mockSwapWethToEth = vi.fn().mockResolvedValue(true);
      const encryptedBalance = 'encrypted_weth_balance_abc';
      const decryptedBalance = BigInt('2000000000000000000'); // 2 ETH
      
      mockUseSwap.mockReturnValue({
        ...defaultSwapHookReturn,
        swapWethToEth: mockSwapWethToEth
      });

      // Start with encrypted balance, then decrypt
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance,
        hasAccess: false,
        canDecrypt: true,
      });

      const TestSwapApp = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);
        const [wethAmount, setWethAmount] = React.useState('');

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
              wethAmount={wethAmount}
              onEthAmountChange={() => {}}
              onWethAmountChange={setWethAmount}
              onSwapEthToWeth={() => {}}
              onSwapWethToEth={() => swapHook.swapWethToEth(wethAmount)}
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

      render(<TestSwapApp />);

      // Should show decrypt button
      await waitFor(() => {
        expect(screen.getByText('Decrypt Balance 🔓')).toBeInTheDocument();
      });

      // Decrypt balance first
      const decryptButton = screen.getByText('Decrypt Balance 🔓');
      fireEvent.click(decryptButton);

      expect(mockUseEncryptedBalance.decryptBalance).toHaveBeenCalledWith(encryptedBalance);

      // Simulate successful decryption
      Object.assign(mockUseEncryptedBalance, {
        decryptedBalance,
        hasAccess: true,
      });

      // Re-render to reflect decrypted state
      const { rerender } = render(<TestSwapApp />);

      // Should now show decrypted balance (hidden by default)
      expect(screen.getByText('••••••')).toBeInTheDocument();

      // Toggle to WETH direction and enter amount
      fireEvent.click(screen.getByText('ETH → WETH'));
      
      const wethInput = screen.getByPlaceholderText('WETH Amount');
      fireEvent.change(wethInput, { target: { value: '1.0' } });

      // Should be able to swap with decrypted balance
      const swapButton = screen.getByText('Swap WETH → ETH 🛡️');
      fireEvent.click(swapButton);

      await waitFor(() => {
        expect(mockSwapWethToEth).toHaveBeenCalledWith('1.0');
      });
    });
  });

  describe('FHE Error Scenarios', () => {
    it('should handle FHE initialization failure during swap', async () => {
      const fheError = 'FHE service unavailable';
      vi.mocked(createFHEInstance).mockRejectedValue(new Error(fheError));

      const TestSwapApp = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);
        const [ethAmount, setEthAmount] = React.useState('');

        return (
          <FHEProvider>
            <BalanceDisplay
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoading={swapHook.isLoadingBalances}
              walletAddress={mockWalletAddress}
              encryptedWethBalance="encrypted_balance"
            />
            <SwapControls
              ethAmount={ethAmount}
              wethAmount=""
              onEthAmountChange={setEthAmount}
              onWethAmountChange={() => {}}
              onSwapEthToWeth={() => swapHook.swapEthToWeth(ethAmount)}
              onSwapWethToEth={() => {}}
              isSwapping={swapHook.isSwapping}
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoadingBalances={swapHook.isLoadingBalances}
              validationErrors={swapHook.validationErrors}
              fheAvailable={true}
              encryptedWethBalance="encrypted_balance"
            />
          </FHEProvider>
        );
      };

      render(<TestSwapApp />);

      // Should show FHE error
      await waitFor(() => {
        expect(screen.getByText('FHE operations unavailable. Some features may be limited.')).toBeInTheDocument();
      });

      // Should still allow basic swap operations
      const ethInput = screen.getByPlaceholderText('ETH Amount');
      fireEvent.change(ethInput, { target: { value: '1.0' } });

      const swapButton = screen.getByText('Swap ETH → WETH');
      expect(swapButton).not.toBeDisabled();
    });

    it('should handle balance decryption failure during swap flow', async () => {
      const encryptedBalance = 'encrypted_balance_fail';
      const decryptionError = 'Access denied for balance decryption';
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance,
        decryptionError,
        hasAccess: false,
        canDecrypt: true,
        fheReady: true,
      });

      const TestSwapApp = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);
        const [wethAmount, setWethAmount] = React.useState('');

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
              wethAmount={wethAmount}
              onEthAmountChange={() => {}}
              onWethAmountChange={setWethAmount}
              onSwapEthToWeth={() => {}}
              onSwapWethToEth={() => swapHook.swapWethToEth(wethAmount)}
              isSwapping={swapHook.isSwapping}
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoadingBalances={swapHook.isLoadingBalances}
              validationErrors={swapHook.validationErrors}
              fheAvailable={true}
              encryptedWethBalance={encryptedBalance}
              wethDecryptionError={decryptionError}
            />
          </FHEProvider>
        );
      };

      render(<TestSwapApp />);

      // Should show decryption error
      await waitFor(() => {
        expect(screen.getByText('Decrypt Failed')).toBeInTheDocument();
        expect(screen.getByText('Decryption failed')).toBeInTheDocument();
      });

      // Toggle to WETH direction
      fireEvent.click(screen.getByText('ETH → WETH'));

      // Should show decrypt failed in balance
      expect(screen.getByText('Balance: Decrypt Failed ⚠️')).toBeInTheDocument();

      // Should still allow swap with warning
      const wethInput = screen.getByPlaceholderText('WETH Amount');
      fireEvent.change(wethInput, { target: { value: '0.5' } });

      const swapButton = screen.getByText('Swap WETH → ETH 🛡️');
      expect(swapButton).not.toBeDisabled();
    });

    it('should handle FHE service interruption during active session', async () => {
      const encryptedBalance = 'encrypted_balance_interrupt';
      
      // Start with working FHE
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance,
        hasAccess: false,
        canDecrypt: true,
        fheReady: true,
        fheError: null,
      });

      const TestSwapApp = ({ fheWorking }: { fheWorking: boolean }) => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);

        // Simulate FHE service interruption
        React.useEffect(() => {
          if (!fheWorking) {
            Object.assign(mockUseEncryptedBalance, {
              fheReady: false,
              fheError: 'FHE service temporarily unavailable',
            });
          }
        }, [fheWorking]);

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

      const { rerender } = render(<TestSwapApp fheWorking={true} />);

      // Initially should show decrypt button
      await waitFor(() => {
        expect(screen.getByText('Decrypt Balance 🔓')).toBeInTheDocument();
      });

      // Simulate FHE service interruption
      rerender(<TestSwapApp fheWorking={false} />);

      // Should show FHE unavailable message
      await waitFor(() => {
        expect(screen.getByText('FHE unavailable')).toBeInTheDocument();
      });

      // Should still show encrypted balance but disable FHE features
      expect(screen.getByText('Encrypted 🔒')).toBeInTheDocument();
    });
  });

  describe('Balance Privacy and Authorization', () => {
    it('should test complete balance privacy flow', async () => {
      const encryptedBalance = 'encrypted_balance_privacy';
      const decryptedBalance = BigInt('1500000000000000000'); // 1.5 ETH
      
      // Start with encrypted balance
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance,
        hasAccess: false,
        canDecrypt: true,
        fheReady: true,
      });

      const TestPrivacyApp = () => {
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
          </FHEProvider>
        );
      };

      render(<TestPrivacyApp />);

      // Should show encrypted status
      await waitFor(() => {
        expect(screen.getByText('Encrypted 🔒')).toBeInTheDocument();
      });

      // Should show privacy protection info
      expect(screen.getByText('Privacy Protection Active')).toBeInTheDocument();
      expect(screen.getByText(/Click decrypt to view your balance/)).toBeInTheDocument();

      // Decrypt balance
      const decryptButton = screen.getByText('Decrypt Balance 🔓');
      fireEvent.click(decryptButton);

      // Simulate successful decryption
      Object.assign(mockUseEncryptedBalance, {
        decryptedBalance,
        hasAccess: true,
      });

      // Re-render to show decrypted state
      const { rerender } = render(<TestPrivacyApp />);

      // Should show hidden balance by default
      expect(screen.getByText('••••••')).toBeInTheDocument();

      // Should show privacy toggle
      const privacyToggle = screen.getByTitle('Show balance');
      expect(privacyToggle).toBeInTheDocument();

      // Toggle to show balance
      fireEvent.click(privacyToggle);

      expect(screen.getByText('1.5000')).toBeInTheDocument();

      // Should update privacy status message
      expect(screen.getByText(/Balance successfully decrypted/)).toBeInTheDocument();

      // Toggle back to hide
      const hideToggle = screen.getByTitle('Hide balance');
      fireEvent.click(hideToggle);

      expect(screen.getByText('••••••')).toBeInTheDocument();
    });

    it('should test unauthorized access handling', async () => {
      const encryptedBalance = 'encrypted_balance_unauthorized';
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance,
        hasAccess: false,
        canDecrypt: false, // Cannot decrypt
        fheReady: true,
      });

      const TestUnauthorizedApp = () => {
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
          </FHEProvider>
        );
      };

      render(<TestUnauthorizedApp />);

      // Should show encrypted status
      await waitFor(() => {
        expect(screen.getByText('Encrypted 🔒')).toBeInTheDocument();
      });

      // Should NOT show decrypt button (cannot decrypt)
      expect(screen.queryByText('Decrypt Balance 🔓')).not.toBeInTheDocument();

      // Should show privacy protection info
      expect(screen.getByText('Privacy Protection Active')).toBeInTheDocument();
    });
  });

  describe('End-to-End Error Recovery', () => {
    it('should handle complete error recovery flow', async () => {
      const encryptedBalance = 'encrypted_balance_recovery';
      const mockSwapEthToWeth = vi.fn();
      
      // Start with FHE error
      vi.mocked(createFHEInstance).mockRejectedValueOnce(new Error('FHE init failed'));
      
      mockUseSwap.mockReturnValue({
        ...defaultSwapHookReturn,
        swapEthToWeth: mockSwapEthToWeth
      });

      const TestRecoveryApp = ({ attempt }: { attempt: number }) => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);
        const [ethAmount, setEthAmount] = React.useState('');

        return (
          <FHEProvider key={attempt}>
            <BalanceDisplay
              ethBalance={swapHook.ethBalance}
              wethBalance={swapHook.wethBalance}
              isLoading={swapHook.isLoadingBalances}
              walletAddress={mockWalletAddress}
              encryptedWethBalance={encryptedBalance}
            />
            <SwapControls
              ethAmount={ethAmount}
              wethAmount=""
              onEthAmountChange={setEthAmount}
              onWethAmountChange={() => {}}
              onSwapEthToWeth={() => swapHook.swapEthToWeth(ethAmount)}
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

      const { rerender } = render(<TestRecoveryApp attempt={1} />);

      // Should show FHE error initially
      await waitFor(() => {
        expect(screen.getByText('FHE operations unavailable. Some features may be limited.')).toBeInTheDocument();
      });

      // Should still allow basic swap
      const ethInput = screen.getByPlaceholderText('ETH Amount');
      fireEvent.change(ethInput, { target: { value: '1.0' } });

      const swapButton = screen.getByText('Swap ETH → WETH');
      fireEvent.click(swapButton);

      expect(mockSwapEthToWeth).toHaveBeenCalledWith('1.0');

      // Simulate FHE recovery
      vi.mocked(createFHEInstance).mockResolvedValue(mockFHEInstance as any);
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance,
        fheReady: true,
        fheError: null,
        canDecrypt: true,
      });

      // Re-render with recovery
      rerender(<TestRecoveryApp attempt={2} />);

      // Should now show FHE features
      await waitFor(() => {
        expect(screen.queryByText('FHE operations unavailable')).not.toBeInTheDocument();
      });

      expect(screen.getByText('Encrypted 🔒')).toBeInTheDocument();
      expect(screen.getByText('Decrypt Balance 🔓')).toBeInTheDocument();
    });
  });

  describe('Performance and State Management', () => {
    it('should handle rapid state changes without issues', async () => {
      const mockSwapEthToWeth = vi.fn().mockResolvedValue(true);
      const mockSwapWethToEth = vi.fn().mockResolvedValue(true);
      
      mockUseSwap.mockReturnValue({
        ...defaultSwapHookReturn,
        swapEthToWeth: mockSwapEthToWeth,
        swapWethToEth: mockSwapWethToEth
      });

      const TestRapidApp = () => {
        const swapHook = useSwap(mockPublicClient, mockWalletClient, mockWalletAddress);
        const [ethAmount, setEthAmount] = React.useState('');
        const [wethAmount, setWethAmount] = React.useState('');
        const [encryptedBalance, setEncryptedBalance] = React.useState<string | null>(null);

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
              ethAmount={ethAmount}
              wethAmount={wethAmount}
              onEthAmountChange={setEthAmount}
              onWethAmountChange={setWethAmount}
              onSwapEthToWeth={() => {
                swapHook.swapEthToWeth(ethAmount);
                setEncryptedBalance('encrypted_after_eth_swap');
              }}
              onSwapWethToEth={() => {
                swapHook.swapWethToEth(wethAmount);
                setEncryptedBalance(null);
              }}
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

      render(<TestRapidApp />);

      // Rapid input changes
      const ethInput = screen.getByPlaceholderText('ETH Amount');
      fireEvent.change(ethInput, { target: { value: '1' } });
      fireEvent.change(ethInput, { target: { value: '1.0' } });
      fireEvent.change(ethInput, { target: { value: '1.05' } });

      // Rapid direction toggles
      const directionToggle = screen.getByText('ETH → WETH');
      fireEvent.click(directionToggle);
      fireEvent.click(screen.getByText('WETH → ETH'));
      fireEvent.click(screen.getByText('ETH → WETH'));

      // Should handle all changes gracefully
      expect(screen.getByDisplayValue('1.05')).toBeInTheDocument();
      expect(screen.getByText('ETH → WETH')).toBeInTheDocument();
    });
  });
});