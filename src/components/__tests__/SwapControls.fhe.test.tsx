import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SwapControls } from '../SwapControls';
import { FHEProvider } from '../../providers/FHEProvider';
import { createFHEInstance } from '../../utils/fhe';
import type { SwapValidationError } from '../../types/swap';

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

// Mock FHE instance
const mockFHEInstance = {
  createEncryptedInput: vi.fn(),
  getPublicKey: vi.fn(),
};

// Wrapper component for FHE context
function FHEWrapper({ children }: { children: React.ReactNode }) {
  return <FHEProvider>{children}</FHEProvider>;
}

describe('SwapControls with FHE', () => {
  const defaultProps = {
    ethAmount: '',
    wethAmount: '',
    onEthAmountChange: vi.fn(),
    onWethAmountChange: vi.fn(),
    onSwapEthToWeth: vi.fn(),
    onSwapWethToEth: vi.fn(),
    isSwapping: false,
    ethBalance: '1.5',
    wethBalance: '2.0',
    isLoadingBalances: false,
    validationErrors: {} as SwapValidationError,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(createFHEInstance).mockResolvedValue(mockFHEInstance as any);
  });

  describe('FHE Integration', () => {
    it('should display FHE availability indicator', async () => {
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            fheAvailable={true}
          />
        </FHEWrapper>
      );

      // Should show FHE indicator for WETH operations
      expect(screen.getByText('Privacy Protected')).toBeInTheDocument();
      expect(screen.getByText('🛡️')).toBeInTheDocument();
    });

    it('should show encrypted balance status', async () => {
      const encryptedWethBalance = 'encrypted_balance_123';
      
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            fheAvailable={true}
            encryptedWethBalance={encryptedWethBalance}
            wethBalance=""
          />
        </FHEWrapper>
      );

      expect(screen.getByText('Balance: Encrypted 🔒')).toBeInTheDocument();
    });

    it('should show decryption error status', async () => {
      const wethDecryptionError = 'Failed to decrypt balance';
      
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            fheAvailable={true}
            wethDecryptionError={wethDecryptionError}
            wethBalance=""
          />
        </FHEWrapper>
      );

      expect(screen.getByText('Balance: Decrypt Failed ⚠️')).toBeInTheDocument();
    });

    it('should show FHE-enabled balance with shield icon', async () => {
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            fheAvailable={true}
            wethBalance="2.5000"
          />
        </FHEWrapper>
      );

      expect(screen.getByText('Balance: 2.5000 WETH 🛡️')).toBeInTheDocument();
    });

    it('should display FHE status indicator for WETH operations', async () => {
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            fheAvailable={true}
          />
        </FHEWrapper>
      );

      const fheIndicator = screen.getByTitle('FHE Privacy Protection Active');
      expect(fheIndicator).toBeInTheDocument();
      expect(fheIndicator).toHaveTextContent('🛡️');
    });
  });

  describe('Swap Direction Toggle', () => {
    it('should toggle between ETH to WETH and WETH to ETH', async () => {
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            fheAvailable={true}
          />
        </FHEWrapper>
      );

      // Initially ETH to WETH
      expect(screen.getByText('ETH → WETH')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('ETH Amount')).toBeInTheDocument();

      // Toggle to WETH to ETH
      fireEvent.click(screen.getByText('ETH → WETH'));

      expect(screen.getByText('WETH → ETH')).toBeInTheDocument();
      expect(screen.getByPlaceholderText('WETH Amount')).toBeInTheDocument();
    });

    it('should show appropriate balance for selected direction', async () => {
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            fheAvailable={true}
            ethBalance="1.5000"
            wethBalance="2.0000"
          />
        </FHEWrapper>
      );

      // Initially shows ETH balance
      expect(screen.getByText('Balance: 1.5000 ETH')).toBeInTheDocument();

      // Toggle to WETH direction
      fireEvent.click(screen.getByText('ETH → WETH'));

      // Should show WETH balance with FHE indicator
      expect(screen.getByText('Balance: 2.0000 WETH 🛡️')).toBeInTheDocument();
    });

    it('should handle encrypted balance in WETH direction', async () => {
      const encryptedWethBalance = 'encrypted_balance_123';
      
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            fheAvailable={true}
            encryptedWethBalance={encryptedWethBalance}
            wethBalance=""
          />
        </FHEWrapper>
      );

      // Toggle to WETH direction
      fireEvent.click(screen.getByText('ETH → WETH'));

      expect(screen.getByText('Balance: Encrypted 🔒')).toBeInTheDocument();
    });
  });

  describe('FHE Validation Warnings', () => {
    it('should show warning icon for encrypted balance validation', async () => {
      const validationErrors = {
        weth: 'Balance is encrypted, transaction may proceed but balance verification is limited'
      };
      
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            wethAmount="1.0"
            validationErrors={validationErrors}
            fheAvailable={true}
          />
        </FHEWrapper>
      );

      // Toggle to WETH direction to see validation
      fireEvent.click(screen.getByText('ETH → WETH'));

      const warningIcon = screen.getByText('🔒');
      expect(warningIcon).toBeInTheDocument();
      
      const validationMessage = screen.getByText(validationErrors.weth);
      expect(validationMessage).toBeInTheDocument();
      expect(validationMessage.closest('.validation-error-enhanced')).toHaveClass('validation-warning');
    });

    it('should allow swap with encrypted balance warning', async () => {
      const validationErrors = {
        weth: 'Balance is encrypted, you may proceed but balance verification is limited'
      };
      
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            wethAmount="1.0"
            validationErrors={validationErrors}
            fheAvailable={true}
          />
        </FHEWrapper>
      );

      // Toggle to WETH direction
      fireEvent.click(screen.getByText('ETH → WETH'));

      const swapButton = screen.getByText('Swap WETH → ETH 🛡️');
      expect(swapButton).not.toBeDisabled();
    });

    it('should block swap for actual validation errors', async () => {
      const validationErrors = {
        weth: 'Insufficient WETH balance'
      };
      
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            wethAmount="1.0"
            validationErrors={validationErrors}
            fheAvailable={true}
          />
        </FHEWrapper>
      );

      // Toggle to WETH direction
      fireEvent.click(screen.getByText('ETH → WETH'));

      const swapButton = screen.getByText('Swap WETH → ETH 🛡️');
      expect(swapButton).toBeDisabled();
    });
  });

  describe('FHE Error Handling', () => {
    it('should display FHE error when FHE is unavailable', async () => {
      vi.mocked(createFHEInstance).mockRejectedValue(new Error('FHE init failed'));

      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            fheAvailable={true}
          />
        </FHEWrapper>
      );

      // Toggle to WETH direction to see FHE error
      fireEvent.click(screen.getByText('ETH → WETH'));

      await waitFor(() => {
        expect(screen.getByText('FHE unavailable. Some privacy features may be limited.')).toBeInTheDocument();
      });

      expect(screen.getByText('🔧')).toBeInTheDocument();
    });

    it('should not show FHE features when FHE is not available', async () => {
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            fheAvailable={false}
          />
        </FHEWrapper>
      );

      // Should not show FHE indicators
      expect(screen.queryByText('Privacy Protected')).not.toBeInTheDocument();
      expect(screen.queryByText('🛡️')).not.toBeInTheDocument();
      
      // Regular balance display
      expect(screen.getByText('Balance: 1.5 ETH')).toBeInTheDocument();
    });
  });

  describe('Enhanced Swap Buttons', () => {
    it('should show FHE indicator on WETH swap button', async () => {
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            wethAmount="1.0"
            fheAvailable={true}
          />
        </FHEWrapper>
      );

      // Toggle to WETH direction
      fireEvent.click(screen.getByText('ETH → WETH'));

      const swapButton = screen.getByText('Swap WETH → ETH 🛡️');
      expect(swapButton).toBeInTheDocument();
      expect(swapButton).toHaveClass('fhe-enabled');
    });

    it('should not show FHE indicator on ETH swap button', async () => {
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            ethAmount="1.0"
            fheAvailable={true}
          />
        </FHEWrapper>
      );

      const swapButton = screen.getByText('Swap ETH → WETH');
      expect(swapButton).toBeInTheDocument();
      expect(swapButton).not.toHaveClass('fhe-enabled');
    });

    it('should handle validation state during FHE operations', async () => {
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            wethAmount="1.0"
            fheAvailable={true}
          />
        </FHEWrapper>
      );

      // Toggle to WETH direction
      fireEvent.click(screen.getByText('ETH → WETH'));

      const swapButton = screen.getByText('Swap WETH → ETH 🛡️');
      fireEvent.click(swapButton);

      expect(defaultProps.onSwapWethToEth).toHaveBeenCalled();
    });

    it('should show validating state with FHE', async () => {
      let resolveSwap: () => void;
      const swapPromise = new Promise<void>(resolve => {
        resolveSwap = resolve;
      });
      
      const mockSwapHandler = vi.fn().mockReturnValue(swapPromise);

      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            wethAmount="1.0"
            onSwapWethToEth={mockSwapHandler}
            fheAvailable={true}
          />
        </FHEWrapper>
      );

      // Toggle to WETH direction
      fireEvent.click(screen.getByText('ETH → WETH'));

      const swapButton = screen.getByText('Swap WETH → ETH 🛡️');
      fireEvent.click(swapButton);

      // Should show validating state
      expect(screen.getByText('Validating...')).toBeInTheDocument();
      expect(screen.getByText('Validating...')).toBeDisabled();

      // Complete validation
      resolveSwap!();

      await waitFor(() => {
        expect(screen.queryByText('Validating...')).not.toBeInTheDocument();
      });
    });
  });

  describe('Input Validation with FHE', () => {
    it('should show warning validation icon for encrypted balance', async () => {
      const validationErrors = {
        weth: 'Balance is encrypted, you may proceed'
      };
      
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            wethAmount="1.0"
            validationErrors={validationErrors}
            fheAvailable={true}
          />
        </FHEWrapper>
      );

      // Toggle to WETH direction
      fireEvent.click(screen.getByText('ETH → WETH'));

      const warningIcon = document.querySelector('.input-validation-icon.warning');
      expect(warningIcon).toBeInTheDocument();
      expect(warningIcon).toHaveTextContent('🔒');
    });

    it('should apply warning class to input with FHE validation', async () => {
      const validationErrors = {
        weth: 'Balance is encrypted, transaction may proceed'
      };
      
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            wethAmount="1.0"
            validationErrors={validationErrors}
            fheAvailable={true}
          />
        </FHEWrapper>
      );

      // Toggle to WETH direction
      fireEvent.click(screen.getByText('ETH → WETH'));

      const input = screen.getByPlaceholderText('WETH Amount');
      expect(input).toHaveClass('warning');
    });
  });

  describe('Balance Display Variations', () => {
    it('should prioritize decryption error over encrypted status', async () => {
      const encryptedWethBalance = 'encrypted_balance_123';
      const wethDecryptionError = 'Access denied';
      
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            fheAvailable={true}
            encryptedWethBalance={encryptedWethBalance}
            wethDecryptionError={wethDecryptionError}
            wethBalance=""
          />
        </FHEWrapper>
      );

      // Toggle to WETH direction
      fireEvent.click(screen.getByText('ETH → WETH'));

      expect(screen.getByText('Balance: Decrypt Failed ⚠️')).toBeInTheDocument();
    });

    it('should show regular balance when no FHE data present', async () => {
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            fheAvailable={true}
            wethBalance="3.1415"
          />
        </FHEWrapper>
      );

      // Toggle to WETH direction
      fireEvent.click(screen.getByText('ETH → WETH'));

      expect(screen.getByText('Balance: 3.1415 WETH 🛡️')).toBeInTheDocument();
    });

    it('should handle loading state with FHE available', async () => {
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            isLoadingBalances={true}
            fheAvailable={true}
          />
        </FHEWrapper>
      );

      expect(screen.getAllByText('Loading balance...')).toHaveLength(1);
    });
  });

  describe('Accessibility with FHE', () => {
    it('should provide proper titles for FHE elements', async () => {
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            fheAvailable={true}
          />
        </FHEWrapper>
      );

      // Toggle to WETH direction to see FHE features
      fireEvent.click(screen.getByText('ETH → WETH'));

      expect(screen.getByTitle('FHE Privacy Protection Active')).toBeInTheDocument();
    });

    it('should maintain accessibility during FHE operations', async () => {
      const validationErrors = {
        weth: 'Balance is encrypted, you may proceed but verification is limited'
      };
      
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            wethAmount="1.0"
            validationErrors={validationErrors}
            fheAvailable={true}
          />
        </FHEWrapper>
      );

      // Toggle to WETH direction
      fireEvent.click(screen.getByText('ETH → WETH'));

      const input = screen.getByPlaceholderText('WETH Amount');
      const swapButton = screen.getByText('Swap WETH → ETH 🛡️');
      
      expect(input).toBeInTheDocument();
      expect(swapButton).toBeInTheDocument();
      expect(swapButton).not.toBeDisabled();
    });
  });

  describe('State Management', () => {
    it('should handle rapid direction changes with FHE', async () => {
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            fheAvailable={true}
            ethBalance="1.0000"
            wethBalance="2.0000"
          />
        </FHEWrapper>
      );

      const directionToggle = screen.getByText('ETH → WETH');

      // Rapid toggles
      fireEvent.click(directionToggle);
      expect(screen.getByText('WETH → ETH')).toBeInTheDocument();
      expect(screen.getByText('Balance: 2.0000 WETH 🛡️')).toBeInTheDocument();

      fireEvent.click(screen.getByText('WETH → ETH'));
      expect(screen.getByText('ETH → WETH')).toBeInTheDocument();
      expect(screen.getByText('Balance: 1.0000 ETH')).toBeInTheDocument();
    });

    it('should maintain input values during direction changes', async () => {
      render(
        <FHEWrapper>
          <SwapControls 
            {...defaultProps} 
            ethAmount="1.5"
            wethAmount="2.5"
            fheAvailable={true}
          />
        </FHEWrapper>
      );

      // Initially ETH direction
      expect(screen.getByDisplayValue('1.5')).toBeInTheDocument();

      // Toggle to WETH direction
      fireEvent.click(screen.getByText('ETH → WETH'));

      expect(screen.getByDisplayValue('2.5')).toBeInTheDocument();

      // Toggle back
      fireEvent.click(screen.getByText('WETH → ETH'));

      expect(screen.getByDisplayValue('1.5')).toBeInTheDocument();
    });
  });
});