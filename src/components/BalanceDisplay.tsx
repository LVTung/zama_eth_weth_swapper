import type { FC } from 'react';
import './BalanceDisplay.css';

interface BalanceDisplayProps {
  ethBalance: string;
  wethBalance: string;
  isLoading: boolean;
  error?: string;
}

/**
 * BalanceDisplay component shows current ETH and WETH balances with FHE support
 * Requirements: 3.2, 2.1
 */
export const BalanceDisplay: FC<BalanceDisplayProps> = ({
  ethBalance,
  wethBalance,
  isLoading,
  error
}) => {
  return (
    <div className="balance-display-container">
      <h3 className="balance-title">Current Balances</h3>
      
      <div className="balance-grid">
        {/* ETH Balance Card */}
        <div className="balance-card eth-card">
          <div className="balance-header">
            <span className="balance-token-name">ETH</span>
            <span className="balance-token-label">Ethereum</span>
          </div>
          
          <div className="balance-amount">
            {isLoading ? (
              <div className="balance-loading">
                <span className="loading-spinner" />
                <span className="loading-text">Loading...</span>
              </div>
            ) : error ? (
              <span className="balance-error" title={error}>
                0.0000
              </span>
            ) : (
              <span className="balance-value">
                {ethBalance}
              </span>
            )}
          </div>
        </div>

        {/* WETH Balance Card */}
        <div className="balance-card weth-card">
          <div className="balance-header">
            <span className="balance-token-name">WETH</span>
            <span className="balance-token-label">Wrapped Ethereum</span>
          </div>
          
          <div className="balance-amount">
            {isLoading ? (
              <div className="balance-loading">
                <span className="loading-spinner" />
                <span className="loading-text">Loading...</span>
              </div>
            ) : error ? (
              <span className="balance-error" title={error}>
                0.0000
              </span>
            ) : (
              <span className="balance-value">
                {wethBalance}
              </span>
            )}
          </div>
        </div>
      </div>

      {/* Error Message Display */}
      {error && (
        <div className="balance-error-message">
          <span className="error-icon">⚠️</span>
          <span className="error-text">
            Unable to fetch balances. Please try refreshing.
          </span>
        </div>
      )}
    </div>
  );
};