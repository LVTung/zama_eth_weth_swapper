import { useState, type FC } from 'react';
import type { SwapValidationError } from '../types/swap';
import './SwapControls.css';

interface SwapControlsProps {
  ethAmount: string;
  wethAmount: string;
  onEthAmountChange: (amount: string) => void;
  onWethAmountChange: (amount: string) => void;
  onSwapEthToWeth: () => void;
  onSwapWethToEth: () => void;
  isSwapping: boolean;
  ethBalance: string;
  wethBalance: string;
  isLoadingBalances: boolean;
  validationErrors: SwapValidationError;
  encryptedWethBalance: string | null;
}

export const SwapControls: FC<SwapControlsProps> = ({
  ethAmount,
  wethAmount,
  onEthAmountChange,
  onWethAmountChange,
  onSwapEthToWeth,
  onSwapWethToEth,
  isSwapping,
  ethBalance,
  wethBalance,
  isLoadingBalances,
  validationErrors
}) => {
  const [swapDirection, setSwapDirection] = useState<'eth-to-weth' | 'weth-to-eth'>('eth-to-weth');
  const [isValidating, setIsValidating] = useState(false);

  const toggleSwapDirection = () => {
    setSwapDirection(prevDirection =>
      prevDirection === 'eth-to-weth' ? 'weth-to-eth' : 'eth-to-weth'
    );
  };
  // Handle ETH input change with real-time validation
  const handleEthInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    onEthAmountChange(value);
  };

  // Handle WETH input change with real-time validation
  const handleWethInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const value = e.target.value;
    onWethAmountChange(value);
  };

  // Enhanced swap handlers with FHE support
  const handleSwapEthToWeth = async () => {
    setIsValidating(true);
    try {
      await onSwapEthToWeth();
    } finally {
      setIsValidating(false);
    }
  };

  const handleSwapWethToEth = async () => {
    setIsValidating(true);
    try {
      await onSwapWethToEth();
    } finally {
      setIsValidating(false);
    }
  };

  // Get input validation state for visual indicators
  const getInputValidationState = (amount: string, error?: string) => {
    if (error) return 'error';
    if (!amount) return 'default';
    return 'valid';
  };

  // Get balance display
  const getBalanceDisplay = (tokenType: 'eth' | 'weth') => {
    if (tokenType === 'eth') {
      return `${ethBalance} ETH`;
    }
    return `${wethBalance} WETH`;
  };

  // Check if ETH swap button should be disabled
  const isEthSwapDisabled = isSwapping || 
    isValidating ||
    !ethAmount || 
    ethAmount === '0' || 
    !!validationErrors.eth ||
    isLoadingBalances;

  // Check if WETH swap button should be disabled
  const isWethSwapDisabled = isSwapping || 
    isValidating ||
    !wethAmount || 
    wethAmount === '0' || 
    !!validationErrors.weth ||
    isLoadingBalances;

  return (
    <div className="swap-controls">
      <div className="input-section">
        <div className="input-group">
          <span className="swap-direction-label" onClick={toggleSwapDirection}>
            {swapDirection === 'eth-to-weth' ? 'ETH → WETH' : 'WETH → ETH'}
          </span>
          <input
            id="amount-input"
            type="text"
            value={swapDirection === 'eth-to-weth' ? ethAmount : wethAmount}
            onChange={
              swapDirection === 'eth-to-weth'
                ? handleEthInputChange
                : handleWethInputChange
            }
            placeholder={swapDirection === 'eth-to-weth' ? 'ETH Amount' : 'WETH Amount'}
            className={`amount-input ${getInputValidationState(
              swapDirection === 'eth-to-weth' ? ethAmount : wethAmount,
              swapDirection === 'eth-to-weth'
                ? validationErrors.eth
                : validationErrors.weth,
            )}`}
            disabled={isSwapping}
          />
          {getInputValidationState(
            swapDirection === 'eth-to-weth' ? ethAmount : wethAmount,
            swapDirection === 'eth-to-weth'
              ? validationErrors.eth
              : validationErrors.weth,
          ) === 'valid' && <div className="input-validation-icon valid">✓</div>}
          {getInputValidationState(
            swapDirection === 'eth-to-weth' ? ethAmount : wethAmount,
            swapDirection === 'eth-to-weth'
              ? validationErrors.eth
              : validationErrors.weth
          ) === 'error' && <div className="input-validation-icon error">⚠</div>}
        </div>

        {/* Balance Display */}
        <div className="balance-display">
          {isLoadingBalances ? (
            <span className="balance-loading">Loading balance...</span>
          ) : (
            <span className="balance-text">
              Balance: {getBalanceDisplay(swapDirection === 'eth-to-weth' ? 'eth' : 'weth')}
            </span>
          )}
        </div>

        {/* Validation Error */}
        {(swapDirection === 'eth-to-weth'
          ? validationErrors.eth
          : validationErrors.weth) && (
          <div className="validation-error">
            <span className="validation-error-icon">⚠</span>
            <span className="validation-error-text">
              {swapDirection === 'eth-to-weth'
                ? validationErrors.eth
                : validationErrors.weth}
            </span>
          </div>
        )}

        {/* Swap Button */}
        <button
          onClick={
            swapDirection === 'eth-to-weth' ? handleSwapEthToWeth : handleSwapWethToEth
          }
          disabled={
            swapDirection === 'eth-to-weth' ? isEthSwapDisabled : isWethSwapDisabled
          }
          className={`swap-button ${
            swapDirection === 'eth-to-weth' ? 'eth-to-weth' : 'weth-to-eth'
          } ${isSwapping || isValidating ? 'button-loading' : ''}`}
        >
          {isSwapping || isValidating ? (
            <>
              <span className="loading-spinner" />
              {isValidating ? 'Validating...' : 'Processing...'}
            </>
          ) : (
            <>
              {swapDirection === 'eth-to-weth'
                ? 'Swap ETH → WETH'
                : 'Swap WETH → ETH'}
            </>
          )}
        </button>
      </div>
    </div>
  );
};