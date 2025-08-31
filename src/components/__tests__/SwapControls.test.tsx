import React from 'react';
import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { SwapControls } from '../SwapControls';
import type { SwapValidationError } from '../../types/swap';

describe('SwapControls', () => {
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
    validationErrors: {} as SwapValidationError
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('should render ETH and WETH input fields with labels', () => {
    render(<SwapControls {...defaultProps} />);
    
    expect(screen.getByLabelText('ETH Amount')).toBeInTheDocument();
    expect(screen.getByLabelText('WETH Amount')).toBeInTheDocument();
  });

  it('should display balance information below input fields', () => {
    render(<SwapControls {...defaultProps} />);
    
    expect(screen.getByText('Balance: 1.5 ETH')).toBeInTheDocument();
    expect(screen.getByText('Balance: 2.0 WETH')).toBeInTheDocument();
  });

  it('should show loading state for balances', () => {
    render(<SwapControls {...defaultProps} isLoadingBalances={true} />);
    
    expect(screen.getAllByText('Loading balance...')).toHaveLength(2);
  });

  it('should render swap buttons', () => {
    render(<SwapControls {...defaultProps} />);
    
    expect(screen.getByText('Swap ETH → WETH')).toBeInTheDocument();
    expect(screen.getByText('Swap WETH → ETH')).toBeInTheDocument();
  });

  it('should call onEthAmountChange when ETH input changes', () => {
    render(<SwapControls {...defaultProps} />);
    
    const ethInput = screen.getByLabelText('ETH Amount');
    fireEvent.change(ethInput, { target: { value: '1.5' } });
    
    expect(defaultProps.onEthAmountChange).toHaveBeenCalledWith('1.5');
  });

  it('should call onWethAmountChange when WETH input changes', () => {
    render(<SwapControls {...defaultProps} />);
    
    const wethInput = screen.getByLabelText('WETH Amount');
    fireEvent.change(wethInput, { target: { value: '2.0' } });
    
    expect(defaultProps.onWethAmountChange).toHaveBeenCalledWith('2.0');
  });

  it('should call onSwapEthToWeth when ETH swap button is clicked', () => {
    render(<SwapControls {...defaultProps} ethAmount="1.0" />);
    
    const swapButton = screen.getByText('Swap ETH → WETH');
    fireEvent.click(swapButton);
    
    expect(defaultProps.onSwapEthToWeth).toHaveBeenCalled();
  });

  it('should call onSwapWethToEth when WETH swap button is clicked', () => {
    render(<SwapControls {...defaultProps} wethAmount="1.0" />);
    
    const swapButton = screen.getByText('Swap WETH → ETH');
    fireEvent.click(swapButton);
    
    expect(defaultProps.onSwapWethToEth).toHaveBeenCalled();
  });

  it('should disable buttons when swapping', () => {
    render(<SwapControls {...defaultProps} isSwapping={true} ethAmount="1.0" wethAmount="1.0" />);
    
    expect(screen.getAllByText('Processing...')).toHaveLength(2);
  });

  it('should disable buttons when amounts are empty', () => {
    render(<SwapControls {...defaultProps} />);
    
    const ethButton = screen.getByText('Swap ETH → WETH');
    const wethButton = screen.getByText('Swap WETH → ETH');
    
    expect(ethButton).toBeDisabled();
    expect(wethButton).toBeDisabled();
  });

  it('should disable buttons when amounts are zero', () => {
    render(<SwapControls {...defaultProps} ethAmount="0" wethAmount="0" />);
    
    const ethButton = screen.getByText('Swap ETH → WETH');
    const wethButton = screen.getByText('Swap WETH → ETH');
    
    expect(ethButton).toBeDisabled();
    expect(wethButton).toBeDisabled();
  });

  it('should display validation errors', () => {
    const validationErrors = {
      eth: 'Insufficient ETH balance',
      weth: 'Insufficient WETH balance'
    };
    
    render(<SwapControls {...defaultProps} validationErrors={validationErrors} />);
    
    expect(screen.getByText('Insufficient ETH balance')).toBeInTheDocument();
    expect(screen.getByText('Insufficient WETH balance')).toBeInTheDocument();
  });

  it('should disable buttons when there are validation errors', () => {
    const validationErrors = {
      eth: 'Insufficient ETH balance',
      weth: 'Insufficient WETH balance'
    };
    
    render(<SwapControls {...defaultProps} ethAmount="1.0" wethAmount="1.0" validationErrors={validationErrors} />);
    
    const ethButton = screen.getByText('Swap ETH → WETH');
    const wethButton = screen.getByText('Swap WETH → ETH');
    
    expect(ethButton).toBeDisabled();
    expect(wethButton).toBeDisabled();
  });

  it('should apply error class to inputs with validation errors', () => {
    const validationErrors = {
      eth: 'Insufficient ETH balance',
      weth: 'Insufficient WETH balance'
    };
    
    render(<SwapControls {...defaultProps} validationErrors={validationErrors} />);
    
    const ethInput = screen.getByLabelText('ETH Amount');
    const wethInput = screen.getByLabelText('WETH Amount');
    
    expect(ethInput).toHaveClass('error');
    expect(wethInput).toHaveClass('error');
  });

  it('should disable inputs when swapping', () => {
    render(<SwapControls {...defaultProps} isSwapping={true} />);
    
    const ethInput = screen.getByLabelText('ETH Amount');
    const wethInput = screen.getByLabelText('WETH Amount');
    
    expect(ethInput).toBeDisabled();
    expect(wethInput).toBeDisabled();
  });

  it('should pass input values to parent without sanitization', () => {
    render(<SwapControls {...defaultProps} />);
    
    const ethInput = screen.getByLabelText('ETH Amount');
    fireEvent.change(ethInput, { target: { value: '1.5abc' } });
    
    // Should call with raw input value (sanitization happens in parent)
    expect(defaultProps.onEthAmountChange).toHaveBeenCalledWith('1.5abc');
  });

  // Additional comprehensive tests for SwapControls
  describe('Input validation visual indicators', () => {
    it('should show valid indicator for valid amounts', () => {
      render(<SwapControls {...defaultProps} ethAmount="1.5" wethAmount="0.5" />);
      
      const validIcons = document.querySelectorAll('.input-validation-icon.valid');
      expect(validIcons).toHaveLength(2);
    });

    it('should show error indicator for invalid amounts', () => {
      const validationErrors = {
        eth: 'Insufficient ETH balance',
        weth: 'Invalid amount'
      };
      
      render(<SwapControls {...defaultProps} validationErrors={validationErrors} />);
      
      const errorIcons = document.querySelectorAll('.input-validation-icon.error');
      expect(errorIcons).toHaveLength(2);
    });

    it('should not show indicators for empty amounts', () => {
      render(<SwapControls {...defaultProps} />);
      
      const validIcons = document.querySelectorAll('.input-validation-icon.valid');
      const errorIcons = document.querySelectorAll('.input-validation-icon.error');
      
      expect(validIcons).toHaveLength(0);
      expect(errorIcons).toHaveLength(0);
    });
  });

  describe('Button state management', () => {
    it('should disable ETH button when loading balances', () => {
      render(<SwapControls {...defaultProps} ethAmount="1.0" isLoadingBalances={true} />);
      
      const ethButton = screen.getByText('Swap ETH → WETH');
      expect(ethButton).toBeDisabled();
    });

    it('should disable WETH button when loading balances', () => {
      render(<SwapControls {...defaultProps} wethAmount="1.0" isLoadingBalances={true} />);
      
      const wethButton = screen.getByText('Swap WETH → ETH');
      expect(wethButton).toBeDisabled();
    });

    it('should enable buttons when all conditions are met', () => {
      render(<SwapControls {...defaultProps} ethAmount="1.0" wethAmount="0.5" />);
      
      const ethButton = screen.getByText('Swap ETH → WETH');
      const wethButton = screen.getByText('Swap WETH → ETH');
      
      expect(ethButton).not.toBeDisabled();
      expect(wethButton).not.toBeDisabled();
    });
  });

  describe('Real-time validation feedback', () => {
    it('should display validation errors with proper styling', () => {
      const validationErrors = {
        eth: 'Insufficient ETH balance. You have 0.5 ETH available (gas fees required).',
        weth: 'Please enter a valid amount greater than 0.'
      };
      
      render(<SwapControls {...defaultProps} validationErrors={validationErrors} />);
      
      // Check error messages are displayed
      expect(screen.getByText('Insufficient ETH balance. You have 0.5 ETH available (gas fees required).')).toBeInTheDocument();
      expect(screen.getByText('Please enter a valid amount greater than 0.')).toBeInTheDocument();
      
      // Check error styling is applied
      const errorElements = document.querySelectorAll('.validation-error-enhanced');
      expect(errorElements).toHaveLength(2);
    });

    it('should show error icons with validation messages', () => {
      const validationErrors = {
        eth: 'Insufficient balance'
      };
      
      render(<SwapControls {...defaultProps} validationErrors={validationErrors} />);
      
      const errorIcons = document.querySelectorAll('.validation-error-icon');
      expect(errorIcons).toHaveLength(1);
      expect(errorIcons[0]).toHaveTextContent('⚠');
    });
  });

  describe('Loading states', () => {
    it('should show loading spinner when swapping', () => {
      render(<SwapControls {...defaultProps} isSwapping={true} ethAmount="1.0" wethAmount="0.5" />);
      
      const loadingSpinners = document.querySelectorAll('.loading-spinner');
      expect(loadingSpinners).toHaveLength(2);
    });

    it('should show processing text when swapping', () => {
      render(<SwapControls {...defaultProps} isSwapping={true} ethAmount="1.0" wethAmount="0.5" />);
      
      expect(screen.getAllByText('Processing...')).toHaveLength(2);
    });

    it('should apply loading class to buttons when swapping', () => {
      render(<SwapControls {...defaultProps} isSwapping={true} ethAmount="1.0" wethAmount="0.5" />);
      
      const buttons = document.querySelectorAll('.button-loading');
      expect(buttons).toHaveLength(2);
    });
  });

  describe('Accessibility', () => {
    it('should have proper labels for inputs', () => {
      render(<SwapControls {...defaultProps} />);
      
      const ethInput = screen.getByLabelText('ETH Amount');
      const wethInput = screen.getByLabelText('WETH Amount');
      
      expect(ethInput).toHaveAttribute('id', 'eth-input');
      expect(wethInput).toHaveAttribute('id', 'weth-input');
    });

    it('should have proper placeholders', () => {
      render(<SwapControls {...defaultProps} />);
      
      const ethInput = screen.getByLabelText('ETH Amount');
      const wethInput = screen.getByLabelText('WETH Amount');
      
      expect(ethInput).toHaveAttribute('placeholder', '0.0');
      expect(wethInput).toHaveAttribute('placeholder', '0.0');
    });
  });

  describe('Edge cases', () => {
    it('should handle very long balance strings', () => {
      const longBalance = '123456789.123456789012345678';
      render(<SwapControls {...defaultProps} ethBalance={longBalance} wethBalance={longBalance} />);
      
      expect(screen.getByText(`Balance: ${longBalance} ETH`)).toBeInTheDocument();
      expect(screen.getByText(`Balance: ${longBalance} WETH`)).toBeInTheDocument();
    });

    it('should handle zero balances', () => {
      render(<SwapControls {...defaultProps} ethBalance="0" wethBalance="0" />);
      
      expect(screen.getByText('Balance: 0 ETH')).toBeInTheDocument();
      expect(screen.getByText('Balance: 0 WETH')).toBeInTheDocument();
    });

    it('should handle undefined validation errors gracefully', () => {
      const validationErrors = {
        eth: undefined,
        weth: undefined
      };
      
      render(<SwapControls {...defaultProps} validationErrors={validationErrors} />);
      
      // Should not show any error messages
      const errorElements = document.querySelectorAll('.validation-error-enhanced');
      expect(errorElements).toHaveLength(0);
    });
  });
});