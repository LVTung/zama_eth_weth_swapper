// Contract configuration for Sepolia testnet
import { WETH_ABI, WETH_ADDRESS } from '../contracts/WETH';
import type { WETHContract } from '../types/swap';

// Sepolia testnet configuration
export const SEPOLIA_CHAIN_ID = 11155111;

// WETH contract configuration
export const wethContract: WETHContract = {
  address: WETH_ADDRESS,
  abi: WETH_ABI,
  functions: {
    deposit: () => {},
    withdraw: (_amount: bigint) => {},
    balanceOf: (_address: `0x${string}`) => BigInt(0),
    approve: (_spender: `0x${string}`, _amount: bigint) => {},
  },
};

// Contract addresses by network
export const CONTRACTS = {
  sepolia: {
    weth: WETH_ADDRESS,
  },
} as const;

// Network validation
export const isSepoliaNetwork = (chainId: number): boolean => {
  return chainId === SEPOLIA_CHAIN_ID;
};

// Get contract address for current network
export const getWETHAddress = (chainId: number): `0x${string}` => {
  if (!isSepoliaNetwork(chainId)) {
    throw new Error(`Unsupported network. Please switch to Sepolia testnet (Chain ID: ${SEPOLIA_CHAIN_ID})`);
  }
  return CONTRACTS.sepolia.weth;
};