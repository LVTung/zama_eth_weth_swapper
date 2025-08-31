import { renderHook, act, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import React from 'react';
import { useEncryptedBalance } from '../useEncryptedBalance';
import { FHEProvider } from '../../providers/FHEProvider';
import { createFHEInstance } from '../../utils/fhe';

// Mock the FHE utilities
vi.mock('../../utils/fhe', () => ({
  createFHEInstance: vi.fn(),
  FHEError: class FHEError extends Error {
    constructor(message: string, public readonly cause?: unknown) {
      super(message);
      this.name = 'FHEError';
    }
  }
}));

// Mock WETH contract address
vi.mock('../../contracts/WETH', () => ({
  WETH_ADDRESS: '0x1234567890123456789012345678901234567890'
}));

// Mock FHE instance
const mockFHEInstance = {
  createEncryptedInput: vi.fn(),
  getPublicKey: vi.fn(),
};

// Mock FHE operations
const mockDecryptValue = vi.fn();

// Mock the FHE operations hook
vi.mock('../../providers/FHEProvider', async () => {
  const actual = await vi.importActual('../../providers/FHEProvider');
  return {
    ...actual,
    useFHEOperations: () => ({
      decryptValue: mockDecryptValue,
      encryptValue: vi.fn(),
      getPublicKey: vi.fn(),
      isReady: true,
      error: null,
    })
  };
});

// Wrapper component for testing hooks with FHE context
function createWrapper() {
  return function Wrapper({ children }: { children: React.ReactNode }) {
    return <FHEProvider>{children}</FHEProvider>;
  };
}

describe('useEncryptedBalance', () => {
  const testUserAddress = '0xabcdef1234567890abcdef1234567890abcdef12' as const;
  const testEncryptedBalance = 'encrypted_balance_data_123';

  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(createFHEInstance).mockResolvedValue(mockFHEInstance as any);
    mockDecryptValue.mockReset();
  });

  describe('Initial State', () => {
    it('should initialize with default state', async () => {
      const { result } = renderHook(() => useEncryptedBalance(testUserAddress), {
        wrapper: createWrapper()
      });

      expect(result.current.encryptedBalance).toBeNull();
      expect(result.current.decryptedBalance).toBeNull();
      expect(result.current.isDecrypting).toBe(false);
      expect(result.current.decryptionError).toBeNull();
      expect(result.current.hasAccess).toBe(false);
      expect(result.current.canDecrypt).toBe(false);
    });

    it('should reset state when user address changes', async () => {
      const { result, rerender } = renderHook(
        ({ userAddress }) => useEncryptedBalance(userAddress),
        {
          wrapper: createWrapper(),
          initialProps: { userAddress: testUserAddress }
        }
      );

      // Set some state
      act(() => {
        result.current.updateEncryptedBalance(testEncryptedBalance);
      });

      expect(result.current.encryptedBalance).toBe(testEncryptedBalance);

      // Change user address
      rerender({ userAddress: undefined });

      expect(result.current.encryptedBalance).toBeNull();
      expect(result.current.decryptedBalance).toBeNull();
      expect(result.current.hasAccess).toBe(false);
    });

    it('should reset state when user address becomes undefined', async () => {
      const { result, rerender } = renderHook(
        ({ userAddress }) => useEncryptedBalance(userAddress),
        {
          wrapper: createWrapper(),
          initialProps: { userAddress: testUserAddress }
        }
      );

      // Set some state
      act(() => {
        result.current.updateEncryptedBalance(testEncryptedBalance);
      });

      // Remove user address
      rerender({ userAddress: undefined });

      expect(result.current.encryptedBalance).toBeNull();
      expect(result.current.decryptedBalance).toBeNull();
      expect(result.current.decryptionError).toBeNull();
      expect(result.current.hasAccess).toBe(false);
    });
  });

  describe('Encrypted Balance Management', () => {
    it('should update encrypted balance without decryption', async () => {
      const { result } = renderHook(() => useEncryptedBalance(testUserAddress), {
        wrapper: createWrapper()
      });

      act(() => {
        result.current.updateEncryptedBalance(testEncryptedBalance);
      });

      expect(result.current.encryptedBalance).toBe(testEncryptedBalance);
      expect(result.current.decryptedBalance).toBeNull();
      expect(result.current.hasAccess).toBe(false);
      expect(result.current.decryptionError).toBeNull();
    });

    it('should clear balance state', async () => {
      const { result } = renderHook(() => useEncryptedBalance(testUserAddress), {
        wrapper: createWrapper()
      });

      // Set some state first
      act(() => {
        result.current.updateEncryptedBalance(testEncryptedBalance);
      });

      // Clear state
      act(() => {
        result.current.clearBalance();
      });

      expect(result.current.encryptedBalance).toBeNull();
      expect(result.current.decryptedBalance).toBeNull();
      expect(result.current.isDecrypting).toBe(false);
      expect(result.current.decryptionError).toBeNull();
      expect(result.current.hasAccess).toBe(false);
    });

    it('should determine canDecrypt correctly', async () => {
      const { result } = renderHook(() => useEncryptedBalance(testUserAddress), {
        wrapper: createWrapper()
      });

      // Wait for FHE to be ready
      await waitFor(() => {
        expect(result.current.fheReady).toBe(true);
      });

      // Initially cannot decrypt (no encrypted balance)
      expect(result.current.canDecrypt).toBe(false);

      // Add encrypted balance
      act(() => {
        result.current.updateEncryptedBalance(testEncryptedBalance);
      });

      // Now should be able to decrypt
      expect(result.current.canDecrypt).toBe(true);
    });

    it('should not allow decryption without user address', async () => {
      const { result } = renderHook(() => useEncryptedBalance(undefined), {
        wrapper: createWrapper()
      });

      // Wait for FHE to be ready
      await waitFor(() => {
        expect(result.current.fheReady).toBe(true);
      });

      // Add encrypted balance
      act(() => {
        result.current.updateEncryptedBalance(testEncryptedBalance);
      });

      // Should not be able to decrypt without user address
      expect(result.current.canDecrypt).toBe(false);
    });
  });

  describe('Balance Decryption', () => {
    it('should successfully decrypt balance', async () => {
      const decryptedValue = BigInt(1000000000000000000); // 1 ETH in wei
      mockDecryptValue.mockResolvedValue(decryptedValue);

      const { result } = renderHook(() => useEncryptedBalance(testUserAddress), {
        wrapper: createWrapper()
      });

      // Wait for FHE to be ready
      await waitFor(() => {
        expect(result.current.fheReady).toBe(true);
      });

      // Set encrypted balance
      act(() => {
        result.current.updateEncryptedBalance(testEncryptedBalance);
      });

      // Decrypt balance
      await act(async () => {
        await result.current.decryptBalance(testEncryptedBalance);
      });

      expect(result.current.decryptedBalance).toBe(decryptedValue);
      expect(result.current.hasAccess).toBe(true);
      expect(result.current.isDecrypting).toBe(false);
      expect(result.current.decryptionError).toBeNull();
      expect(mockDecryptValue).toHaveBeenCalledWith(
        testEncryptedBalance,
        '0x1234567890123456789012345678901234567890',
        testUserAddress
      );
    });

    it('should handle decryption errors', async () => {
      const errorMessage = 'Decryption failed';
      mockDecryptValue.mockRejectedValue(new Error(errorMessage));

      const { result } = renderHook(() => useEncryptedBalance(testUserAddress), {
        wrapper: createWrapper()
      });

      // Wait for FHE to be ready
      await waitFor(() => {
        expect(result.current.fheReady).toBe(true);
      });

      // Decrypt balance (should fail)
      await act(async () => {
        await result.current.decryptBalance(testEncryptedBalance);
      });

      expect(result.current.decryptedBalance).toBeNull();
      expect(result.current.hasAccess).toBe(false);
      expect(result.current.isDecrypting).toBe(false);
      expect(result.current.decryptionError).toBe(errorMessage);
    });

    it('should show loading state during decryption', async () => {
      let resolveDecryption: (value: bigint) => void;
      const decryptionPromise = new Promise<bigint>(resolve => {
        resolveDecryption = resolve;
      });
      mockDecryptValue.mockReturnValue(decryptionPromise);

      const { result } = renderHook(() => useEncryptedBalance(testUserAddress), {
        wrapper: createWrapper()
      });

      // Wait for FHE to be ready
      await waitFor(() => {
        expect(result.current.fheReady).toBe(true);
      });

      // Start decryption
      act(() => {
        result.current.decryptBalance(testEncryptedBalance);
      });

      // Should be in loading state
      expect(result.current.isDecrypting).toBe(true);
      expect(result.current.decryptionError).toBeNull();

      // Complete decryption
      act(() => {
        resolveDecryption!(BigInt(500));
      });

      await waitFor(() => {
        expect(result.current.isDecrypting).toBe(false);
      });

      expect(result.current.decryptedBalance).toBe(BigInt(500));
      expect(result.current.hasAccess).toBe(true);
    });

    it('should handle decryption without user address', async () => {
      const { result } = renderHook(() => useEncryptedBalance(undefined), {
        wrapper: createWrapper()
      });

      // Wait for FHE to be ready
      await waitFor(() => {
        expect(result.current.fheReady).toBe(true);
      });

      // Try to decrypt without user address
      await act(async () => {
        await result.current.decryptBalance(testEncryptedBalance);
      });

      expect(result.current.decryptionError).toBe('FHE not ready or user not connected');
      expect(result.current.hasAccess).toBe(false);
      expect(mockDecryptValue).not.toHaveBeenCalled();
    });

    it('should handle decryption when FHE operations not ready', async () => {
      // Mock FHE operations as not ready
      vi.doMock('../../providers/FHEProvider', async () => {
        const actual = await vi.importActual('../../providers/FHEProvider');
        return {
          ...actual,
          useFHEOperations: () => ({
            decryptValue: mockDecryptValue,
            encryptValue: vi.fn(),
            getPublicKey: vi.fn(),
            isReady: false, // Not ready
            error: null,
          })
        };
      });

      const { result } = renderHook(() => useEncryptedBalance(testUserAddress), {
        wrapper: createWrapper()
      });

      // Try to decrypt when operations not ready
      await act(async () => {
        await result.current.decryptBalance(testEncryptedBalance);
      });

      expect(result.current.decryptionError).toBe('FHE not ready or user not connected');
      expect(mockDecryptValue).not.toHaveBeenCalled();
    });
  });

  describe('Error Handling', () => {
    it('should handle FHE initialization errors', async () => {
      const fheError = 'FHE initialization failed';
      vi.mocked(createFHEInstance).mockRejectedValue(new Error(fheError));

      const { result } = renderHook(() => useEncryptedBalance(testUserAddress), {
        wrapper: createWrapper()
      });

      await waitFor(() => {
        expect(result.current.fheError).toBe('Failed to initialize FHE');
      });

      expect(result.current.fheReady).toBe(false);
      expect(result.current.canDecrypt).toBe(false);
    });

    it('should clear decryption error when updating encrypted balance', async () => {
      const { result } = renderHook(() => useEncryptedBalance(testUserAddress), {
        wrapper: createWrapper()
      });

      // Wait for FHE to be ready
      await waitFor(() => {
        expect(result.current.fheReady).toBe(true);
      });

      // Cause a decryption error
      mockDecryptValue.mockRejectedValue(new Error('Decryption failed'));
      await act(async () => {
        await result.current.decryptBalance(testEncryptedBalance);
      });

      expect(result.current.decryptionError).toBe('Decryption failed');

      // Update encrypted balance should clear error
      act(() => {
        result.current.updateEncryptedBalance('new_encrypted_balance');
      });

      expect(result.current.decryptionError).toBeNull();
    });

    it('should handle non-Error objects in decryption', async () => {
      mockDecryptValue.mockRejectedValue('String error');

      const { result } = renderHook(() => useEncryptedBalance(testUserAddress), {
        wrapper: createWrapper()
      });

      // Wait for FHE to be ready
      await waitFor(() => {
        expect(result.current.fheReady).toBe(true);
      });

      await act(async () => {
        await result.current.decryptBalance(testEncryptedBalance);
      });

      expect(result.current.decryptionError).toBe('Decryption failed');
    });
  });

  describe('State Consistency', () => {
    it('should maintain consistent state during multiple operations', async () => {
      const { result } = renderHook(() => useEncryptedBalance(testUserAddress), {
        wrapper: createWrapper()
      });

      // Wait for FHE to be ready
      await waitFor(() => {
        expect(result.current.fheReady).toBe(true);
      });

      // Update encrypted balance
      act(() => {
        result.current.updateEncryptedBalance(testEncryptedBalance);
      });

      expect(result.current.encryptedBalance).toBe(testEncryptedBalance);
      expect(result.current.decryptedBalance).toBeNull();
      expect(result.current.hasAccess).toBe(false);

      // Successful decryption
      mockDecryptValue.mockResolvedValue(BigInt(1000));
      await act(async () => {
        await result.current.decryptBalance(testEncryptedBalance);
      });

      expect(result.current.encryptedBalance).toBe(testEncryptedBalance);
      expect(result.current.decryptedBalance).toBe(BigInt(1000));
      expect(result.current.hasAccess).toBe(true);

      // Clear balance
      act(() => {
        result.current.clearBalance();
      });

      expect(result.current.encryptedBalance).toBeNull();
      expect(result.current.decryptedBalance).toBeNull();
      expect(result.current.hasAccess).toBe(false);
    });

    it('should handle rapid state changes', async () => {
      const { result } = renderHook(() => useEncryptedBalance(testUserAddress), {
        wrapper: createWrapper()
      });

      // Wait for FHE to be ready
      await waitFor(() => {
        expect(result.current.fheReady).toBe(true);
      });

      // Rapid updates
      act(() => {
        result.current.updateEncryptedBalance('balance1');
        result.current.updateEncryptedBalance('balance2');
        result.current.updateEncryptedBalance('balance3');
      });

      expect(result.current.encryptedBalance).toBe('balance3');
      expect(result.current.decryptedBalance).toBeNull();
      expect(result.current.hasAccess).toBe(false);
    });
  });
});