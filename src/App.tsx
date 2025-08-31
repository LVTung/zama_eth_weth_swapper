import { useState, useEffect, useCallback } from 'react';
import { ToastContainer, toast } from 'react-toastify';
import 'react-toastify/dist/ReactToastify.css';
import './App.css'
import { useWallet } from './hooks/useWallet';
import { useSwap } from './hooks/useSwap';
import { SwapControls } from './components/SwapControls';
import { BalanceDisplay } from './components/BalanceDisplay';
import { FHEPerformanceDashboard } from './components/FHEPerformanceDashboard';
import { validateInputRealTime } from './utils/validation';
import { FHEProvider } from './providers/FHEProvider';
import { FHEPerformanceMonitor } from './utils/fheCache';

// Inner App component that uses FHE context
function AppContent() {
  const [ethAmount, setEthAmount] = useState('');
  const [wethAmount, setWethAmount] = useState('');
  const [validationErrors, setValidationErrors] = useState<{eth?: string; weth?: string}>({});
  const [wasConnected, setWasConnected] = useState(false);
  const [showPerformanceDashboard, setShowPerformanceDashboard] = useState(false);
  
  const {
    publicClient,
    walletClient,
    isConnected,
    walletAddress,
    isLoading: isWalletLoading,
    connect,
    disconnect
  } = useWallet(undefined);

  const {
    ethBalance,
    wethBalance,
    encryptedWethBalance,
    isSwapping,
    swapEthToWeth,
    swapWethToEth,
    error: swapError,
    transactionStatus,
    validateBalance,
    isLoadingBalances,
  } = useSwap(publicClient, walletClient, walletAddress);

  // Enhanced error handling with detailed messages
  useEffect(() => {
    if (swapError) {
      // Extract main error message and details
      const errorLines = swapError.split('\n');
      const mainMessage = errorLines[0];
      const details = errorLines.slice(1).join(' ').trim();
      
      toast.error(
        <div>
          <div style={{ fontWeight: 'bold', marginBottom: '4px' }}>{mainMessage}</div>
          {details && <div style={{ fontSize: '0.9em', opacity: 0.9 }}>{details}</div>}
        </div>,
        {
          position: "top-right",
          autoClose: 8000,
          hideProgressBar: false,
          closeOnClick: true,
          pauseOnHover: true,
          draggable: true,
          progress: undefined,
        }
      );
    }
  }, [swapError]);

  // Enhanced success messages with transaction details
  useEffect(() => {
    if (transactionStatus === 'success') {
      const swapDirection = ethAmount ? 'ETH → WETH' : 'WETH → ETH';
      const amount = ethAmount || wethAmount;
      
      toast.success(
        <div>
          <div style={{ fontWeight: 'bold' }}>Swap Completed Successfully!</div>
          <div style={{ fontSize: '0.9em', marginTop: '4px' }}>
            {amount} {swapDirection}
          </div>
        </div>,
        {
          position: "top-right",
          autoClose: 5000,
          hideProgressBar: false,
          closeOnClick: true,
          pauseOnHover: true,
          draggable: true,
          progress: undefined,
        }
      );
    }
  }, [transactionStatus, ethAmount, wethAmount]);

  // Handle wallet disconnection scenarios with proper cleanup
  useEffect(() => {
    if (wasConnected && !isConnected) {
      // Wallet was disconnected
      setEthAmount('');
      setWethAmount('');
      setValidationErrors({});
      
      toast.info('Wallet disconnected. Please reconnect to continue using the swap interface.', {
        position: "top-right",
        autoClose: 4000,
        hideProgressBar: false,
        closeOnClick: true,
        pauseOnHover: true,
        draggable: true,
        progress: undefined,
      });
    }
    
    setWasConnected(isConnected);
  }, [isConnected, wasConnected]);

  // Initialize FHE performance monitoring
  useEffect(() => {
    if (isConnected) {
      const monitor = FHEPerformanceMonitor.getInstance();
      monitor.startMonitoring();
    }
  }, [isConnected]);

  // Real-time input validation with user feedback (now async for FHE)
  const handleEthAmountChange = useCallback((amount: string) => {
    setEthAmount(amount);
    
    if (amount && ethBalance) {
      const validation = validateInputRealTime(amount, ethBalance, 'ETH');
      setValidationErrors(prev => ({
        ...prev,
        eth: validation.error
      }));
    } else {
      setValidationErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors.eth;
        return newErrors;
      });
    }
  }, [ethBalance]);

  const handleWethAmountChange = useCallback((amount: string) => {
    setWethAmount(amount);
    
    if (amount && wethBalance) {
      const validation = validateInputRealTime(amount, wethBalance, 'WETH');
      setValidationErrors(prev => ({
        ...prev,
        weth: validation.error
      }));
    } else {
      setValidationErrors(prev => {
        const newErrors = { ...prev };
        delete newErrors.weth;
        return newErrors;
      });
    }
  }, [wethBalance]);

  // Enhanced swap functions with FHE support
  const handleSwapEthToWeth = async () => {
    if (!ethAmount) {
      toast.error('Please enter an ETH amount to swap', {
        position: "top-right",
        autoClose: 3000,
      });
      return;
    }

    if (validationErrors.eth && !validationErrors.eth.includes('proceed')) {
      toast.error(validationErrors.eth, {
        position: "top-right",
        autoClose: 4000,
      });
      return;
    }

    const isValid = await validateBalance(ethAmount, 'eth');
    if (isValid) {
      const success = await swapEthToWeth(ethAmount);
      if (success) {
        setEthAmount('');
        setValidationErrors(prev => {
          const newErrors = { ...prev };
          delete newErrors.eth;
          return newErrors;
        });
      }
    }
  };

  const handleSwapWethToEth = async () => {
    if (!wethAmount) {
      toast.error('Please enter a WETH amount to swap', {
        position: "top-right",
        autoClose: 3000,
      });
      return;
    }

    if (validationErrors.weth && !validationErrors.weth.includes('proceed')) {
      toast.error(validationErrors.weth, {
        position: "top-right",
        autoClose: 4000,
      });
      return;
    }

    const isValid = await validateBalance(wethAmount, 'weth');
    if (isValid) {
      const success = await swapWethToEth(wethAmount);
      if (success) {
        setWethAmount('');
        setValidationErrors(prev => {
          const newErrors = { ...prev };
          delete newErrors.weth;
          return newErrors;
        });
      }
    }
  };

  return (
      <div className="app-container">
        <header className="app-header">
          <div className="wallet-status">
            {isWalletLoading ? (
              <button disabled>Connecting...</button>
            ) : !isConnected ? (
              <button onClick={connect}>Connect Wallet</button>
            ) : (
              <>
                <span className="wallet-address">
                  Connected: {walletAddress?.slice(0, 6)}...{walletAddress?.slice(-4)}
                </span>
                <button onClick={disconnect} className="disconnect-btn">
                  Disconnect
                </button>
              </>
            )}
          </div>
        </header>

        <main className="app-main">
          {isConnected ? (
            <div className="card">
              {isSwapping && (
                <div className="global-loading">
                  <div className="loading-content">
                    <div className="loading-spinner-large"></div>
                    <div className="loading-text">
                      <div className="loading-title">Processing Swap...</div>
                      <div className="loading-subtitle">
                        {transactionStatus === 'pending' ? 'Waiting for confirmation' : 'Preparing transaction'}
                      </div>
                    </div>
                  </div>
                </div>
              )}
              <BalanceDisplay
                ethBalance={ethBalance}
                wethBalance={wethBalance}
                isLoading={isLoadingBalances}
                error={swapError && swapError.includes('balance') ? swapError : undefined}
              />
              <SwapControls
                ethAmount={ethAmount}
                wethAmount={wethAmount}
                onEthAmountChange={handleEthAmountChange}
                onWethAmountChange={handleWethAmountChange}
                onSwapEthToWeth={handleSwapEthToWeth}
                onSwapWethToEth={handleSwapWethToEth}
                isSwapping={isSwapping}
                ethBalance={ethBalance}
                wethBalance={wethBalance}
                isLoadingBalances={isLoadingBalances}
                validationErrors={validationErrors}
                encryptedWethBalance={encryptedWethBalance}
              />
            </div>
          ) : (
            <div className="connect-prompt">
              <div className="connect-message">
                <h2>Connect Your Wallet</h2>
                <p>Please connect your wallet to access the ETH/WETH swap interface</p>
                <div className="connect-features">
                  <div className="feature-item">✓ Swap ETH ↔ WETH</div>
                  <div className="feature-item">✓ Real-time balance updates</div>
                  <div className="feature-item">✓ Secure transactions</div>
                  <div className="feature-item">✓ FHE Privacy Protection</div>
                </div>
              </div>
            </div>
          )}
        </main>
        <ToastContainer 
          position="top-right"
          autoClose={5000}
          hideProgressBar={false}
          newestOnTop={false}
          closeOnClick
          rtl={false}
          pauseOnFocusLoss
          draggable
          pauseOnHover
          theme="light"
          toastClassName="custom-toast"
        />

        <footer className="app-footer">
          <p>ETH/WETH Swap Interface with FHE Privacy</p>
          {isConnected && (
            <button 
              className="performance-toggle"
              onClick={() => setShowPerformanceDashboard(!showPerformanceDashboard)}
              title="Toggle FHE Performance Dashboard"
            >
              📊 Performance
            </button>
          )}
        </footer>

        {/* FHE Performance Dashboard */}
        <FHEPerformanceDashboard
          isVisible={showPerformanceDashboard}
          onClose={() => setShowPerformanceDashboard(false)}
        />
      </div>
  );
}

// Main App component with FHE Provider wrapper
function App() {
  return (
    <FHEProvider>
      <AppContent />
    </FHEProvider>
  );
}

export default App;
