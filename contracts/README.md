# Smart Contract Development Environment

This directory contains the smart contracts for the ETH-WETH swap system with Zama FHE integration.

## Setup Complete

✅ **Hardhat project structure initialized**
- `contracts/` - Solidity smart contracts
- `scripts/` - Deployment scripts
- `test/` - Contract tests
- `hardhat.config.ts` - Hardhat configuration

✅ **Zama FHE dependencies installed**
- `@fhevm/solidity` - Zama FHE Solidity library
- `@openzeppelin/contracts` - OpenZeppelin contracts for ERC-20

✅ **Deployment scripts created**
- `scripts/deploy-local.ts` - Local network deployment
- `scripts/deploy-sepolia.ts` - Sepolia testnet deployment

## Environment Configuration

1. Copy `.env.example` to `.env`
2. Fill in your configuration:
   ```
   SEPOLIA_URL=https://sepolia.infura.io/v3/YOUR_INFURA_PROJECT_ID
   PRIVATE_KEY=your_private_key_here
   ETHERSCAN_API_KEY=your_etherscan_api_key_here
   ```

## Available Commands

- `npm run compile` - Compile smart contracts
- `npm run test:contracts` - Run contract tests
- `npm run deploy:local` - Deploy to local Hardhat network
- `npm run deploy:sepolia` - Deploy to Sepolia testnet
- `npm run node` - Start local Hardhat node

## Node.js Version Note

⚠️ **Important**: Hardhat 3.x requires Node.js 22.10.0 or later. If you encounter compilation issues, please upgrade your Node.js version.

## Next Steps

The smart contract development environment is now ready. You can proceed to implement the WETH contract with FHE integration as outlined in the tasks.