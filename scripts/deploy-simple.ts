import hre from "hardhat";

async function main() {
  console.log("🚀 Deploying WETHSepolia");
  console.log("Available hre properties:", Object.keys(hre));

  // Check what's available in the runtime
  if (hre.artifacts) {
    console.log("Artifacts available");
    const WETHSepolia = await hre.artifacts.readArtifact("WETHSepolia");
    console.log("Contract artifact loaded");
  }

  // Try to use the network directly
  console.log("Network:", hre.network.name);
  console.log("Network config:", hre.network.config);
}

main().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});