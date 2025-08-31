// TypeScript types for WETH contract interactions and balance data

export interface BalanceData {
  eth: bigint;
  weth: bigint;
  formatted: {
    eth: string;
    weth: string;
  };
}

export interface SwapTransaction {
  type: 'eth-to-weth' | 'weth-to-eth';
  amount: bigint;
  txHash: string;
  status: 'pending' | 'confirmed' | 'failed';
}

export interface WETHContract {
  address: `0x${string}`;
  abi: readonly unknown[];
  functions: {
    deposit: () => void;
    withdraw: (amount: bigint) => void;
    balanceOf: (address: `0x${string}`) => bigint;
    approve: (spender: `0x${string}`, amount: bigint) => void;
  };
}

export interface WalletState {
  isConnected: boolean;
  address: `0x${string}` | null;
  chainId: number;
  isConnecting: boolean;
}

export interface SwapValidationError {
  eth?: string;
  weth?: string;
}

export type TransactionStatus = 'idle' | 'pending' | 'success' | 'error';

export interface SwapState {
  ethBalance: string;
  wethBalance: string;
  isSwapping: boolean;
  error: string | null;
  transactionStatus: TransactionStatus;
}

// Contract interaction types
export interface DepositParams {
  value: bigint;
}

export interface WithdrawParams {
  amount: bigint;
}

export interface BalanceOfParams {
  address: `0x${string}`;
}

// Utility types for amount validation
export interface AmountValidation {
  isValid: boolean;
  error?: string;
  parsedAmount?: bigint;
}

export interface SwapParams {
  amount: string;
  tokenType: 'eth' | 'weth';
}