import { describe, it, expect, beforeEach, afterEach, vi, type MockedFunction } from 'vitest';
import { ZamaRelayerService, type RelayerConfig, type EncryptionResult, type DecryptionResult } from '../relayerService';
// Using mock RelayerSDK from the service file

// Get the mocked RelayerSDK
const MockedRelayerSDK = vi.mocked(RelayerSDK);
let mockRelayerSDK: any;

describe('ZamaRelayerService', () => {
  let relayerService: ZamaRelayerService;
  const mockConfig: RelayerConfig = {
    relayerUrl: 'https://test-relayer.zama.ai',
    contractAddress: '0x1234567890123456789012345678901234567890',
    chainId: 8009,
  };

  beforeEach(() => {
    relayerService = new ZamaRelayerService();
    vi.clearAllMocks();
    
    // Reset environment variables
    process.env.REACT_APP_RELAYER_URL = 'https://relayer.zama.ai';
    process.env.REACT_APP_WETH_CONTRACT_ADDRESS = '0xabcdef1234567890';
    process.env.REACT_APP_CHAIN_ID = '8009';
    
    // Get the mock instance
    mockRelayerSDK = MockedRelayerSDK.mock.results[MockedRelayerSDK.mock.results.length - 1]?.value || {
      ping: vi.fn(),
      encrypt: vi.fn(),
      decrypt: vi.fn(),
      requestDecryption: vi.fn(),
      getStatus: vi.fn(),
      disconnect: vi.fn(),
    };
  });

  afterEach(async () => {
    await relayerService.cleanup();
  });

  describe('Constructor', () => {
    it('should initialize with default config from environment variables', () => {
      const config = relayerService.getConfig();
      
      expect(config).toEqual({
        relayerUrl: 'https://relayer.zama.ai',
        contractAddress: '0xabcdef1234567890',
        chainId: 8009,
      });
    });

    it('should use fallback values when environment variables are not set', () => {
      delete process.env.REACT_APP_RELAYER_URL;
      delete process.env.REACT_APP_WETH_CONTRACT_ADDRESS;
      delete process.env.REACT_APP_CHAIN_ID;
      
      const newService = new ZamaRelayerService();
      const config = newService.getConfig();
      
      expect(config).toEqual({
        relayerUrl: 'https://relayer.zama.ai',
        contractAddress: '',
        chainId: 8009,
      });
    });
  });

  describe('initialize', () => {
    it('should initialize successfully with default config', async () => {
      mockRelayerSDK.ping.mockResolvedValue(true);
      
      await relayerService.initialize();
      
      expect(relayerService.isReady()).toBe(true);
      expect(mockRelayerSDK.ping).toHaveBeenCalledOnce();
    });

    it('should initialize with custom config', async () => {
      mockRelayerSDK.ping.mockResolvedValue(true);
      
      await relayerService.initialize(mockConfig);
      
      expect(relayerService.getConfig()).toEqual(mockConfig);
      expect(relayerService.isReady()).toBe(true);
    });

    it('should throw error when relayer URL is missing', async () => {
      await expect(
        relayerService.initialize({ relayerUrl: '' })
      ).rejects.toThrow('Relayer URL is required');
    });

    it('should throw error when ping fails', async () => {
      mockRelayerSDK.ping.mockRejectedValue(new Error('Connection failed'));
      
      await expect(
        relayerService.initialize(mockConfig)
      ).rejects.toThrow('Relayer initialization failed: Connection failed');
    });
  });

  describe('isReady', () => {
    it('should return false when not initialized', () => {
      expect(relayerService.isReady()).toBe(false);
    });

    it('should return true when initialized', async () => {
      mockRelayerSDK.ping.mockResolvedValue(true);
      
      await relayerService.initialize(mockConfig);
      
      expect(relayerService.isReady()).toBe(true);
    });
  });

  describe('encryptValue', () => {
    const userAddress = '0x1234567890123456789012345678901234567890';
    const mockEncryptionResult = {
      encryptedValue: '0xencrypted123',
      proof: '0xproof123',
    };

    beforeEach(async () => {
      mockRelayerSDK.ping.mockResolvedValue(true);
      await relayerService.initialize(mockConfig);
    });

    it('should encrypt a bigint value successfully', async () => {
      mockRelayerSDK.encrypt.mockResolvedValue(mockEncryptionResult);
      
      const result = await relayerService.encryptValue(BigInt(100), userAddress);
      
      expect(result).toEqual(mockEncryptionResult);
      expect(mockRelayerSDK.encrypt).toHaveBeenCalledWith({
        value: BigInt(100),
        userAddress,
        contractAddress: mockConfig.contractAddress,
      });
    });

    it('should encrypt a number value successfully', async () => {
      mockRelayerSDK.encrypt.mockResolvedValue(mockEncryptionResult);
      
      const result = await relayerService.encryptValue(100, userAddress);
      
      expect(result).toEqual(mockEncryptionResult);
      expect(mockRelayerSDK.encrypt).toHaveBeenCalledWith({
        value: BigInt(100),
        userAddress,
        contractAddress: mockConfig.contractAddress,
      });
    });

    it('should encrypt a string value successfully', async () => {
      mockRelayerSDK.encrypt.mockResolvedValue(mockEncryptionResult);
      
      const result = await relayerService.encryptValue('100', userAddress);
      
      expect(result).toEqual(mockEncryptionResult);
      expect(mockRelayerSDK.encrypt).toHaveBeenCalledWith({
        value: BigInt(100),
        userAddress,
        contractAddress: mockConfig.contractAddress,
      });
    });

    it('should throw error when not initialized', async () => {
      const uninitializedService = new ZamaRelayerService();
      
      await expect(
        uninitializedService.encryptValue(100, userAddress)
      ).rejects.toThrow('Relayer not initialized');
    });

    it('should throw error when encryption fails', async () => {
      mockRelayerSDK.encrypt.mockRejectedValue(new Error('Encryption failed'));
      
      await expect(
        relayerService.encryptValue(100, userAddress)
      ).rejects.toThrow('Encryption failed: Encryption failed');
    });
  });

  describe('decryptValue', () => {
    const userAddress = '0x1234567890123456789012345678901234567890';
    const encryptedValue = '0xencrypted123';
    const mockDecryptionResult = {
      decryptedValue: '100',
      proof: '0xproof123',
    };

    beforeEach(async () => {
      mockRelayerSDK.ping.mockResolvedValue(true);
      await relayerService.initialize(mockConfig);
    });

    it('should decrypt a value successfully', async () => {
      mockRelayerSDK.decrypt.mockResolvedValue(mockDecryptionResult);
      
      const result = await relayerService.decryptValue(encryptedValue, userAddress);
      
      expect(result).toEqual({
        decryptedValue: BigInt(100),
        proof: '0xproof123',
      });
      expect(mockRelayerSDK.decrypt).toHaveBeenCalledWith({
        encryptedValue,
        userAddress,
        contractAddress: mockConfig.contractAddress,
      });
    });

    it('should decrypt with custom contract address', async () => {
      const customContractAddress = '0xcustom123';
      mockRelayerSDK.decrypt.mockResolvedValue(mockDecryptionResult);
      
      await relayerService.decryptValue(encryptedValue, userAddress, customContractAddress);
      
      expect(mockRelayerSDK.decrypt).toHaveBeenCalledWith({
        encryptedValue,
        userAddress,
        contractAddress: customContractAddress,
      });
    });

    it('should throw error when not initialized', async () => {
      const uninitializedService = new ZamaRelayerService();
      
      await expect(
        uninitializedService.decryptValue(encryptedValue, userAddress)
      ).rejects.toThrow('Relayer not initialized');
    });

    it('should throw error when decryption fails', async () => {
      mockRelayerSDK.decrypt.mockRejectedValue(new Error('Decryption failed'));
      
      await expect(
        relayerService.decryptValue(encryptedValue, userAddress)
      ).rejects.toThrow('Decryption failed: Decryption failed');
    });
  });

  describe('requestBalanceDecryption', () => {
    const userAddress = '0x1234567890123456789012345678901234567890';
    const mockResult = { encryptedValue: '0xencrypted123' };

    beforeEach(async () => {
      mockRelayerSDK.ping.mockResolvedValue(true);
      await relayerService.initialize(mockConfig);
    });

    it('should request balance decryption successfully', async () => {
      mockRelayerSDK.requestDecryption.mockResolvedValue(mockResult);
      
      const result = await relayerService.requestBalanceDecryption(userAddress);
      
      expect(result).toBe('0xencrypted123');
      expect(mockRelayerSDK.requestDecryption).toHaveBeenCalledWith({
        userAddress,
        contractAddress: mockConfig.contractAddress,
        functionName: 'requestBalanceDecryption',
        args: [userAddress],
      });
    });

    it('should request balance decryption with custom contract address', async () => {
      const customContractAddress = '0xcustom123';
      mockRelayerSDK.requestDecryption.mockResolvedValue(mockResult);
      
      await relayerService.requestBalanceDecryption(userAddress, customContractAddress);
      
      expect(mockRelayerSDK.requestDecryption).toHaveBeenCalledWith({
        userAddress,
        contractAddress: customContractAddress,
        functionName: 'requestBalanceDecryption',
        args: [userAddress],
      });
    });

    it('should throw error when not initialized', async () => {
      const uninitializedService = new ZamaRelayerService();
      
      await expect(
        uninitializedService.requestBalanceDecryption(userAddress)
      ).rejects.toThrow('Relayer not initialized');
    });
  });

  describe('getStatus', () => {
    const mockStatus = {
      healthy: true,
      version: '1.0.0',
      chainId: 8009,
      supportedOperations: ['encrypt', 'decrypt'],
    };

    beforeEach(async () => {
      mockRelayerSDK.ping.mockResolvedValue(true);
      await relayerService.initialize(mockConfig);
    });

    it('should get status successfully', async () => {
      mockRelayerSDK.getStatus.mockResolvedValue(mockStatus);
      
      const result = await relayerService.getStatus();
      
      expect(result).toEqual({
        isHealthy: true,
        version: '1.0.0',
        chainId: 8009,
        supportedOperations: ['encrypt', 'decrypt'],
      });
    });

    it('should handle missing supportedOperations', async () => {
      const statusWithoutOperations = { ...mockStatus };
      delete statusWithoutOperations.supportedOperations;
      mockRelayerSDK.getStatus.mockResolvedValue(statusWithoutOperations);
      
      const result = await relayerService.getStatus();
      
      expect(result.supportedOperations).toEqual([]);
    });

    it('should throw error when not initialized', async () => {
      const uninitializedService = new ZamaRelayerService();
      
      await expect(
        uninitializedService.getStatus()
      ).rejects.toThrow('Relayer not initialized');
    });
  });  desc
ribe('batchEncrypt', () => {
    const values = [
      { value: BigInt(100), userAddress: '0x1234567890123456789012345678901234567890' },
      { value: 200, userAddress: '0x2345678901234567890123456789012345678901' },
      { value: '300', userAddress: '0x3456789012345678901234567890123456789012' },
    ];
    const mockEncryptionResults = [
      { encryptedValue: '0xencrypted1', proof: '0xproof1' },
      { encryptedValue: '0xencrypted2', proof: '0xproof2' },
      { encryptedValue: '0xencrypted3', proof: '0xproof3' },
    ];

    beforeEach(async () => {
      mockRelayerSDK.ping.mockResolvedValue(true);
      await relayerService.initialize(mockConfig);
    });

    it('should batch encrypt multiple values successfully', async () => {
      mockRelayerSDK.encrypt
        .mockResolvedValueOnce(mockEncryptionResults[0])
        .mockResolvedValueOnce(mockEncryptionResults[1])
        .mockResolvedValueOnce(mockEncryptionResults[2]);
      
      const results = await relayerService.batchEncrypt(values);
      
      expect(results).toEqual(mockEncryptionResults);
      expect(mockRelayerSDK.encrypt).toHaveBeenCalledTimes(3);
    });

    it('should throw error when not initialized', async () => {
      const uninitializedService = new ZamaRelayerService();
      
      await expect(
        uninitializedService.batchEncrypt(values)
      ).rejects.toThrow('Relayer not initialized');
    });

    it('should handle partial failures in batch encryption', async () => {
      mockRelayerSDK.encrypt
        .mockResolvedValueOnce(mockEncryptionResults[0])
        .mockRejectedValueOnce(new Error('Encryption failed'))
        .mockResolvedValueOnce(mockEncryptionResults[2]);
      
      await expect(
        relayerService.batchEncrypt(values)
      ).rejects.toThrow('Batch encryption failed');
    });
  });

  describe('batchDecrypt', () => {
    const encryptedValues = [
      { encryptedValue: '0xencrypted1', userAddress: '0x1234567890123456789012345678901234567890' },
      { encryptedValue: '0xencrypted2', userAddress: '0x2345678901234567890123456789012345678901' },
      { encryptedValue: '0xencrypted3', userAddress: '0x3456789012345678901234567890123456789012' },
    ];
    const mockDecryptionResults = [
      { decryptedValue: '100', proof: '0xproof1' },
      { decryptedValue: '200', proof: '0xproof2' },
      { decryptedValue: '300', proof: '0xproof3' },
    ];

    beforeEach(async () => {
      mockRelayerSDK.ping.mockResolvedValue(true);
      await relayerService.initialize(mockConfig);
    });

    it('should batch decrypt multiple values successfully', async () => {
      mockRelayerSDK.decrypt
        .mockResolvedValueOnce(mockDecryptionResults[0])
        .mockResolvedValueOnce(mockDecryptionResults[1])
        .mockResolvedValueOnce(mockDecryptionResults[2]);
      
      const results = await relayerService.batchDecrypt(encryptedValues);
      
      expect(results).toEqual([
        { decryptedValue: BigInt(100), proof: '0xproof1' },
        { decryptedValue: BigInt(200), proof: '0xproof2' },
        { decryptedValue: BigInt(300), proof: '0xproof3' },
      ]);
      expect(mockRelayerSDK.decrypt).toHaveBeenCalledTimes(3);
    });

    it('should batch decrypt with custom contract address', async () => {
      const customContractAddress = '0xcustom123';
      mockRelayerSDK.decrypt.mockResolvedValue(mockDecryptionResults[0]);
      
      await relayerService.batchDecrypt([encryptedValues[0]], customContractAddress);
      
      expect(mockRelayerSDK.decrypt).toHaveBeenCalledWith({
        encryptedValue: '0xencrypted1',
        userAddress: '0x1234567890123456789012345678901234567890',
        contractAddress: customContractAddress,
      });
    });

    it('should throw error when not initialized', async () => {
      const uninitializedService = new ZamaRelayerService();
      
      await expect(
        uninitializedService.batchDecrypt(encryptedValues)
      ).rejects.toThrow('Relayer not initialized');
    });
  });

  describe('updateConfig', () => {
    beforeEach(async () => {
      mockRelayerSDK.ping.mockResolvedValue(true);
      await relayerService.initialize(mockConfig);
    });

    it('should update config and reinitialize when already initialized', async () => {
      const newConfig = { relayerUrl: 'https://new-relayer.zama.ai' };
      
      relayerService.updateConfig(newConfig);
      
      const updatedConfig = relayerService.getConfig();
      expect(updatedConfig?.relayerUrl).toBe('https://new-relayer.zama.ai');
      expect(updatedConfig?.contractAddress).toBe(mockConfig.contractAddress);
      expect(updatedConfig?.chainId).toBe(mockConfig.chainId);
    });

    it('should update config without reinitializing when not initialized', () => {
      const uninitializedService = new ZamaRelayerService();
      const newConfig = { chainId: 9999 };
      
      uninitializedService.updateConfig(newConfig);
      
      const updatedConfig = uninitializedService.getConfig();
      expect(updatedConfig?.chainId).toBe(9999);
    });
  });

  describe('getConfig', () => {
    it('should return current configuration', () => {
      const config = relayerService.getConfig();
      
      expect(config).toBeDefined();
      expect(config?.relayerUrl).toBeDefined();
      expect(config?.contractAddress).toBeDefined();
      expect(config?.chainId).toBeDefined();
    });
  });

  describe('cleanup', () => {
    beforeEach(async () => {
      mockRelayerSDK.ping.mockResolvedValue(true);
      await relayerService.initialize(mockConfig);
    });

    it('should cleanup resources successfully', async () => {
      mockRelayerSDK.disconnect.mockResolvedValue(undefined);
      
      await relayerService.cleanup();
      
      expect(mockRelayerSDK.disconnect).toHaveBeenCalledOnce();
      expect(relayerService.isReady()).toBe(false);
    });

    it('should handle cleanup errors gracefully', async () => {
      mockRelayerSDK.disconnect.mockRejectedValue(new Error('Disconnect failed'));
      
      await expect(relayerService.cleanup()).resolves.not.toThrow();
      expect(relayerService.isReady()).toBe(false);
    });

    it('should cleanup when relayer is null', async () => {
      const uninitializedService = new ZamaRelayerService();
      
      await expect(uninitializedService.cleanup()).resolves.not.toThrow();
    });
  });

  describe('Error Handling', () => {
    beforeEach(async () => {
      mockRelayerSDK.ping.mockResolvedValue(true);
      await relayerService.initialize(mockConfig);
    });

    it('should handle unknown errors gracefully', async () => {
      mockRelayerSDK.encrypt.mockRejectedValue('Unknown error');
      
      await expect(
        relayerService.encryptValue(100, '0x123')
      ).rejects.toThrow('Encryption failed: Unknown error');
    });

    it('should handle null/undefined errors', async () => {
      mockRelayerSDK.decrypt.mockRejectedValue(null);
      
      await expect(
        relayerService.decryptValue('0x123', '0x456')
      ).rejects.toThrow('Decryption failed: Unknown error');
    });
  });

  describe('Integration Tests', () => {
    it('should perform full encrypt-decrypt cycle', async () => {
      mockRelayerSDK.ping.mockResolvedValue(true);
      mockRelayerSDK.encrypt.mockResolvedValue({
        encryptedValue: '0xencrypted123',
        proof: '0xproof123',
      });
      mockRelayerSDK.decrypt.mockResolvedValue({
        decryptedValue: '100',
        proof: '0xproof123',
      });
      
      await relayerService.initialize(mockConfig);
      
      const userAddress = '0x1234567890123456789012345678901234567890';
      const originalValue = BigInt(100);
      
      // Encrypt
      const encryptResult = await relayerService.encryptValue(originalValue, userAddress);
      expect(encryptResult.encryptedValue).toBe('0xencrypted123');
      
      // Decrypt
      const decryptResult = await relayerService.decryptValue(
        encryptResult.encryptedValue,
        userAddress
      );
      expect(decryptResult.decryptedValue).toBe(originalValue);
    });

    it('should handle service lifecycle correctly', async () => {
      mockRelayerSDK.ping.mockResolvedValue(true);
      mockRelayerSDK.getStatus.mockResolvedValue({
        healthy: true,
        version: '1.0.0',
        chainId: 8009,
        supportedOperations: ['encrypt', 'decrypt'],
      });
      mockRelayerSDK.disconnect.mockResolvedValue(undefined);
      
      // Initialize
      await relayerService.initialize(mockConfig);
      expect(relayerService.isReady()).toBe(true);
      
      // Check status
      const status = await relayerService.getStatus();
      expect(status.isHealthy).toBe(true);
      
      // Cleanup
      await relayerService.cleanup();
      expect(relayerService.isReady()).toBe(false);
    });
  });
});