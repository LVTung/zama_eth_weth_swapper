import { expect } from "chai";
import { ethers } from "hardhat";
import { parseEther } from "ethers";


/**
 * WETHSepolia FHE Contract Tests
 * 
 * Reference: https://docs.zama.ai/protocol/solidity-guides/getting-started/quick-start-tutorial/test_the_fhevm_contract
 */
describe("WETHSepolia FHE Contract", function () {
  let wethContract: any;
  let owner: any;
  let user1: any;
  let user2: any;
  let contractAddress: any;

  beforeEach(async function () {
    // Get signers
    [owner, user1, user2] = await ethers.getSigners();

    // Deploy the contract
    const WETHSepolia = await ethers.getContractFactory("WETHSepolia");
    wethContract = await WETHSepolia.deploy();
    contractAddress = await wethContract.getAddress();
  });

  it("Should deploy init", async function () {
    // Check basic token properties
    expect(await wethContract.name()).to.equal("Wrapped Ether");
    expect(await wethContract.symbol()).to.equal("WETH");
    expect(await wethContract.decimals()).to.equal(18);
  });

  it("Should deploy with correct initial values", async function () {
    // Check basic token properties
    expect(await wethContract.name()).to.equal("Wrapped Ether");
    expect(await wethContract.symbol()).to.equal("WETH");
    expect(await wethContract.decimals()).to.equal(18);

    // Check initial total supply (should be 0)
    expect(await wethContract.totalSupply()).to.equal(0);

    // Verify owner is set correctly
    expect(await wethContract.owner()).to.equal(owner.address);
  });

  it("Should allow ETH deposits", async function () {
    const depositAmount = parseEther("1");

    // Test deposit function
    await expect(
      wethContract.connect(user1).deposit({ value: depositAmount })
    ).to.emit(wethContract, "Deposit")
      .withArgs(user1.address, depositAmount);

    // Verify the transfer event was emitted
    await expect(
      wethContract.connect(user1).deposit({ value: depositAmount })
    ).to.emit(wethContract, "Transfer")
      .withArgs(ethers.ZeroAddress, user1.address, depositAmount);
  });

  it("Should reject zero deposits", async function () {
    // Test that zero deposits are rejected
    await expect(
      wethContract.connect(user1).deposit({ value: 0 })
    ).to.be.revertedWith("WETH: deposit amount must be greater than 0");
  });

  it("Should handle withdrawal functionality", async function () {
    const depositAmount = parseEther("2");
    const withdrawAmount = parseEther("1");

    // First deposit some ETH
    await wethContract.connect(user1).deposit({ value: depositAmount });

    // Test withdrawal
    await expect(
      wethContract.connect(user1).withdraw(withdrawAmount)
    ).to.emit(wethContract, "Withdrawal")
      .withArgs(user1.address, withdrawAmount);

    // Test withdrawal with insufficient balance should revert
    await expect(
      wethContract.connect(user1).withdraw(parseEther("10"))
    ).to.be.reverted; // FHE underflow protection will cause revert
  });

  it("Should handle receive function for direct ETH deposits", async function () {
    const depositAmount = parseEther("0.5");

    // Send ETH directly to contract (should trigger receive function)
    await expect(
      user1.sendTransaction({
        to: wethContract.target,
        value: depositAmount
      })
    ).to.emit(wethContract, "Deposit")
      .withArgs(user1.address, depositAmount);
  });

  it("Should allow transfers after deposit", async function () {
    const depositAmount = parseEther("2");
    const transferAmount = parseEther("1");

    // First deposit some ETH
    await wethContract.connect(user1).deposit({ value: depositAmount });

    // Then transfer to user2
    await expect(
      wethContract.connect(user1).transfer(user2.address, transferAmount)
    ).to.emit(wethContract, "Transfer")
      .withArgs(user1.address, user2.address, transferAmount);
  });

  it("Should handle approvals correctly", async function () {
    const approvalAmount = parseEther("2");

    // Test approval
    await expect(
      wethContract.connect(user1).approve(user2.address, approvalAmount)
    ).to.emit(wethContract, "Approval")
      .withArgs(user1.address, user2.address, approvalAmount);

    // Check allowance
    const allowance = await wethContract.allowance(user1.address, user2.address);
    expect(allowance).to.equal(approvalAmount);
  });

  it("Should handle transferFrom with allowance", async function () {
    const depositAmount = parseEther("3");
    const approvalAmount = parseEther("2");
    const transferAmount = parseEther("1");

    // Deposit and approve
    await wethContract.connect(user1).deposit({ value: depositAmount });
    await wethContract.connect(user1).approve(user2.address, approvalAmount);

    // Transfer from user1 to owner via user2
    await expect(
      wethContract.connect(user2).transferFrom(user1.address, owner.address, transferAmount)
    ).to.emit(wethContract, "Transfer")
      .withArgs(user1.address, owner.address, transferAmount);

    // Check updated allowance
    // const remainingAllowance = await wethContract.allowance(user1.address, user2.address);
    // expect(remainingAllowance).to.equal(approvalAmount - transferAmount);
  });

  // FHE-specific functionality tests
  describe("FHE Privacy Features", function () {
    it("Should allow balance access control", async function () {
      const depositAmount = parseEther("1");

      // Deposit some ETH first
      await wethContract.connect(user1).deposit({ value: depositAmount });

      // Allow access to user2 (should not revert)
      await wethContract.connect(user1).allowBalanceAccess(user2.address);

      // Check if access is allowed
      const isAllowed = await wethContract.isBalanceAccessAllowed(user1.address, user2.address);
      expect(isAllowed).to.equal(true);
    });

    it("Should handle FHE balance operations", async function () {
      const depositAmount = parseEther("2");

      // Deposit some ETH first
      await wethContract.connect(user1).deposit({ value: depositAmount });

      // Test sufficient balance check (should not revert)
      await expect(
        wethContract.connect(user1).hasSufficientBalance(user1.address, parseEther("1"))
      ).to.not.be.reverted;

      // Test making balance publicly decryptable
      await wethContract.connect(user1).makeBalancePubliclyDecryptable();

      // Check if balance is publicly decryptable
      const isPublic = await wethContract.isBalancePubliclyDecryptable(user1.address);
      expect(isPublic).to.equal(true);
    });

    it("Should handle encrypted balance addition and subtraction", async function () {
      const depositAmount = parseEther("5");

      // Deposit some ETH first
      await wethContract.connect(user1).deposit({ value: depositAmount });

      // Test balance access control - user should be able to check their own balance
      await expect(
        wethContract.connect(user1).hasSufficientBalance(user1.address, parseEther("1"))
      ).to.not.be.reverted;

      // Test that owner has access to user balances
      await expect(
        wethContract.connect(owner).hasSufficientBalance(user1.address, parseEther("1"))
      ).to.not.be.reverted;

      // Test batch balance access
      const user3 = user2; // Use existing user2 as user3 for simplicity
      await wethContract.connect(user1).batchAllowBalanceAccess([user2.address, user3.address]);
    });

    it("Should handle encrypted transfers", async function () {
      const depositAmount = parseEther("3");

      // Deposit some ETH first
      await wethContract.connect(user1).deposit({ value: depositAmount });

      // Get encrypted balance for transfer (this returns an encrypted value)
      const encryptedBalance = await wethContract.balanceOf(user1.address);
      expect(encryptedBalance).to.not.be.undefined;

      // Allow user2 to access user1's balance for transfer
      await wethContract.connect(user1).allowBalanceAccess(user2.address);

      // Test that balance comparison works
      await expect(
        wethContract.connect(user1).compareBalances(user1.address, user2.address)
      ).to.not.be.reverted;
    });

    it("Should handle access control properly", async function () {
      const depositAmount = parseEther("2");

      // Deposit some ETH first
      await wethContract.connect(user1).deposit({ value: depositAmount });

      // Test that user cannot grant access to zero address
      await expect(
        wethContract.connect(user1).allowBalanceAccess(ethers.ZeroAddress)
      ).to.be.revertedWith("WETH: cannot grant access to zero address");

      // Test that user cannot grant access to themselves
      await expect(
        wethContract.connect(user1).allowBalanceAccess(user1.address)
      ).to.be.revertedWith("WETH: cannot grant access to self");

      // Test transient access
      await expect(
        wethContract.connect(user1).allowTransientBalanceAccess(user2.address)
      ).to.not.be.reverted;

      // Test access revocation (placeholder function)
      await expect(
        wethContract.connect(user1).revokeBalanceAccess(user2.address)
      ).to.not.be.reverted;
    });

    it("Should handle balance decryption requests", async function () {
      const depositAmount = parseEther("2");

      // Deposit some ETH
      await wethContract.connect(user1).deposit({ value: depositAmount });

      // User should be able to request their own balance decryption
      await expect(
        wethContract.connect(user1).requestBalanceDecryption(user1.address)
      ).to.not.be.reverted;

      // Owner should be able to request any balance decryption
      await expect(
        wethContract.connect(owner).requestBalanceDecryption(user1.address)
      ).to.not.be.reverted;

      // Unauthorized user should not be able to request balance decryption
      await expect(
        wethContract.connect(user2).requestBalanceDecryption(user1.address)
      ).to.be.revertedWith("WETH: unauthorized balance access");
    });

    it("Should handle encrypted transfers properly", async function () {
      const depositAmount = parseEther("3");

      // Both users deposit some ETH
      await wethContract.connect(user1).deposit({ value: depositAmount });
      await wethContract.connect(user2).deposit({ value: depositAmount });

      // Get encrypted balance for user1
      const user1Balance = await wethContract.balanceOf(user1.address);

      // Allow user2 to access user1's balance for transfer operations
      await wethContract.connect(user1).allowBalanceAccess(user2.address);

      // Test encrypted transfer (this uses FHE operations internally)
      await expect(
        wethContract.connect(user1).transferEncrypted(user1.address, user2.address, user1Balance)
      ).to.emit(wethContract, "Transfer")
        .withArgs(user1.address, user2.address, 0); // 0 indicates encrypted transfer
    });
  });

  // Administrative functions
  describe("Administrative Functions", function () {
    it("Should handle emergency withdrawal (owner only)", async function () {
      const depositAmount = parseEther("1");

      // User deposits ETH
      await wethContract.connect(user1).deposit({ value: depositAmount });

      // Check contract balance
      const contractBalance = await ethers.provider.getBalance(wethContract.target);
      expect(contractBalance).to.equal(depositAmount);

      // Only owner should be able to emergency withdraw
      await expect(
        wethContract.connect(user1).emergencyWithdraw()
      ).to.be.revertedWithCustomError(wethContract, "OwnableUnauthorizedAccount");

      // Owner can emergency withdraw
      await expect(
        wethContract.connect(owner).emergencyWithdraw()
      ).to.not.be.reverted;
    });
  });
});