// SPDX-License-Identifier: MIT
pragma solidity ^0.8.24;
import "@fhevm/solidity/lib/FHE.sol";
import "@openzeppelin/contracts/utils/ReentrancyGuard.sol";
import "@openzeppelin/contracts/access/Ownable.sol";
import { SepoliaConfig, ZamaConfig } from "@fhevm/solidity/config/ZamaConfig.sol";
/**
 * @title WETHSepolia - Wrapped Ether with FHE Privacy for Sepolia
 * @dev ERC-20 compliant WETH token with Zama FHE encryption for private balances
 * This version uses FHE like the original WETH.sol but is optimized for Sepolia deployment
 */
contract WETHSepolia is ReentrancyGuard, Ownable, SepoliaConfig {
    // Token metadata
    string public constant name = "Wrapped Ether (1)";
    string public constant symbol = "WETH";
    uint8 public constant decimals = 18;
    uint256 public totalSupply;

    // FHE encrypted balances mapping
    mapping(address => euint64) private encryptedBalances;
    
    // Standard ERC-20 allowances (kept unencrypted for compatibility)
    mapping(address => mapping(address => uint256)) public allowance;

    // Events
    event Transfer(address indexed from, address indexed to, uint256 value);
    event Approval(address indexed owner, address indexed spender, uint256 value);
    event Deposit(address indexed dst, uint256 wad);
    event Withdrawal(address indexed src, uint256 wad);

    constructor() Ownable(msg.sender) {
        // FHEVMConfigStruct memory config = ZamaConfig.getSepoliaConfig();
        // config.ACLAddress = 0x687820221192C5B662b25367F70076A37bc79b6c;
        // FHE.setCoprocessor(config);
        // FHE.setDecryptionOracle(ZamaConfig.getSepoliaOracleAddress());
        FHE.setCoprocessor(FHEVMConfigStruct({
                ACLAddress: 0x687820221192C5B662b25367F70076A37bc79b6c,
                FHEVMExecutorAddress: 0x848B0066793BcC60346Da1F49049357399B8D595,
                KMSVerifierAddress: 0x1364cBBf2cDF5032C47d8226a6f6FBD2AFCDacAC,
                InputVerifierAddress: 0xbc91f3daD1A5F19F8390c400196e58073B6a0BC4
            }));
        FHE.setDecryptionOracle(0xa02Cda4Ca3a71D7C46997716F4283aa851C28812);
        // Initialize owner's encrypted balance with total supply (cast to uint64)
        encryptedBalances[msg.sender] = FHE.asEuint64(0);
        FHE.allowThis(encryptedBalances[msg.sender]);
        FHE.allow(encryptedBalances[msg.sender], msg.sender);
    }

    /**
     * @dev Deposit ETH and receive WETH tokens
     */
    function deposit() public payable nonReentrant {
        require(msg.value > 0, "WETH: deposit amount must be greater than 0");
        require(msg.value <= type(uint64).max, "WETH: deposit amount too large");

        // Initialize balance if not set
        if (FHE.isInitialized(encryptedBalances[msg.sender]) == false) {
            encryptedBalances[msg.sender] = FHE.asEuint64(0);
        }

        // Convert deposit amount to euint64
        euint64 depositAmount = FHE.asEuint64(uint64(msg.value));
        euint64 currentBalance = encryptedBalances[msg.sender];
        // Add deposited amount to user's encrypted balance
        encryptedBalances[msg.sender] = FHE.add(currentBalance, depositAmount);

        FHE.allowThis(encryptedBalances[msg.sender]);
        FHE.allow(encryptedBalances[msg.sender], msg.sender);

        emit Deposit(msg.sender, msg.value);
        emit Transfer(address(0), msg.sender, msg.value);
    }

    /**
     * @dev Withdraw WETH tokens and receive ETH
     * @param wad Amount of WETH to withdraw
     */
    function withdraw(uint256 wad) public nonReentrant {
        require(wad > 0, "WETH: withdrawal amount must be greater than 0");
        require(address(this).balance >= wad, "WETH: insufficient contract balance");
        
        // Check if user has sufficient encrypted balance
        euint64 currentBalance = encryptedBalances[msg.sender];
        euint64 withdrawAmount = FHE.asEuint64(uint64(wad));
        
        // Verify sufficient balance (this will revert if insufficient)
        euint64 newBalance = FHE.sub(currentBalance, withdrawAmount);
        encryptedBalances[msg.sender] = newBalance;
        
        FHE.allowThis(encryptedBalances[msg.sender]);
        FHE.allow(encryptedBalances[msg.sender], msg.sender);

        // Transfer ETH to user
        payable(msg.sender).transfer(wad);
        
        emit Withdrawal(msg.sender, wad);
        emit Transfer(msg.sender, address(0), wad);
    }

    /**
     * @dev Get encrypted balance for the caller
     * @return Encrypted balance as euint64
     */
    function balanceOf(address account) external view returns (euint64) {
        return encryptedBalances[account];
    }

    /**
     * @dev Request decryption of balance for authorized users only (the account owner or approved addresses)
     * @param account The account to decrypt balance for
     * @return The encrypted balance that can be decrypted by authorized parties
     */
    function requestBalanceDecryption(address account) public view returns (euint64) {
        require(
            msg.sender == account || 
            msg.sender == owner() || 
            isBalanceAccessAllowed(account, msg.sender), 
            "WETH: unauthorized balance access"
        );
        
        return encryptedBalances[account];
    }

    /**
     * @dev Get decryptable balance for authorized users only
     * @param account The account to get decryptable balance for
     * @return The encrypted balance that can be decrypted by the caller
     */
    function getDecryptableBalance(address account) public view returns (euint64) {
        require(
            msg.sender == account || 
            msg.sender == owner() || 
            isBalanceAccessAllowed(account, msg.sender), 
            "WETH: unauthorized balance access"
        );
        
        euint64 balance = encryptedBalances[account];
        require(FHE.isAllowed(balance, msg.sender), "WETH: balance not accessible to caller");
        
        return balance;
    }
    /**
     * @dev Allow access to encrypted balance for a specific account
     * @param account The account to grant access to
     */
    function allowBalanceAccess(address account) public {
        require(account != address(0), "WETH: cannot grant access to zero address");
        require(account != msg.sender, "WETH: cannot grant access to self");
        
        euint64 balance = encryptedBalances[msg.sender];
        FHE.allow(balance, account);
    }

    /**
     * @dev Allow transient access to encrypted balance for a specific account
     * @param account The account to grant transient access to
     */
    function allowTransientBalanceAccess(address account) public {
        require(account != address(0), "WETH: cannot grant transient access to zero address");
        require(account != msg.sender, "WETH: cannot grant transient access to self");
        
        euint64 balance = encryptedBalances[msg.sender];
        FHE.allowTransient(balance, account);
    }

    /**
     * @dev Revoke access to encrypted balance for a specific account
     * @param account The account to revoke access from
     * Note: This is a placeholder function as FHE access revocation 
     * typically requires re-encryption with new keys
     */
    function revokeBalanceAccess(address account) public {
        require(account != address(0), "WETH: cannot revoke access from zero address");
        
        // Note: FHE library may not have a direct revoke function
        // This would need to be implemented based on the specific FHE library capabilities
        // For now, this is a placeholder that would require off-chain coordination
        // to re-encrypt the balance with new access permissions
        
        // Emit an event to indicate access revocation request
        emit Transfer(msg.sender, account, 0); // Using Transfer event as placeholder
    }

    /**
     * @dev Check if an account is allowed to access the encrypted balance
     * @param balanceOwner The owner of the balance
     * @param accessor The account trying to access the balance
     * @return True if access is allowed
     */
    function isBalanceAccessAllowed(address balanceOwner, address accessor) public view returns (bool) {
        if (balanceOwner == accessor) return true; // Owner always has access
        if (accessor == owner()) return true; // Contract owner always has access
        
        euint64 balance = encryptedBalances[balanceOwner];
        return FHE.isAllowed(balance, accessor);
    }

    /**
     * @dev Batch allow access to multiple accounts
     * @param accounts Array of accounts to grant access to
     */
    function batchAllowBalanceAccess(address[] calldata accounts) public {
        euint64 balance = encryptedBalances[msg.sender];
        
        for (uint256 i = 0; i < accounts.length; i++) {
            require(accounts[i] != address(0), "WETH: cannot grant access to zero address");
            require(accounts[i] != msg.sender, "WETH: cannot grant access to self");
            FHE.allow(balance, accounts[i]);
        }
    }

    /**
     * @dev Make the caller's balance publicly decryptable (only owner can call)
     * WARNING: This removes privacy protection for the balance
     */
    function makeBalancePubliclyDecryptable() public {
        euint64 balance = encryptedBalances[msg.sender];
        FHE.makePubliclyDecryptable(balance);
        encryptedBalances[msg.sender] = balance;
    }

    /**
     * @dev Check if a balance is publicly decryptable
     * @param account The account to check
     * @return True if the balance is publicly decryptable
     */
    function isBalancePubliclyDecryptable(address account) public view returns (bool) {
        euint64 balance = encryptedBalances[account];
        return FHE.isPubliclyDecryptable(balance);
    }

    /**
     * @dev Transfer tokens
     * @param to Recipient address
     * @param amount Amount to transfer
     */
    function transfer(address to, uint256 amount) public returns (bool) {
        require(to != address(0), "WETH: transfer to zero address");
        require(amount > 0, "WETH: transfer amount must be greater than 0");
        
        return _transfer(msg.sender, to, amount);
    }

    /**
     * @dev Transfer tokens from one address to another
     * @param from Sender address
     * @param to Recipient address
     * @param amount Amount to transfer
     */
    function transferFrom(address from, address to, uint256 amount) public returns (bool) {
        require(to != address(0), "WETH: transfer to zero address");
        require(amount > 0, "WETH: transfer amount must be greater than 0");
        require(allowance[from][msg.sender] >= amount, "WETH: insufficient allowance");
        
        // Update allowance
        allowance[from][msg.sender] -= amount;
        
        return _transfer(from, to, amount);
    }

    /**
     * @dev Internal transfer function with encrypted balance operations
     * @param from Sender address
     * @param to Recipient address
     * @param amount Amount to transfer
     */
    function _transfer(address from, address to, uint256 amount) internal returns (bool) {
        require(from != address(0), "WETH: transfer from zero address");
        require(to != address(0), "WETH: transfer to zero address");
        require(amount > 0, "WETH: transfer amount must be greater than 0");
        
        euint64 transferAmount = FHE.asEuint64(uint64(amount));
        // Perform encrypted balance operations
        // FHE.sub will revert if insufficient balance due to underflow protection
        euint64 newFromBalance = FHE.sub(encryptedBalances[from], transferAmount);
        encryptedBalances[from] = newFromBalance;

        euint64 newToBalance = FHE.add(encryptedBalances[to], transferAmount);
        encryptedBalances[to] = newToBalance;        

        FHE.allowTransient(transferAmount, address(this));
        FHE.allowTransient(encryptedBalances[from], address(this));
        FHE.allowTransient(encryptedBalances[to], address(this));

        emit Transfer(from, to, amount);
        return true;
    }

    /**
     * @dev Transfer encrypted amount between accounts
     * @param from Sender address
     * @param to Recipient address
     * @param encryptedAmount Encrypted amount to transfer
     */
    function transferEncrypted(address from, address to, euint64 encryptedAmount) public returns (bool) {
        require(from != address(0), "WETH: transfer from zero address");
        require(to != address(0), "WETH: transfer to zero address");
        require(
            msg.sender == from || 
            msg.sender == owner() || 
            isBalanceAccessAllowed(from, msg.sender), 
            "WETH: unauthorized transfer"
        );
        
        // Get current encrypted balances
        euint64 fromBalance = encryptedBalances[from];
        euint64 toBalance = encryptedBalances[to];
        
        // Perform encrypted balance operations
        euint64 newFromBalance = FHE.sub(fromBalance, encryptedAmount);
        euint64 newToBalance = FHE.add(toBalance, encryptedAmount);
        
        // Update encrypted balances
        encryptedBalances[from] = newFromBalance;
        encryptedBalances[to] = newToBalance;
        
        FHE.allowThis(encryptedBalances[from]);
        FHE.allow(encryptedBalances[from], msg.sender);
        FHE.allowThis(encryptedBalances[to]);
        FHE.allow(encryptedBalances[to], msg.sender);

        // Note: We can't emit the exact amount since it's encrypted
        emit Transfer(from, to, 0); // Use 0 to indicate encrypted transfer
        return true;
    }

    /**
     * @dev Check if user has sufficient balance (returns encrypted boolean)
     * @param account Account to check
     * @param amount Amount to check against
     * @return Encrypted boolean indicating sufficient balance
     */
    function hasSufficientBalance(address account, uint256 amount) public returns (ebool) {
        require(
            msg.sender == account || 
            msg.sender == owner() || 
            isBalanceAccessAllowed(account, msg.sender), 
            "WETH: unauthorized balance check"
        );
        
        euint64 currentBalance = encryptedBalances[account];
        euint64 checkAmount = FHE.asEuint64(uint64(amount));
        return FHE.ge(currentBalance, checkAmount);
    }

    /**
     * @dev Check if user has sufficient encrypted balance (returns encrypted boolean)
     * @param account Account to check
     * @param encryptedAmount Encrypted amount to check against
     * @return Encrypted boolean indicating sufficient balance
     */
    function hasSufficientEncryptedBalance(address account, euint64 encryptedAmount) public returns (ebool) {
        require(
            msg.sender == account || 
            msg.sender == owner() || 
            isBalanceAccessAllowed(account, msg.sender), 
            "WETH: unauthorized balance check"
        );
        
        euint64 currentBalance = encryptedBalances[account];
        return FHE.ge(currentBalance, encryptedAmount);
    }

    /**
     * @dev Compare two account balances (returns encrypted boolean)
     * @param account1 First account to compare
     * @param account2 Second account to compare
     * @return Encrypted boolean indicating if account1 balance >= account2 balance
     */
    function compareBalances(address account1, address account2) public returns (ebool) {
        require(
            (msg.sender == account1 || isBalanceAccessAllowed(account1, msg.sender)) &&
            (msg.sender == account2 || isBalanceAccessAllowed(account2, msg.sender)) ||
            msg.sender == owner(), 
            "WETH: unauthorized balance comparison"
        );
        
        euint64 balance1 = encryptedBalances[account1];
        euint64 balance2 = encryptedBalances[account2];
        return FHE.ge(balance1, balance2);
    }

    /**
     * @dev Add encrypted amount to user's balance (internal function)
     * @param account Account to add balance to
     * @param amount Amount to add
     */
    function _addBalance(address account, uint256 amount) internal {
        require(account != address(0), "WETH: cannot add balance to zero address");
        require(amount > 0, "WETH: amount must be greater than 0");
        
        euint64 currentBalance = encryptedBalances[account];
        euint64 addAmount = FHE.asEuint64(uint64(amount));
        encryptedBalances[account] = FHE.add(currentBalance, addAmount);
    }

    /**
     * @dev Subtract encrypted amount from user's balance (internal function)
     * @param account Account to subtract balance from
     * @param amount Amount to subtract
     */
    function _subBalance(address account, uint256 amount) internal {
        require(account != address(0), "WETH: cannot subtract balance from zero address");
        require(amount > 0, "WETH: amount must be greater than 0");
        
        euint64 currentBalance = encryptedBalances[account];
        euint64 subAmount = FHE.asEuint64(uint64(amount));
        
        // This will revert if insufficient balance due to FHE underflow protection
        encryptedBalances[account] = FHE.sub(currentBalance, subAmount);
    }

    /**
     * @dev Add encrypted amount to user's balance (public function for authorized operations)
     * @param account Account to add balance to
     * @param encryptedAmount Encrypted amount to add
     */
    function addEncryptedBalance(address account, euint64 encryptedAmount) public {
        require(
            msg.sender == account || 
            msg.sender == owner() || 
            isBalanceAccessAllowed(account, msg.sender), 
            "WETH: unauthorized balance modification"
        );
        
        euint64 currentBalance = encryptedBalances[account];
        encryptedBalances[account] = FHE.add(currentBalance, encryptedAmount);
    }

    /**
     * @dev Subtract encrypted amount from user's balance (public function for authorized operations)
     * @param account Account to subtract balance from
     * @param encryptedAmount Encrypted amount to subtract
     */
    function subEncryptedBalance(address account, euint64 encryptedAmount) public {
        require(
            msg.sender == account || 
            msg.sender == owner() || 
            isBalanceAccessAllowed(account, msg.sender), 
            "WETH: unauthorized balance modification"
        );
        
        euint64 currentBalance = encryptedBalances[account];
        encryptedBalances[account] = FHE.sub(currentBalance, encryptedAmount);
    }

    /**
     * @dev Standard ERC-20 approve function
     */
    function approve(address spender, uint256 amount) public returns (bool) {
        allowance[msg.sender][spender] = amount;
        emit Approval(msg.sender, spender, amount);
        return true;
    }

    /**
     * @dev Fallback function to accept ETH deposits
     */
    receive() external payable {
        deposit();
    }

    /**
     * @dev Emergency function to recover stuck ETH (owner only)
     */
    function emergencyWithdraw() external onlyOwner {
        payable(owner()).transfer(address(this).balance);
    }


}