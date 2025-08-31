import React from 'react';
import { render, screen } from '@testing-library/react';
import { describe, it, expect } from 'vitest';
import { BalanceDisplay } from '../BalanceDisplay';

describe('BalanceDisplay', () => {
  const defaultProps = {
    ethBalance: '1.5000',
    wethBalance: '2.3456',
    isLoading: false,
  };

  it('renders balance display with title', () => {
    render(<BalanceDisplay {...defaultProps} />);
    
    expect(screen.getByText('Current Balances')).toBeInTheDocument();
  });

  it('displays ETH and WETH balance cards', () => {
    render(<BalanceDisplay {...defaultProps} />);
    
    // Check ETH card
    expect(screen.getByText('ETH')).toBeInTheDocument();
    expect(screen.getByText('Ethereum')).toBeInTheDocument();
    expect(screen.getByText('1.5000')).toBeInTheDocument();
    
    // Check WETH card
    expect(screen.getByText('WETH')).toBeInTheDocument();
    expect(screen.getByText('Wrapped Ethereum')).toBeInTheDocument();
    expect(screen.getByText('2.3456')).toBeInTheDocument();
  });

  it('shows loading indicators when isLoading is true', () => {
    render(<BalanceDisplay {...defaultProps} isLoading={true} />);
    
    const loadingTexts = screen.getAllByText('Loading...');
    const loadingSpinners = document.querySelectorAll('.loading-spinner');
    
    expect(loadingTexts).toHaveLength(2); // One for each balance card
    expect(loadingSpinners).toHaveLength(2);
  });

  it('displays error state with fallback values when error is provided', () => {
    const errorMessage = 'Failed to fetch balances';
    render(<BalanceDisplay {...defaultProps} error={errorMessage} />);
    
    // Should show fallback "0.0000" values
    const errorValues = screen.getAllByText('0.0000');
    expect(errorValues).toHaveLength(2);
    
    // Should show error message
    expect(screen.getByText('Unable to fetch balances. Displaying fallback values.')).toBeInTheDocument();
    expect(screen.getByText('⚠️')).toBeInTheDocument();
  });

  it('displays error values with title attribute containing error message', () => {
    const errorMessage = 'Network connection failed';
    render(<BalanceDisplay {...defaultProps} error={errorMessage} />);
    
    const errorElements = screen.getAllByTitle(errorMessage);
    expect(errorElements).toHaveLength(2); // One for each balance card
  });

  it('applies correct CSS classes to balance cards', () => {
    render(<BalanceDisplay {...defaultProps} />);
    
    const ethCard = screen.getByText('ETH').closest('.balance-card');
    const wethCard = screen.getByText('WETH').closest('.balance-card');
    
    expect(ethCard).toHaveClass('eth-card');
    expect(wethCard).toHaveClass('weth-card');
  });

  it('handles zero balances correctly', () => {
    render(<BalanceDisplay {...defaultProps} ethBalance="0.0000" wethBalance="0.0000" />);
    
    const zeroBalances = screen.getAllByText('0.0000');
    expect(zeroBalances).toHaveLength(2);
  });

  it('handles large balance numbers correctly', () => {
    render(<BalanceDisplay {...defaultProps} ethBalance="1234.567890123456" wethBalance="9876.543210987654" />);
    
    expect(screen.getByText('1234.567890123456')).toBeInTheDocument();
    expect(screen.getByText('9876.543210987654')).toBeInTheDocument();
  });

  it('does not show error message when no error is provided', () => {
    render(<BalanceDisplay {...defaultProps} />);
    
    expect(screen.queryByText('Unable to fetch balances. Displaying fallback values.')).not.toBeInTheDocument();
    expect(screen.queryByText('⚠️')).not.toBeInTheDocument();
  });

  it('shows loading state even when error is present', () => {
    render(<BalanceDisplay {...defaultProps} isLoading={true} error="Some error" />);
    
    // Loading should take precedence over error state in the balance cards
    const loadingTexts = screen.getAllByText('Loading...');
    expect(loadingTexts).toHaveLength(2);
    
    // But error message should still be shown
    expect(screen.getByText('Unable to fetch balances. Displaying fallback values.')).toBeInTheDocument();
  });

  // Additional comprehensive tests for BalanceDisplay
  describe('Loading state behavior', () => {
    it('should show loading spinners with proper CSS classes', () => {
      render(<BalanceDisplay {...defaultProps} isLoading={true} />);
      
      const loadingSpinners = document.querySelectorAll('.loading-spinner');
      expect(loadingSpinners).toHaveLength(2);
    });

    it('should show loading text alongside spinners', () => {
      render(<BalanceDisplay {...defaultProps} isLoading={true} />);
      
      const loadingElements = document.querySelectorAll('.balance-loading');
      expect(loadingElements).toHaveLength(2);
    });

    it('should not show balance values when loading', () => {
      render(<BalanceDisplay {...defaultProps} isLoading={true} />);
      
      expect(screen.queryByText(defaultProps.ethBalance)).not.toBeInTheDocument();
      expect(screen.queryByText(defaultProps.wethBalance)).not.toBeInTheDocument();
    });
  });

  describe('Error state behavior', () => {
    it('should show error icon in error message', () => {
      render(<BalanceDisplay {...defaultProps} error="Network error" />);
      
      expect(screen.getByText('⚠️')).toBeInTheDocument();
    });

    it('should apply error CSS class to balance values', () => {
      render(<BalanceDisplay {...defaultProps} error="Network error" />);
      
      const errorElements = document.querySelectorAll('.balance-error');
      expect(errorElements).toHaveLength(2);
    });

    it('should show error message container', () => {
      render(<BalanceDisplay {...defaultProps} error="Network error" />);
      
      const errorContainer = document.querySelector('.balance-error-message');
      expect(errorContainer).toBeInTheDocument();
    });

    it('should handle different error message types', () => {
      const errorMessages = [
        'Network connection failed',
        'Contract not found',
        'RPC endpoint unavailable',
        'Timeout error'
      ];

      errorMessages.forEach(errorMessage => {
        const { rerender } = render(<BalanceDisplay {...defaultProps} error={errorMessage} />);
        
        expect(screen.getByText('Unable to fetch balances. Displaying fallback values.')).toBeInTheDocument();
        
        rerender(<BalanceDisplay {...defaultProps} />);
      });
    });
  });

  describe('Balance formatting', () => {
    it('should handle scientific notation balances', () => {
      render(<BalanceDisplay {...defaultProps} ethBalance="1e-18" wethBalance="1e18" />);
      
      expect(screen.getByText('1e-18')).toBeInTheDocument();
      expect(screen.getByText('1e18')).toBeInTheDocument();
    });

    it('should handle balances with many decimal places', () => {
      const preciseBalance = '0.123456789012345678';
      render(<BalanceDisplay {...defaultProps} ethBalance={preciseBalance} wethBalance={preciseBalance} />);
      
      expect(screen.getAllByText(preciseBalance)).toHaveLength(2);
    });

    it('should handle integer balances', () => {
      render(<BalanceDisplay {...defaultProps} ethBalance="100" wethBalance="200" />);
      
      expect(screen.getByText('100')).toBeInTheDocument();
      expect(screen.getByText('200')).toBeInTheDocument();
    });

    it('should handle empty string balances', () => {
      render(<BalanceDisplay {...defaultProps} ethBalance="" wethBalance="" />);
      
      // Empty strings should be displayed as balance values
      const balanceValues = document.querySelectorAll('.balance-value');
      expect(balanceValues).toHaveLength(2);
      expect(balanceValues[0]).toHaveTextContent('');
      expect(balanceValues[1]).toHaveTextContent('');
    });
  });

  describe('Component structure', () => {
    it('should have proper container structure', () => {
      render(<BalanceDisplay {...defaultProps} />);
      
      const container = document.querySelector('.balance-display-container');
      expect(container).toBeInTheDocument();
    });

    it('should have balance grid layout', () => {
      render(<BalanceDisplay {...defaultProps} />);
      
      const grid = document.querySelector('.balance-grid');
      expect(grid).toBeInTheDocument();
    });

    it('should have proper card structure for each token', () => {
      render(<BalanceDisplay {...defaultProps} />);
      
      const ethCard = document.querySelector('.balance-card.eth-card');
      const wethCard = document.querySelector('.balance-card.weth-card');
      
      expect(ethCard).toBeInTheDocument();
      expect(wethCard).toBeInTheDocument();
    });

    it('should have proper header structure in cards', () => {
      render(<BalanceDisplay {...defaultProps} />);
      
      const headers = document.querySelectorAll('.balance-header');
      expect(headers).toHaveLength(2);
    });

    it('should have proper amount structure in cards', () => {
      render(<BalanceDisplay {...defaultProps} />);
      
      const amounts = document.querySelectorAll('.balance-amount');
      expect(amounts).toHaveLength(2);
    });
  });

  describe('Token labels and names', () => {
    it('should display correct token names', () => {
      render(<BalanceDisplay {...defaultProps} />);
      
      expect(screen.getByText('ETH')).toBeInTheDocument();
      expect(screen.getByText('WETH')).toBeInTheDocument();
    });

    it('should display correct token labels', () => {
      render(<BalanceDisplay {...defaultProps} />);
      
      expect(screen.getByText('Ethereum')).toBeInTheDocument();
      expect(screen.getByText('Wrapped Ethereum')).toBeInTheDocument();
    });

    it('should have proper CSS classes for token names', () => {
      render(<BalanceDisplay {...defaultProps} />);
      
      const tokenNames = document.querySelectorAll('.balance-token-name');
      expect(tokenNames).toHaveLength(2);
      expect(tokenNames[0]).toHaveTextContent('ETH');
      expect(tokenNames[1]).toHaveTextContent('WETH');
    });

    it('should have proper CSS classes for token labels', () => {
      render(<BalanceDisplay {...defaultProps} />);
      
      const tokenLabels = document.querySelectorAll('.balance-token-label');
      expect(tokenLabels).toHaveLength(2);
      expect(tokenLabels[0]).toHaveTextContent('Ethereum');
      expect(tokenLabels[1]).toHaveTextContent('Wrapped Ethereum');
    });
  });

  describe('Accessibility and semantics', () => {
    it('should have proper heading structure', () => {
      render(<BalanceDisplay {...defaultProps} />);
      
      const heading = screen.getByRole('heading', { level: 3 });
      expect(heading).toHaveTextContent('Current Balances');
    });

    it('should provide title attributes for error states', () => {
      const errorMessage = 'Custom error message';
      render(<BalanceDisplay {...defaultProps} error={errorMessage} />);
      
      const errorElements = screen.getAllByTitle(errorMessage);
      expect(errorElements).toHaveLength(2);
    });
  });

  describe('State transitions', () => {
    it('should transition from loading to loaded state', () => {
      const { rerender } = render(<BalanceDisplay {...defaultProps} isLoading={true} />);
      
      expect(screen.getAllByText('Loading...')).toHaveLength(2);
      
      rerender(<BalanceDisplay {...defaultProps} isLoading={false} />);
      
      expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
      expect(screen.getByText(defaultProps.ethBalance)).toBeInTheDocument();
      expect(screen.getByText(defaultProps.wethBalance)).toBeInTheDocument();
    });

    it('should transition from error to normal state', () => {
      const { rerender } = render(<BalanceDisplay {...defaultProps} error="Network error" />);
      
      expect(screen.getAllByText('0.0000')).toHaveLength(2);
      expect(screen.getByText('Unable to fetch balances. Displaying fallback values.')).toBeInTheDocument();
      
      rerender(<BalanceDisplay {...defaultProps} />);
      
      expect(screen.queryByText('0.0000')).not.toBeInTheDocument();
      expect(screen.queryByText('Unable to fetch balances. Displaying fallback values.')).not.toBeInTheDocument();
      expect(screen.getByText(defaultProps.ethBalance)).toBeInTheDocument();
      expect(screen.getByText(defaultProps.wethBalance)).toBeInTheDocument();
    });
  });
});