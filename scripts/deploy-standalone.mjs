import fs from 'fs';
import { createWalletClient, createPublicClient, http, parseEther } from 'viem';
import { sepolia } from 'viem/chains';
import { privateKeyToAccount } from 'viem/accounts';
import dotenv from 'dotenv';

// Load environment variables
dotenv.config();

async function main() {
  console.log("🚀 Deploying WETHSepolia to Sepolia");
  
  // Check if we have the required environment variables
  if (!process.env.PRIVATE_KEY) {
    console.error("❌ PRIVATE_KEY not found in environment variables");
    console.log("Please add PRIVATE_KEY to your .env file");
    process.exit(1);
  }
  
  try {
    // Load contract artifacts
    const artifactPath = './artifacts/contracts/WETHSepolia.sol/WETHSepolia.json';
    if (!fs.existsSync(artifactPath)) {
      console.error("❌ Contract artifacts not found. Please run 'npm run compile' first");
      process.exit(1);
    }
    
    const artifact = JSON.parse(fs.readFileSync(artifactPath, 'utf8'));
    const bytecode = artifact.bytecode;
    const abi = artifact.abi;
    
    console.log("✅ Contract artifacts loaded");
    
    // Setup wallet and clients
    const account = privateKeyToAccount(process.env.PRIVATE_KEY);
    
    const publicClient = createPublicClient({
      chain: sepolia,
      transport: http(process.env.SEPOLIA_URL)
    });
    
    const walletClient = createWalletClient({
      account,
      chain: sepolia,
      transport: http(process.env.SEPOLIA_URL)
    });
    
    console.log(`📋 Deploying with account: ${account.address}`);
    
    // Check balance
    const balance = await publicClient.getBalance({ address: account.address });
    console.log(`💰 Account balance: ${balance / BigInt(10**18)} ETH`);
    
    if (balance < parseEther('0.01')) {
      console.warn("⚠️  Warning: Low ETH balance. Get Sepolia ETH from: https://sepoliafaucet.com/");
    }
    
    // Deploy the contract
    console.log("📦 Deploying contract...");
    
    const hash = await walletClient.deployContract({
      abi,
      bytecode,
      args: [], // Constructor has no arguments
    });
    
    console.log(`📝 Transaction hash: ${hash}`);
    console.log("⏳ Waiting for transaction confirmation...");
    
    // Wait for transaction receipt
    const receipt = await publicClient.waitForTransactionReceipt({ hash });
    
    if (receipt.status === 'success') {
      console.log(`✅ Contract deployed successfully!`);
      console.log(`📍 Contract address: ${receipt.contractAddress}`);
      console.log(`⛽ Gas used: ${receipt.gasUsed}`);
      console.log(`🔗 Block number: ${receipt.blockNumber}`);
      
      // Verify deployment by calling contract functions
      console.log("\\n🔍 Verifying deployment...");
      
      try {
        const name = await publicClient.readContract({
          address: receipt.contractAddress,
          abi,
          functionName: 'name'
        });
        
        const symbol = await publicClient.readContract({
          address: receipt.contractAddress,
          abi,
          functionName: 'symbol'
        });
        
        const totalSupply = await publicClient.readContract({
          address: receipt.contractAddress,
          abi,
          functionName: 'totalSupply'
        });
        
        console.log(`✅ Contract verification successful:`);
        console.log(`   Name: ${name}`);
        console.log(`   Symbol: ${symbol}`);
        console.log(`   Total Supply: ${totalSupply}`);
        
        // Save deployment info
        const deploymentInfo = {
          network: 'sepolia',
          contractAddress: receipt.contractAddress,
          transactionHash: hash,
          blockNumber: receipt.blockNumber.toString(),
          gasUsed: receipt.gasUsed.toString(),
          deployerAddress: account.address,
          timestamp: new Date().toISOString(),
          contractDetails: {
            name,
            symbol,
            totalSupply: totalSupply.toString(),
          }
        };
        
        fs.writeFileSync('./deployment-sepolia.json', JSON.stringify(deploymentInfo, null, 2));
        console.log(`\\n💾 Deployment info saved to: deployment-sepolia.json`);
        
        console.log(`\\n🎉 Deployment completed successfully!`);
        console.log(`🔗 View on Etherscan: https://sepolia.etherscan.io/address/${receipt.contractAddress}`);
        
      } catch (verifyError) {
        console.log(`Contract address: ${receipt.contractAddress}`);
      }
      
    } else {
      console.error(`❌ Transaction failed with status: ${receipt.status}`);
      process.exit(1);
    }
    
  } catch (error) {
    console.error("❌ Deployment failed:", error);
    process.exit(1);
  }
}

main();