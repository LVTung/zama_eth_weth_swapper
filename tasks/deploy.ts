import { task } from "hardhat/config";

task("deploy-weth", "Deploy WETHSepolia contract")
  .setAction(async (taskArgs, hre) => {
    console.log("🚀 Deploying WETHSepolia");
    
    try {
      // Get the contract factory
      const contractFactory = await hre.ethers.getContractFactory("WETHSepolia");
      
      // Deploy the contract
      const contract = await contractFactory.deploy();
      await contract.waitForDeployment();
      
      const address = await contract.getAddress();
      console.log("✅ WETHSepolia deployed to:", address);
      
      // Verify deployment
      const name = await contract.name();
      const symbol = await contract.symbol();
      const totalSupply = await contract.totalSupply();
      
      console.log("Contract details:");
      console.log("  Name:", name);
      console.log("  Symbol:", symbol);
      console.log("  Total Supply:", totalSupply.toString());
      
      return address;
    } catch (error) {
      console.error("Deployment failed:", error);
      throw error;
    }
  });