// FHE network configuration for different environments
export interface FHENetworkConfig {
  chainId: number;
  gatewayUrl: string;
  aclAddress: string;
  kmsVerifierAddress: string;
  name: string;
}

// Sepolia testnet FHE configuration
export const SEPOLIA_FHE_CONFIG: FHENetworkConfig = {
  chainId: 11155111,
  gatewayUrl: 'https://gateway.sepolia.zama.ai',
  aclAddress: '0x2Fb4341027eb1d2aD8B5D9708187df8633cAFA92',
  kmsVerifierAddress: '0x05fD9B5EFE0a996095f42Ed7e77c390810CF660c',
  name: 'Sepolia Testnet',
};

// Local development FHE configuration (for testing)
export const LOCAL_FHE_CONFIG: FHENetworkConfig = {
  chainId: 31337,
  gatewayUrl: 'http://localhost:8545',
  aclAddress: '0x0000000000000000000000000000000000000000',
  kmsVerifierAddress: '0x0000000000000000000000000000000000000000',
  name: 'Local Network',
};

// Get FHE configuration based on chain ID
export function getFHEConfig(chainId: number): FHENetworkConfig {
  switch (chainId) {
    case 11155111:
      return SEPOLIA_FHE_CONFIG;
    case 31337:
      return LOCAL_FHE_CONFIG;
    default:
      throw new Error(`Unsupported chain ID for FHE: ${chainId}`);
  }
}

// Check if FHE is supported on the given chain
export function isFHESupported(chainId: number): boolean {
  try {
    getFHEConfig(chainId);
    return true;
  } catch {
    return false;
  }
}

// Default FHE configuration (Sepolia)
export const DEFAULT_FHE_CONFIG = SEPOLIA_FHE_CONFIG;