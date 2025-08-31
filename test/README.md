# WETHSepolia FHE Contract Tests

This directory contains comprehensive tests for the WETHSepolia contract, which implements Wrapped Ether with Zama FHE (Fully Homomorphic Encryption) privacy features.

## Test Structure

The tests are organized into several categories:

### 1. Basic Contract Properties
- Contract deployment and initialization
- Token metadata (name, symbol, decimals)
- Owner verification

### 2. ETH Operations
- ETH deposits via `deposit()` function
- ETH deposits via `receive()` function (direct transfers)
- ETH withdrawals
- Zero deposit rejection

### 3. ERC-20 Operations
- Token transfers
- Approval and allowance management
- TransferFrom functionality

### 4. FHE Privacy Features
- Encrypted balance access control
- Balance decryption requests
- Encrypted transfers
- Batch access permissions
- Public decryptability controls

### 5. Administrative Functions
- Emergency withdrawal (owner only)
- Access control validation

## Running Tests

### Local Development (Limited Functionality)

```bash
# Run tests on local hardhat network
npm run test:contracts

# Note: FHE operations will be skipped due to environment limitations
```

### Full FHE Testing on Zama FHEVM

To run tests with full FHE functionality, you need access to Zama FHEVM:

1. **Update your `.env` file:**
```bash
ZAMA_RPC_URL=https://rpc.fhevm.zama.ai
PRIVATE_KEY=your_private_key_here
```

2. **Run tests on FHEVM network:**
```bash
npx hardhat test --network fhevm
```

### Local FHEVM Setup

For local development with FHE support, follow Zama's documentation:
- [FHEVM Quick Start Tutorial](https://docs.zama.ai/protocol/solidity-guides/getting-started/quick-start-tutorial/turn_it_into_fhevm)
- [Local FHEVM Setup Guide](https://docs.zama.ai/fhevm)

## Test Behavior

### On Local Hardhat Network
- Tests will skip with informative messages
- FHE operations cannot be tested locally
- Basic contract structure validation only

### On Zama FHEVM Network
- Full test suite execution
- Complete FHE functionality testing
- Encrypted balance operations
- Privacy feature validation

## Key Features Tested

### FHE Privacy Features
- **Encrypted Balances**: All balances are stored as encrypted values (`euint64`)
- **Access Control**: Users can grant/revoke access to their encrypted balances
- **Decryption Requests**: Authorized parties can request balance decryption
- **Encrypted Transfers**: Support for transfers using encrypted amounts
- **Public Decryptability**: Option to make balances publicly decryptable

### Security Features
- **Access Control**: Proper authorization for balance access
- **Zero Address Protection**: Prevention of operations with zero addresses
- **Self-Access Prevention**: Users cannot grant access to themselves
- **Owner Privileges**: Contract owner has administrative access

## Error Handling

The tests include comprehensive error handling for:
- FHE environment detection
- Deployment failures
- Access control violations
- Insufficient balance conditions
- Invalid parameter validation

## Dependencies

The tests require:
- `@fhevm/solidity` - Zama FHE Solidity library
- `@fhevm/hardhat-plugin` - Hardhat plugin for FHE support
- `@nomicfoundation/hardhat-ethers` - Ethers.js integration
- `@nomicfoundation/hardhat-chai-matchers` - Chai matchers for testing

## Troubleshooting

### Common Issues

1. **"trivialEncrypt" errors**: FHE operations not available in local environment
   - Solution: Test on Zama FHEVM network

2. **"unexpected amount of data" errors**: FHE library initialization failure
   - Solution: Ensure proper FHEVM environment setup

3. **Network connection issues**: RPC endpoint not accessible
   - Solution: Verify ZAMA_RPC_URL in .env file

### Getting Help

- [Zama Documentation](https://docs.zama.ai/)
- [FHEVM Solidity Guide](https://docs.zama.ai/protocol/solidity-guides)
- [Hardhat Testing Guide](https://hardhat.org/tutorial/testing-contracts)