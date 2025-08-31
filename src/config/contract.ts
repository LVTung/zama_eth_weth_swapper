// WETH Contract Configuration for Sepolia Testnet
export const WETH_CONTRACT_ADDRESS = '0x43dc57edb87c9c305ea215404fb24e4d14688e2b' as const;

// Network Configuration
export const SEPOLIA_CHAIN_ID = 11155111;

// Contract addresses for different networks
export const CONTRACT_ADDRESSES = {
  sepolia: {
    weth: WETH_CONTRACT_ADDRESS,
  }
} as const;
