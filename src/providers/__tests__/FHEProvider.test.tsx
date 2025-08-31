import React from 'react';
import { render, screen, waitFor, act } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { FHEProvider, useFHE, useFHEOperations } from '../FHEProvider';
import { createFHEInstance, FHEError } from '../../utils/fhe';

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

// Mock FHE instance
const mockFHEInstance = {
  createEncryptedInput: vi.fn(),
  getPublicKey: vi.fn(),
};

// Test component that uses FHE context
function TestComponent() {
  const { fheInstance, isLoading, error, isReady, reinitialize } = useFHE();
  
  return (
    <div>
      <div data-testid="fhe-instance">{fheInstance ? 'present' : 'null'}</div>
      <div data-testid="is-loading">{isLoading.toString()}</div>
      <div data-testid="error">{error || 'no-error'}</div>
      <div data-testid="is-ready">{isReady.toString()}</div>
      <button onClick={reinitialize} data-testid="reinitialize">Reinitialize</button>
    </div>
  );
}

// Test component that uses FHE operations
function TestOperationsComponent() {
  const { encryptValue, decryptValue, getPublicKey, isReady, error } = useFHEOperations();
  
  const handleEncrypt = async () => {
    try {
      await encryptValue(100, '0x123', '0x456');
    } catch (err) {
      // Handle error
    }
  };

  const handleDecrypt = async () => {
    try {
      await decryptValue('encrypted', '0x123', '0x456');
    } catch (err) {
      // Handle error
    }
  };

  const handleGetPublicKey = () => {
    try {
      getPublicKey();
    } catch (err) {
      // Handle error
    }
  };
  
  return (
    <div>
      <div data-testid="operations-ready">{isReady.toString()}</div>
      <div data-testid="operations-error">{error || 'no-error'}</div>
      <button onClick={handleEncrypt} data-testid="encrypt">Encrypt</button>
      <button onClick={handleDecrypt} data-testid="decrypt">Decrypt</button>
      <button onClick={handleGetPublicKey} data-testid="get-key">Get Key</button>
    </div>
  );
}

describe('FHEProvider', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    // Reset mock implementations
    vi.mocked(createFHEInstance).mockReset();
    mockFHEInstance.createEncryptedInput.mockReset();
    mockFHEInstance.getPublicKey.mockReset();
  });

  afterEach(() => {
    vi.clearAllTimers();
  });

  describe('FHE Context Provider', () => {
    it('should initialize FHE instance on mount', async () => {
      vi.mocked(createFHEInstance).mockResolvedValue(mockFHEInstance as any);

      render(
        <FHEProvider>
          <TestComponent />
        </FHEProvider>
      );

      // Initially loading
      expect(screen.getByTestId('is-loading')).toHaveTextContent('true');
      expect(screen.getByTestId('fhe-instance')).toHaveTextContent('null');
      expect(screen.getByTestId('is-ready')).toHaveTextContent('false');

      // Wait for initialization
      await waitFor(() => {
        expect(screen.getByTestId('is-loading')).toHaveTextContent('false');
      });

      expect(screen.getByTestId('fhe-instance')).toHaveTextContent('present');
      expect(screen.getByTestId('is-ready')).toHaveTextContent('true');
      expect(screen.getByTestId('error')).toHaveTextContent('no-error');
      expect(createFHEInstance).toHaveBeenCalledTimes(1);
    });

    it('should handle FHE initialization errors', async () => {
      const errorMessage = 'FHE initialization failed';
      vi.mocked(createFHEInstance).mockRejectedValue(new FHEError(errorMessage));

      render(
        <FHEProvider>
          <TestComponent />
        </FHEProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('is-loading')).toHaveTextContent('false');
      });

      expect(screen.getByTestId('fhe-instance')).toHaveTextContent('null');
      expect(screen.getByTestId('is-ready')).toHaveTextContent('false');
      expect(screen.getByTestId('error')).toHaveTextContent(errorMessage);
    });

    it('should handle generic initialization errors', async () => {
      const genericError = new Error('Generic error');
      vi.mocked(createFHEInstance).mockRejectedValue(genericError);

      render(
        <FHEProvider>
          <TestComponent />
        </FHEProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('is-loading')).toHaveTextContent('false');
      });

      expect(screen.getByTestId('error')).toHaveTextContent('Failed to initialize FHE');
    });

    it('should allow reinitializing FHE instance', async () => {
      vi.mocked(createFHEInstance)
        .mockRejectedValueOnce(new Error('First failure'))
        .mockResolvedValueOnce(mockFHEInstance as any);

      render(
        <FHEProvider>
          <TestComponent />
        </FHEProvider>
      );

      // Wait for initial failure
      await waitFor(() => {
        expect(screen.getByTestId('error')).toHaveTextContent('Failed to initialize FHE');
      });

      // Reinitialize
      act(() => {
        screen.getByTestId('reinitialize').click();
      });

      // Should be loading again
      expect(screen.getByTestId('is-loading')).toHaveTextContent('true');

      // Wait for successful initialization
      await waitFor(() => {
        expect(screen.getByTestId('is-ready')).toHaveTextContent('true');
      });

      expect(screen.getByTestId('error')).toHaveTextContent('no-error');
      expect(createFHEInstance).toHaveBeenCalledTimes(2);
    });

    it('should throw error when useFHE is used outside provider', () => {
      // Suppress console.error for this test
      const consoleSpy = vi.spyOn(console, 'error').mockImplementation(() => {});

      expect(() => {
        render(<TestComponent />);
      }).toThrow('useFHE must be used within a FHEProvider');

      consoleSpy.mockRestore();
    });
  });

  describe('FHE Operations Hook', () => {
    beforeEach(() => {
      vi.mocked(createFHEInstance).mockResolvedValue(mockFHEInstance as any);
    });

    it('should provide FHE operations when ready', async () => {
      render(
        <FHEProvider>
          <TestOperationsComponent />
        </FHEProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('operations-ready')).toHaveTextContent('true');
      });

      expect(screen.getByTestId('operations-error')).toHaveTextContent('no-error');
    });

    it('should handle encryption operations', async () => {
      const mockEncryptedInput = {
        add64: vi.fn().mockReturnThis(),
        encrypt: vi.fn().mockResolvedValue('encrypted-result')
      };
      mockFHEInstance.createEncryptedInput.mockReturnValue(mockEncryptedInput);

      render(
        <FHEProvider>
          <TestOperationsComponent />
        </FHEProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('operations-ready')).toHaveTextContent('true');
      });

      // Trigger encryption
      act(() => {
        screen.getByTestId('encrypt').click();
      });

      await waitFor(() => {
        expect(mockFHEInstance.createEncryptedInput).toHaveBeenCalledWith('0x123', '0x456');
        expect(mockEncryptedInput.add64).toHaveBeenCalledWith(BigInt(100));
        expect(mockEncryptedInput.encrypt).toHaveBeenCalled();
      });
    });

    it('should handle encryption errors', async () => {
      mockFHEInstance.createEncryptedInput.mockImplementation(() => {
        throw new Error('Encryption failed');
      });

      render(
        <FHEProvider>
          <TestOperationsComponent />
        </FHEProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('operations-ready')).toHaveTextContent('true');
      });

      // Encryption should not throw (errors are handled internally)
      act(() => {
        screen.getByTestId('encrypt').click();
      });

      // The component should handle the error gracefully
      expect(screen.getByTestId('operations-ready')).toHaveTextContent('true');
    });

    it('should handle decryption operations', async () => {
      render(
        <FHEProvider>
          <TestOperationsComponent />
        </FHEProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('operations-ready')).toHaveTextContent('true');
      });

      // Trigger decryption (currently returns placeholder)
      act(() => {
        screen.getByTestId('decrypt').click();
      });

      // Should not throw errors
      expect(screen.getByTestId('operations-ready')).toHaveTextContent('true');
    });

    it('should handle public key operations', async () => {
      const mockPublicKeyData = { publicKeyId: 'test-key-id' };
      mockFHEInstance.getPublicKey.mockReturnValue(mockPublicKeyData);

      render(
        <FHEProvider>
          <TestOperationsComponent />
        </FHEProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('operations-ready')).toHaveTextContent('true');
      });

      // Trigger public key retrieval
      act(() => {
        screen.getByTestId('get-key').click();
      });

      expect(mockFHEInstance.getPublicKey).toHaveBeenCalled();
    });

    it('should handle public key errors', async () => {
      mockFHEInstance.getPublicKey.mockImplementation(() => {
        throw new Error('Public key error');
      });

      render(
        <FHEProvider>
          <TestOperationsComponent />
        </FHEProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('operations-ready')).toHaveTextContent('true');
      });

      // Should handle error gracefully
      act(() => {
        screen.getByTestId('get-key').click();
      });

      expect(screen.getByTestId('operations-ready')).toHaveTextContent('true');
    });

    it('should throw errors when FHE instance is not ready', async () => {
      vi.mocked(createFHEInstance).mockRejectedValue(new Error('Init failed'));

      render(
        <FHEProvider>
          <TestOperationsComponent />
        </FHEProvider>
      );

      await waitFor(() => {
        expect(screen.getByTestId('operations-ready')).toHaveTextContent('false');
      });

      // Operations should handle not-ready state
      act(() => {
        screen.getByTestId('encrypt').click();
      });

      expect(screen.getByTestId('operations-ready')).toHaveTextContent('false');
    });
  });

  describe('Error Recovery', () => {
    it('should clear errors on successful reinitialize', async () => {
      vi.mocked(createFHEInstance)
        .mockRejectedValueOnce(new Error('Initial error'))
        .mockResolvedValueOnce(mockFHEInstance as any);

      render(
        <FHEProvider>
          <TestComponent />
        </FHEProvider>
      );

      // Wait for initial error
      await waitFor(() => {
        expect(screen.getByTestId('error')).toHaveTextContent('Failed to initialize FHE');
      });

      // Reinitialize successfully
      act(() => {
        screen.getByTestId('reinitialize').click();
      });

      await waitFor(() => {
        expect(screen.getByTestId('error')).toHaveTextContent('no-error');
        expect(screen.getByTestId('is-ready')).toHaveTextContent('true');
      });
    });

    it('should handle reinitialize failures', async () => {
      vi.mocked(createFHEInstance).mockRejectedValue(new Error('Persistent error'));

      render(
        <FHEProvider>
          <TestComponent />
        </FHEProvider>
      );

      // Wait for initial error
      await waitFor(() => {
        expect(screen.getByTestId('error')).toHaveTextContent('Failed to initialize FHE');
      });

      // Reinitialize (should fail again)
      act(() => {
        screen.getByTestId('reinitialize').click();
      });

      await waitFor(() => {
        expect(screen.getByTestId('error')).toHaveTextContent('Failed to initialize FHE');
        expect(screen.getByTestId('is-ready')).toHaveTextContent('false');
      });

      expect(createFHEInstance).toHaveBeenCalledTimes(2);
    });
  });

  describe('State Management', () => {
    it('should maintain consistent state during initialization', async () => {
      let resolveInit: (value: any) => void;
      const initPromise = new Promise(resolve => {
        resolveInit = resolve;
      });
      vi.mocked(createFHEInstance).mockReturnValue(initPromise);

      render(
        <FHEProvider>
          <TestComponent />
        </FHEProvider>
      );

      // Should be in loading state
      expect(screen.getByTestId('is-loading')).toHaveTextContent('true');
      expect(screen.getByTestId('fhe-instance')).toHaveTextContent('null');
      expect(screen.getByTestId('is-ready')).toHaveTextContent('false');
      expect(screen.getByTestId('error')).toHaveTextContent('no-error');

      // Resolve initialization
      act(() => {
        resolveInit!(mockFHEInstance);
      });

      await waitFor(() => {
        expect(screen.getByTestId('is-loading')).toHaveTextContent('false');
        expect(screen.getByTestId('fhe-instance')).toHaveTextContent('present');
        expect(screen.getByTestId('is-ready')).toHaveTextContent('true');
      });
    });

    it('should reset state properly on reinitialize', async () => {
      vi.mocked(createFHEInstance).mockResolvedValue(mockFHEInstance as any);

      render(
        <FHEProvider>
          <TestComponent />
        </FHEProvider>
      );

      // Wait for initial success
      await waitFor(() => {
        expect(screen.getByTestId('is-ready')).toHaveTextContent('true');
      });

      // Reinitialize
      act(() => {
        screen.getByTestId('reinitialize').click();
      });

      // Should reset to loading state
      expect(screen.getByTestId('is-loading')).toHaveTextContent('true');
      expect(screen.getByTestId('error')).toHaveTextContent('no-error');

      // Wait for completion
      await waitFor(() => {
        expect(screen.getByTestId('is-ready')).toHaveTextContent('true');
      });
    });
  });
});