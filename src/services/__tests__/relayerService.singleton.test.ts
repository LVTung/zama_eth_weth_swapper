import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';

// Mock the RelayerSDK before importing
const mockRelayerSDK = {
  ping: vi.fn(),
  encrypt: vi.fn(),
  decrypt: vi.fn(),
  requestDecryption: vi.fn(),
  getStatus: vi.fn(),
  disconnect: vi.fn(),
};

vi.mock('@zama-fhe/relayer-sdk', () => ({
  RelayerSDK: vi.fn().mockImplementation(() => mockRelayerSDK),
}));

// Import after mocking
import { relayerService } from '../relayerService';

describe('relayerService Singleton', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    
    // Reset environment variables
    process.env.REACT_APP_RELAYER_URL = 'https://relayer.zama.ai';
    process.env.REACT_APP_WETH_CONTRACT_ADDRESS = '0xabcdef1234567890';
    process.env.REACT_APP_CHAIN_ID = '8009';
  });

  afterEach(async () => {
    await relayerService.cleanup();
  });

  it('should be a singleton instance', () => {
    const { relayerService: anotherImport } = require('../relayerService');
    
    expect(relayerService).toBe(anotherImport);
  });

  it('should maintain state across imports', async () => {
    mockRelayerSDK.ping.mockResolvedValue(true);
    
    await relayerService.initialize({
      relayerUrl: 'https://test-relayer.zama.ai',
      contractAddress: '0x1234567890123456789012345678901234567890',
      chainId: 8009,
    });
    
    expect(relayerService.isReady()).toBe(true);
    
    // Import again and check state
    const { relayerService: reimported } = require('../relayerService');
    expect(reimported.isReady()).toBe(true);
    expect(reimported.getConfig()?.relayerUrl).toBe('https://test-relayer.zama.ai');
  });

  it('should handle concurrent initialization attempts', async () => {
    mockRelayerSDK.ping.mockResolvedValue(true);
    
    const config = {
      relayerUrl: 'https://test-relayer.zama.ai',
      contractAddress: '0x1234567890123456789012345678901234567890',
      chainId: 8009,
    };
    
    // Start multiple initialization attempts concurrently
    const promises = [
      relayerService.initialize(config),
      relayerService.initialize(config),
      relayerService.initialize(config),
    ];
    
    await Promise.all(promises);
    
    expect(relayerService.isReady()).toBe(true);
    // Ping should be called at least once, but exact count depends on timing
    expect(mockRelayerSDK.ping).toHaveBeenCalled();
  });

  it('should persist configuration updates', () => {
    const initialConfig = relayerService.getConfig();
    
    relayerService.updateConfig({
      chainId: 9999,
      relayerUrl: 'https://updated-relayer.zama.ai',
    });
    
    const updatedConfig = relayerService.getConfig();
    expect(updatedConfig?.chainId).toBe(9999);
    expect(updatedConfig?.relayerUrl).toBe('https://updated-relayer.zama.ai');
    expect(updatedConfig?.contractAddress).toBe(initialConfig?.contractAddress);
  });
});