// Tests for FHE utility functions
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { 
  FHE_CONFIG, 
  FHEError, 
  isFHEInstanceReady, 
  withFHEErrorHandling 
} from '../fhe';

// Mock the @zama-fhe/relayer-sdk
vi.mock('@zama-fhe/relayer-sdk/web', () => ({
  createFhevmInstance: vi.fn(),
}));

describe('FHE Utilities', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('FHE_CONFIG', () => {
    it('should have correct Sepolia configuration', () => {
      expect(FHE_CONFIG.chainId).toBe(11155111);
      expect(FHE_CONFIG.gatewayUrl).toBe('https://gateway.sepolia.zama.ai');
      expect(FHE_CONFIG.aclAddress).toBeTruthy();
      expect(FHE_CONFIG.kmsVerifierAddress).toBeTruthy();
    });
  });

  describe('isFHEInstanceReady', () => {
    it('should return false for null instance', () => {
      expect(isFHEInstanceReady(null)).toBe(false);
    });

    it('should return false for instance without encrypt64 method', () => {
      const mockInstance = {} as any;
      expect(isFHEInstanceReady(mockInstance)).toBe(false);
    });

    it('should return true for valid instance', () => {
      const mockInstance = {
        encrypt64: vi.fn(),
      } as any;
      expect(isFHEInstanceReady(mockInstance)).toBe(true);
    });
  });

  describe('FHEError', () => {
    it('should create error with message', () => {
      const error = new FHEError('Test error');
      expect(error.message).toBe('Test error');
      expect(error.name).toBe('FHEError');
    });

    it('should create error with cause', () => {
      const cause = new Error('Original error');
      const error = new FHEError('Test error', cause);
      expect(error.cause).toBe(cause);
    });
  });

  describe('withFHEErrorHandling', () => {
    it('should return result on success', async () => {
      const operation = vi.fn().mockResolvedValue('success');
      const result = await withFHEErrorHandling(operation, 'Test operation');
      expect(result).toBe('success');
      expect(operation).toHaveBeenCalledOnce();
    });

    it('should throw FHEError on failure', async () => {
      const originalError = new Error('Original error');
      const operation = vi.fn().mockRejectedValue(originalError);
      
      await expect(
        withFHEErrorHandling(operation, 'Test operation')
      ).rejects.toThrow(FHEError);
      
      try {
        await withFHEErrorHandling(operation, 'Test operation');
      } catch (error) {
        expect(error).toBeInstanceOf(FHEError);
        expect((error as FHEError).message).toBe('Test operation');
        expect((error as FHEError).cause).toBe(originalError);
      }
    });
  });
});