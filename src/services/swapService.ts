// Swap transaction services for ETH/WETH conversions
import { 
  createPublicClient, 
  http, 
  parseEther, 
  formatEther,
  type WalletClient,
  type PublicClient,
  type Hash
} from 'viem';
import { sepolia } from 'viem/chains';
import { WETH_ABI, WETH_ADDRESS } from '../contracts/WETH';
import { fetchETHBalance, fetchWETHBalance, hasSufficientBalance, parseAmount } from './balanceService';
import type { SwapTransaction, TransactionStatus } from '../types/swap';
import type { FhevmInstance } from '@zama-fhe/relayer-sdk/bundle';

// Transaction result interface
export interface SwapResult {
  success: boolean;
  txHash?: Hash;
  error?: string;
  transaction?: SwapTransaction;
}

// Gas estimation interface
export interface GasEstimate {
  gasLimit: bigint;
  gasPrice: bigint;
  estimatedCost: bigint;
}

/**
 * Validate transaction parameters for ETH to WETH swap
 * @param amount - Amount string from user input
 * @param userAddress - User's wallet address
 * @returns Validation result with parsed amount or error
 */
export const validateETHToWETHParams = async (
  amount: string,
  userAddress: `0x${string}`,
  publicClient?: PublicClient
): Promise<{ isValid: boolean; error?: string; parsedAmount?: bigint }> => {
  try {
    // Parse and validate amount
    const parsedAmount = parseAmount(amount);
    if (!parsedAmount || parsedAmount <= 0n) {
      return {
        isValid: false,
        error: 'Please enter a valid amount greater than 0'
      };
    }

    // Check ETH balance
    const ethBalance = await fetchETHBalance(userAddress, publicClient);
    if (ethBalance === null) {
      return {
        isValid: false,
        error: 'Unable to fetch ETH balance. Please try again.'
      };
    }

    // Validate sufficient balance (including gas buffer)
    const gasBuffer = parseEther('0.001'); // Reserve for gas fees
    const totalRequired = parsedAmount + gasBuffer;
    
    if (!hasSufficientBalance(ethBalance, totalRequired)) {
      const formattedBalance = formatEther(ethBalance);
      const formattedRequired = formatEther(parsedAmount);
      return {
        isValid: false,
        error: `Insufficient ETH balance. You have ${formattedBalance} ETH but need ${formattedRequired} ETH plus gas fees.`
      };
    }

    return {
      isValid: true,
      parsedAmount
    };
  } catch (error) {
    console.error('Error validating ETH to WETH parameters:', error);
    return {
      isValid: false,
      error: 'Validation failed. Please try again.'
    };
  }
};

/**
 * Estimate gas for ETH to WETH deposit transaction
 * @param amount - Amount in wei to deposit
 * @param userAddress - User's wallet address
 * @param publicClient - Public client for gas estimation
 * @returns Gas estimation details
 */
export const estimateETHToWETHGas = async (
  amount: bigint,
  userAddress: `0x${string}`,
  publicClient: PublicClient
): Promise<GasEstimate> => {
  try {
    // Estimate gas for deposit transaction
    const gasLimit = await publicClient.estimateContractGas({
      address: WETH_ADDRESS,
      abi: WETH_ABI,
      functionName: 'deposit',
      args: [],
      value: amount,
      account: userAddress,
    });

    // Get current gas price
    const gasPrice = await publicClient.getGasPrice();

    // Add 20% buffer to gas limit for safety
    const bufferedGasLimit = (gasLimit * 120n) / 100n;
    const estimatedCost = bufferedGasLimit * gasPrice;

    return {
      gasLimit: bufferedGasLimit,
      gasPrice,
      estimatedCost
    };
  } catch (error) {
    console.error('Error estimating gas for ETH to WETH swap:', error);
    // Return fallback gas estimates
    return {
      gasLimit: 5000000n, // Conservative fallback
      gasPrice: parseEther('0.000000020'), // 20 gwei fallback
      estimatedCost: parseEther('0.001') // 0.001 ETH fallback
    };
  }
};

/**
 * Execute ETH to WETH swap transaction
 * @param amount - Amount string from user input
 * @param userAddress - User's wallet address
 * @param walletClient - Wallet client for transaction signing
 * @param publicClient - Public client for gas estimation and status tracking
 * @returns Swap result with transaction hash or error
 */
export const swapETHToWETH = async (
  amount: string,
  userAddress: `0x${string}`,
  walletClient: WalletClient,
  publicClient?: PublicClient
): Promise<SwapResult> => {
  try {
    // Create public client if not provided
    const client = publicClient || createPublicClient({
      chain: sepolia,
      transport: http(),
    });

    // Validate transaction parameters
    const validation = await validateETHToWETHParams(amount, userAddress, client);
    if (!validation.isValid || !validation.parsedAmount) {
      return {
        success: false,
        error: validation.error || 'Invalid transaction parameters'
      };
    }

    const parsedAmount = validation.parsedAmount;
    console.log('parsedAmount:', parsedAmount);

    // Estimate gas
    const gasEstimate = await estimateETHToWETHGas(parsedAmount, userAddress, client);

    // Execute deposit transaction
    const txHash = await walletClient.writeContract({
      address: WETH_ADDRESS,
      abi: WETH_ABI,
      functionName: 'deposit',
      args: [],
      value: parsedAmount,
      gas: gasEstimate.gasLimit,
      gasPrice: gasEstimate.gasPrice,
      account: userAddress,
      chain: null,
    });

    // Create transaction object
    const transaction: SwapTransaction = {
      type: 'eth-to-weth',
      amount: parsedAmount,
      txHash,
      status: 'pending'
    };

    return {
      success: true,
      txHash,
      transaction
    };
  } catch (error: any) {
    console.error('Error executing ETH to WETH swap:', error);
    
    // Handle specific error types
    let errorMessage = 'Transaction failed. Please try again.';
    
    if (error?.message?.includes('User rejected')) {
      errorMessage = 'Transaction was rejected by user.';
    } else if (error?.message?.includes('insufficient funds')) {
      errorMessage = 'Insufficient funds for transaction and gas fees.';
    } else if (error?.message?.includes('gas')) {
      errorMessage = 'Gas estimation failed. Please try again.';
    }

    return {
      success: false,
      error: errorMessage
    };
  }
};

/**
 * Track transaction status until confirmation
 * @param txHash - Transaction hash to track
 * @param publicClient - Public client for status checking
 * @param onStatusUpdate - Callback for status updates
 * @returns Final transaction status
 */
export const trackTransactionStatus = async (
  txHash: Hash,
  publicClient: PublicClient,
  onStatusUpdate?: (status: TransactionStatus) => void
): Promise<'confirmed' | 'failed'> => {
  try {
    onStatusUpdate?.('pending');

    // Wait for transaction receipt
    const receipt = await publicClient.waitForTransactionReceipt({
      hash: txHash,
      timeout: 60000, // 60 second timeout
    });

    const finalStatus = receipt.status === 'success' ? 'confirmed' : 'failed';
    onStatusUpdate?.(finalStatus === 'confirmed' ? 'success' : 'error');
    
    return finalStatus;
  } catch (error) {
    console.error('Error tracking transaction status:', error);
    onStatusUpdate?.('error');
    return 'failed';
  }
};/**
 * 
Validate transaction parameters for WETH to ETH swap
 * @param amount - Amount string from user input
 * @param userAddress - User's wallet address
 * @returns Validation result with parsed amount or error
 */
export const validateWETHToETHParams = async (
  amount: string,
  userAddress: `0x${string}`,
  fheInstance: FhevmInstance,
  publicClient: PublicClient,
  walletClient: WalletClient,
): Promise<{ isValid: boolean; error?: string; parsedAmount?: bigint }> => {
  try {
    // Parse and validate amount
    const parsedAmount = parseAmount(amount);
    if (!parsedAmount || parsedAmount <= 0n) {
      return {
        isValid: false,
        error: 'Please enter a valid amount greater than 0'
      };
    }

    // Check WETH balance (using FHE-enabled function)
    const wethBalanceResult = await fetchWETHBalance(userAddress, fheInstance, publicClient, walletClient);
    if (!wethBalanceResult.decrypted) {
      return {
        isValid: false,
        error: 'Unable to fetch WETH balance. Please try again.'
      };
    }

    // Validate sufficient WETH balance
    if (!hasSufficientBalance(wethBalanceResult.decrypted, parsedAmount)) {
      const formattedBalance = formatEther(wethBalanceResult.decrypted);
      const formattedRequired = formatEther(parsedAmount);
      return {
        isValid: false,
        error: `Insufficient WETH balance. You have ${formattedBalance} WETH but need ${formattedRequired} WETH.`
      };
    }

    // Check ETH balance for gas fees
    const ethBalance = await fetchETHBalance(userAddress, publicClient);
    if (ethBalance === null) {
      return {
        isValid: false,
        error: 'Unable to fetch ETH balance for gas fees. Please try again.'
      };
    }

    const gasBuffer = parseEther('0.001'); // Reserve for gas fees
    if (!hasSufficientBalance(ethBalance, gasBuffer)) {
      return {
        isValid: false,
        error: 'Insufficient ETH for gas fees. You need at least 0.001 ETH for transaction fees.'
      };
    }

    return {
      isValid: true,
      parsedAmount
    };
  } catch (error) {
    console.error('Error validating WETH to ETH parameters:', error);
    return {
      isValid: false,
      error: 'Validation failed. Please try again.'
    };
  }
};

/**
 * Estimate gas for WETH to ETH withdraw transaction
 * @param amount - Amount in wei to withdraw
 * @param userAddress - User's wallet address
 * @param publicClient - Public client for gas estimation
 * @returns Gas estimation details
 */
export const estimateWETHToETHGas = async (
  amount: bigint,
  userAddress: `0x${string}`,
  publicClient: PublicClient
): Promise<GasEstimate> => {
  try {
    // Estimate gas for withdraw transaction
    const gasLimit = await publicClient.estimateContractGas({
      address: WETH_ADDRESS,
      abi: WETH_ABI,
      functionName: 'withdraw',
      args: [amount],
      account: userAddress,
    });

    // Get current gas price
    const gasPrice = await publicClient.getGasPrice();

    // Add 20% buffer to gas limit for safety
    const bufferedGasLimit = (gasLimit * 120n) / 100n;
    const estimatedCost = bufferedGasLimit * gasPrice;

    return {
      gasLimit: bufferedGasLimit,
      gasPrice,
      estimatedCost
    };
  } catch (error) {
    console.error('Error estimating gas for WETH to ETH swap:', error);
    // Return fallback gas estimates
    return {
      gasLimit: 50000n, // Conservative fallback
      gasPrice: parseEther('0.000000020'), // 20 gwei fallback
      estimatedCost: parseEther('0.001') // 0.001 ETH fallback
    };
  }
};/**
 * 
Execute WETH to ETH swap transaction
 * @param amount - Amount string from user input
 * @param userAddress - User's wallet address
 * @param walletClient - Wallet client for transaction signing
 * @param publicClient - Public client for gas estimation and status tracking
 * @returns Swap result with transaction hash or error
 */
export const swapWETHToETH = async (
  amount: string,
  userAddress: `0x${string}`,
  fheInstance: FhevmInstance,
  walletClient: WalletClient,
  publicClient: PublicClient
): Promise<SwapResult> => {
  try {
    // Create public client if not provided
    const client = publicClient || createPublicClient({
      chain: sepolia,
      transport: http(),
    });

    // Validate transaction parameters
    const validation = await validateWETHToETHParams(amount, userAddress, fheInstance, client, walletClient);
    if (!validation.isValid || !validation.parsedAmount) {
      return {
        success: false,
        error: validation.error || 'Invalid transaction parameters'
      };
    }

    const parsedAmount = validation.parsedAmount;

    // Estimate gas
    const gasEstimate = await estimateWETHToETHGas(parsedAmount, userAddress, client);

    // Execute withdraw transaction
    const txHash = await walletClient.writeContract({
      address: WETH_ADDRESS,
      abi: WETH_ABI,
      functionName: 'withdraw',
      args: [parsedAmount],
      gas: gasEstimate.gasLimit,
      gasPrice: gasEstimate.gasPrice,
      account: userAddress,
      chain: null,
    });

    // Create transaction object
    const transaction: SwapTransaction = {
      type: 'weth-to-eth',
      amount: parsedAmount,
      txHash,
      status: 'pending'
    };

    return {
      success: true,
      txHash,
      transaction
    };
  } catch (error: any) {
    console.error('Error executing WETH to ETH swap:', error);
    
    // Handle specific error types
    let errorMessage = 'Transaction failed. Please try again.';
    
    if (error?.message?.includes('User rejected')) {
      errorMessage = 'Transaction was rejected by user.';
    } else if (error?.message?.includes('insufficient funds')) {
      errorMessage = 'Insufficient funds for transaction and gas fees.';
    } else if (error?.message?.includes('gas')) {
      errorMessage = 'Gas estimation failed. Please try again.';
    } else if (error?.message?.includes('allowance') || error?.message?.includes('approve')) {
      errorMessage = 'Token allowance error. Please try again.';
    }

    return {
      success: false,
      error: errorMessage
    };
  }
};

/**
 * Combined swap function that handles both ETH to WETH and WETH to ETH with FHE support
 * @param amount - Amount string from user input
 * @param swapType - Type of swap to perform
 * @param userAddress - User's wallet address
 * @param walletClient - Wallet client for transaction signing
 * @param publicClient - Public client for gas estimation and status tracking
 * @param fheInstance - Optional FHE instance for encrypted operations
 * @returns Swap result with transaction hash or error
 */
export const executeSwap = async (
  amount: string,
  swapType: 'eth-to-weth' | 'weth-to-eth',
  userAddress: `0x${string}`,
  walletClient: WalletClient,
  publicClient: PublicClient,
  fheInstance: FhevmInstance
): Promise<SwapResult> => {
  try {
    // Log FHE availability for debugging
    if (fheInstance) {
      console.log('FHE instance available for swap operation');
    }

    if (swapType === 'eth-to-weth') {
      return swapETHToWETH(amount, userAddress, walletClient, publicClient);
    } else {
      // For WETH to ETH, we may need to handle encrypted balances
      return swapWETHToETH(amount, userAddress, fheInstance, walletClient, publicClient);
    }
  } catch (error) {
    console.error('Error in executeSwap with FHE support:', error);
    return {
      success: false,
      error: getSwapErrorMessage(error, swapType)
    };
  }
};

/**
 * Get user-friendly error message for common swap errors
 * @param error - Error object or message
 * @param swapType - Type of swap that failed
 * @returns User-friendly error message
 */
export const getSwapErrorMessage = (error: any, swapType: 'eth-to-weth' | 'weth-to-eth'): string => {
  const errorMessage = error?.message || error?.toString() || '';
  
  if (errorMessage.includes('User rejected') || errorMessage.includes('user rejected')) {
    return 'Transaction was cancelled by user.';
  }
  
  if (errorMessage.includes('insufficient funds')) {
    return swapType === 'eth-to-weth' 
      ? 'Insufficient ETH balance for swap and gas fees.'
      : 'Insufficient WETH balance for swap.';
  }
  
  if (errorMessage.includes('gas')) {
    return 'Gas estimation failed. Network may be congested, please try again.';
  }
  
  if (errorMessage.includes('network') || errorMessage.includes('connection')) {
    return 'Network connection error. Please check your connection and try again.';
  }
  
  if (errorMessage.includes('nonce')) {
    return 'Transaction nonce error. Please try again.';
  }
  
  return `${swapType === 'eth-to-weth' ? 'ETH to WETH' : 'WETH to ETH'} swap failed. Please try again.`;
};