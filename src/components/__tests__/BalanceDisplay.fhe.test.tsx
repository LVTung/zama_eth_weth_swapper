import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { BalanceDisplay } from '../BalanceDisplay';
import { FHEProvider } from '../../providers/FHEProvider';
import { createFHEInstance } from '../../utils/fhe';

// Mock the FHE utilities
vi.mock('../../utils/fhe', () => ({
  createFHEInstance: vi.fn(),
  FHEError: class FHEError extends Error {
    constructor(message: string, public readonly cause?: unknown) {
      super(message);
      this.name = 'FHEError';
    }
  }
}));

// Mock WETH contract address
vi.mock('../../contracts/WETH', () => ({
  WETH_ADDRESS: '0x1234567890123456789012345678901234567890'
}));

// Mock balance service
vi.mock('../../services/balanceService', () => ({
  formatBalance: vi.fn((balance: bigint) => {
    const eth = Number(balance) / 1e18;
    return eth.toFixed(4);
  })
}));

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

vi.mock('../../hooks/useEncryptedBalance', () => ({
  useEncryptedBalance: () => mockUseEncryptedBalance
}));

// Wrapper component for FHE context
function FHEWrapper({ children }: { children: React.ReactNode }) {
  return <FHEProvider>{children}</FHEProvider>;
}

describe('BalanceDisplay with FHE', () => {
  const defaultProps = {
    ethBalance: '1.5000',
    wethBalance: '2.3456',
    isLoading: false,
    walletAddress: '0xabcdef1234567890abcdef1234567890abcdef12' as const,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(createFHEInstance).mockResolvedValue(mockFHEInstance as any);
    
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

  describe('FHE Integration', () => {
    it('should display FHE indicator when encrypted balance is present', async () => {
      const encryptedWethBalance = 'encrypted_balance_123';
      
      // Mock encrypted balance state
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: encryptedWethBalance,
        fheReady: true,
      });

      render(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            encryptedWethBalance={encryptedWethBalance}
          />
        </FHEWrapper>
      );

      // Should show FHE indicator
      expect(screen.getByTitle('FHE Privacy Enabled')).toBeInTheDocument();
      expect(screen.getByText('🛡️')).toBeInTheDocument();
    });

    it('should show encrypted balance status', async () => {
      const encryptedWethBalance = 'encrypted_balance_123';
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: encryptedWethBalance,
        hasAccess: false,
        fheReady: true,
      });

      render(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            encryptedWethBalance={encryptedWethBalance}
          />
        </FHEWrapper>
      );

      expect(screen.getByText('Encrypted 🔒')).toBeInTheDocument();
    });

    it('should show decrypt button when balance can be decrypted', async () => {
      const encryptedWethBalance = 'encrypted_balance_123';
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: encryptedWethBalance,
        hasAccess: false,
        canDecrypt: true,
        fheReady: true,
      });

      render(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            encryptedWethBalance={encryptedWethBalance}
          />
        </FHEWrapper>
      );

      const decryptButton = screen.getByText('Decrypt Balance 🔓');
      expect(decryptButton).toBeInTheDocument();
      expect(decryptButton).not.toBeDisabled();
    });

    it('should handle decrypt button click', async () => {
      const encryptedWethBalance = 'encrypted_balance_123';
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: encryptedWethBalance,
        hasAccess: false,
        canDecrypt: true,
        fheReady: true,
      });

      render(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            encryptedWethBalance={encryptedWethBalance}
          />
        </FHEWrapper>
      );

      const decryptButton = screen.getByText('Decrypt Balance 🔓');
      fireEvent.click(decryptButton);

      expect(mockUseEncryptedBalance.decryptBalance).toHaveBeenCalledWith(encryptedWethBalance);
    });

    it('should show decrypting state', async () => {
      const encryptedWethBalance = 'encrypted_balance_123';
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: encryptedWethBalance,
        isDecrypting: true,
        fheReady: true,
      });

      render(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            encryptedWethBalance={encryptedWethBalance}
          />
        </FHEWrapper>
      );

      expect(screen.getByText('Decrypting...')).toBeInTheDocument();
      expect(screen.getByText('Decrypting...')).toBeInTheDocument();
    });

    it('should display decrypted balance with privacy toggle', async () => {
      const encryptedWethBalance = 'encrypted_balance_123';
      const decryptedBalance = BigInt('1000000000000000000'); // 1 ETH
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: encryptedWethBalance,
        decryptedBalance,
        hasAccess: true,
        fheReady: true,
      });

      render(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            encryptedWethBalance={encryptedWethBalance}
          />
        </FHEWrapper>
      );

      // Should show privacy toggle
      const privacyToggle = screen.getByTitle('Show balance');
      expect(privacyToggle).toBeInTheDocument();

      // Should show hidden balance by default
      expect(screen.getByText('••••••')).toBeInTheDocument();

      // Click to show balance
      fireEvent.click(privacyToggle);

      expect(screen.getByText('1.0000')).toBeInTheDocument();
    });

    it('should handle decryption errors', async () => {
      const encryptedWethBalance = 'encrypted_balance_123';
      const decryptionError = 'Failed to decrypt balance';
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: encryptedWethBalance,
        decryptionError,
        hasAccess: false,
        fheReady: true,
      });

      render(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            encryptedWethBalance={encryptedWethBalance}
          />
        </FHEWrapper>
      );

      expect(screen.getByText('Decrypt Failed')).toBeInTheDocument();
      expect(screen.getByText('Decryption failed')).toBeInTheDocument();
      expect(screen.getByText('⚠️')).toBeInTheDocument();
    });

    it('should handle FHE unavailable state', async () => {
      const encryptedWethBalance = 'encrypted_balance_123';
      const fheError = 'FHE initialization failed';
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: encryptedWethBalance,
        fheReady: false,
        fheError,
      });

      render(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            encryptedWethBalance={encryptedWethBalance}
          />
        </FHEWrapper>
      );

      expect(screen.getByText('FHE unavailable')).toBeInTheDocument();
      expect(screen.getByText('🔧')).toBeInTheDocument();
    });

    it('should disable decrypt button when FHE not ready', async () => {
      const encryptedWethBalance = 'encrypted_balance_123';
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: encryptedWethBalance,
        canDecrypt: true,
        fheReady: false,
      });

      render(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            encryptedWethBalance={encryptedWethBalance}
          />
        </FHEWrapper>
      );

      const decryptButton = screen.getByText('Decrypt Balance 🔓');
      expect(decryptButton).toBeDisabled();
    });

    it('should update encrypted balance when prop changes', async () => {
      const initialEncrypted = 'encrypted_balance_123';
      const newEncrypted = 'encrypted_balance_456';
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: initialEncrypted,
        fheReady: true,
      });

      const { rerender } = render(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            encryptedWethBalance={initialEncrypted}
          />
        </FHEWrapper>
      );

      // Change encrypted balance prop
      rerender(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            encryptedWethBalance={newEncrypted}
          />
        </FHEWrapper>
      );

      expect(mockUseEncryptedBalance.updateEncryptedBalance).toHaveBeenCalledWith(newEncrypted);
    });
  });

  describe('Privacy Features', () => {
    it('should toggle privacy mode for decrypted balance', async () => {
      const encryptedWethBalance = 'encrypted_balance_123';
      const decryptedBalance = BigInt('2500000000000000000'); // 2.5 ETH
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: encryptedWethBalance,
        decryptedBalance,
        hasAccess: true,
        fheReady: true,
      });

      render(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            encryptedWethBalance={encryptedWethBalance}
          />
        </FHEWrapper>
      );

      // Initially hidden
      expect(screen.getByText('••••••')).toBeInTheDocument();

      // Show balance
      const showButton = screen.getByTitle('Show balance');
      fireEvent.click(showButton);

      expect(screen.getByText('2.5000')).toBeInTheDocument();

      // Hide balance again
      const hideButton = screen.getByTitle('Hide balance');
      fireEvent.click(hideButton);

      expect(screen.getByText('••••••')).toBeInTheDocument();
    });

    it('should show FHE status information', async () => {
      const encryptedWethBalance = 'encrypted_balance_123';
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: encryptedWethBalance,
        hasAccess: false,
        fheReady: true,
      });

      render(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            encryptedWethBalance={encryptedWethBalance}
          />
        </FHEWrapper>
      );

      expect(screen.getByText('Privacy Protection Active')).toBeInTheDocument();
      expect(screen.getByText(/Your WETH balance is encrypted using Fully Homomorphic Encryption/)).toBeInTheDocument();
      expect(screen.getByText(/Click decrypt to view your balance/)).toBeInTheDocument();
    });

    it('should show different FHE status when decrypted', async () => {
      const encryptedWethBalance = 'encrypted_balance_123';
      const decryptedBalance = BigInt('1000000000000000000');
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: encryptedWethBalance,
        decryptedBalance,
        hasAccess: true,
        fheReady: true,
      });

      render(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            encryptedWethBalance={encryptedWethBalance}
          />
        </FHEWrapper>
      );

      expect(screen.getByText(/Balance successfully decrypted/)).toBeInTheDocument();
    });
  });

  describe('Error Scenarios', () => {
    it('should handle FHE error with encrypted balance', async () => {
      const encryptedWethBalance = 'encrypted_balance_123';
      const fheError = 'FHE service unavailable';
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: encryptedWethBalance,
        fheReady: false,
        fheError,
      });

      render(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            encryptedWethBalance={encryptedWethBalance}
          />
        </FHEWrapper>
      );

      expect(screen.getByText('FHE operations unavailable. Some features may be limited.')).toBeInTheDocument();
    });

    it('should handle both balance error and FHE error', async () => {
      const encryptedWethBalance = 'encrypted_balance_123';
      const balanceError = 'Network error';
      const fheError = 'FHE initialization failed';
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: encryptedWethBalance,
        fheReady: false,
        fheError,
      });

      render(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            error={balanceError}
            encryptedWethBalance={encryptedWethBalance}
          />
        </FHEWrapper>
      );

      // Should show balance error message
      expect(screen.getByText('Unable to fetch balances. Displaying fallback values.')).toBeInTheDocument();
    });

    it('should handle missing wallet address gracefully', async () => {
      const encryptedWethBalance = 'encrypted_balance_123';
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: null,
        fheReady: true,
      });

      render(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            walletAddress={undefined}
            encryptedWethBalance={encryptedWethBalance}
          />
        </FHEWrapper>
      );

      // Should not show FHE features without wallet
      expect(screen.queryByText('🛡️')).not.toBeInTheDocument();
      expect(screen.queryByText('Decrypt Balance 🔓')).not.toBeInTheDocument();
    });
  });

  describe('Balance Status Classes', () => {
    it('should apply correct CSS classes for different balance states', async () => {
      const encryptedWethBalance = 'encrypted_balance_123';
      
      // Test encrypted state
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: encryptedWethBalance,
        hasAccess: false,
        fheReady: true,
      });

      const { rerender } = render(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            encryptedWethBalance={encryptedWethBalance}
          />
        </FHEWrapper>
      );

      let wethCard = screen.getByText('WETH').closest('.balance-card');
      expect(wethCard).toHaveClass('encrypted');

      // Test decrypting state
      Object.assign(mockUseEncryptedBalance, {
        isDecrypting: true,
      });

      rerender(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            encryptedWethBalance={encryptedWethBalance}
          />
        </FHEWrapper>
      );

      wethCard = screen.getByText('WETH').closest('.balance-card');
      expect(wethCard).toHaveClass('decrypting');

      // Test decrypted state
      Object.assign(mockUseEncryptedBalance, {
        isDecrypting: false,
        decryptedBalance: BigInt(1000),
        hasAccess: true,
      });

      rerender(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            encryptedWethBalance={encryptedWethBalance}
          />
        </FHEWrapper>
      );

      wethCard = screen.getByText('WETH').closest('.balance-card');
      expect(wethCard).toHaveClass('decrypted');

      // Test error state
      Object.assign(mockUseEncryptedBalance, {
        decryptionError: 'Decryption failed',
        hasAccess: false,
        decryptedBalance: null,
      });

      rerender(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            encryptedWethBalance={encryptedWethBalance}
          />
        </FHEWrapper>
      );

      wethCard = screen.getByText('WETH').closest('.balance-card');
      expect(wethCard).toHaveClass('error');
    });
  });

  describe('Accessibility', () => {
    it('should provide proper ARIA labels and titles', async () => {
      const encryptedWethBalance = 'encrypted_balance_123';
      const decryptedBalance = BigInt('1000000000000000000');
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: encryptedWethBalance,
        decryptedBalance,
        hasAccess: true,
        fheReady: true,
      });

      render(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            encryptedWethBalance={encryptedWethBalance}
          />
        </FHEWrapper>
      );

      expect(screen.getByTitle('FHE Privacy Enabled')).toBeInTheDocument();
      expect(screen.getByTitle('Show balance')).toBeInTheDocument();
      expect(screen.getByTitle('Decrypt your WETH balance')).toBeInTheDocument();
    });

    it('should provide error titles for failed states', async () => {
      const encryptedWethBalance = 'encrypted_balance_123';
      const decryptionError = 'Access denied';
      
      Object.assign(mockUseEncryptedBalance, {
        encryptedBalance: encryptedWethBalance,
        decryptionError,
        hasAccess: false,
        fheReady: true,
      });

      render(
        <FHEWrapper>
          <BalanceDisplay 
            {...defaultProps} 
            encryptedWethBalance={encryptedWethBalance}
          />
        </FHEWrapper>
      );

      expect(screen.getByTitle(decryptionError)).toBeInTheDocument();
    });
  });
});