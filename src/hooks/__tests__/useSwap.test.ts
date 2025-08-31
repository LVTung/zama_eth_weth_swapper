import { renderHook, act, waitFor } from '@testing-library/react';
import { vi, describe, it, expect, beforeEach, afterEach } from 'vitest';
import { useSwap } from '../useSwap';
import * as balanceService from '../../services/balanceService';
import * as swapService from '../../services/swapService';
import type { PublicClient, WalletClient } from 'viem';

// Mock the services
vi.mock('../../services/balanceService');
vi.mock('../../services/swapService');

const mockBalanceService = vi.mocked(balanceService);
const mockSwapService = vi.mocked(swapService);

describe('useSwap', () => {
  const mockPublicClient = {} as PublicClient;
  const mockWalletClient = {} as WalletClient;
  const mockWalletAddress = '0x1234567890123456789012345678901234567890';

  const mockBalanceData = {
    eth: BigInt('1000000000000000000'), // 1 ETH
    weth: BigInt('500000000000000000'), // 0.5 WETH
    formatted: {
      eth: '1.0',
      weth: '0.5'
    }
  };

  beforeEach(() => {
    vi.clearAllMocks();
    
    // Default mock implementations
    mockBalanceService.fetchBalances.mockResolvedValue(mockBalanceData);
    mockBalanceService.parseAmount.mockImplementation((amount: string) => {
      try {
        return BigInt(Math.floor(parseFloat(amount) * 1e18));
      } catch {
        return null;
      }
    });
    mockBalanceService.hasSufficientBalance.mockImplementation((balance: bigint, required: bigint) => balance >= required);
    mockBalanceService.getBalanceValidationError.mockImplementation((balance: bigint, required: bigint, tokenType: 'ETH' | 'WETH') => {
      return balance >= required ? null : `Insufficient ${tokenType} balance`;
    });

    mockSwapService.executeSwap.mockResolvedValue({
      success: true,
      txHash: '0xabcdef1234567890',
      transaction: {
        type: 'eth-to-weth',
        amount: BigInt('100000000000000000'),
        txHash: '0xabcdef1234567890',
        status: 'pending'
      }
    });

    mockSwapService.trackTransactionStatus.mockResolvedValue('confirmed');
    mockSwapService.getSwapErrorMessage.mockImplementation((_error: any, swapType: 'eth-to-weth' | 'weth-to-eth') => {
      return `${swapType} swap failed`;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('initialization', () => {
    it('should initialize with default state', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      expect(result.current.ethBalance).toBe('0');
      expect(result.current.wethBalance).toBe('0');
      expect(result.current.isSwapping).toBe(false);
      expect(result.current.transactionStatus).toBe('idle');
      expect(result.current.error).toBe(null);
      expect(result.current.validationErrors).toEqual({});
      
      // Wait for initial balance fetch to complete
      await waitFor(() => {
        expect(result.current.isLoadingBalances).toBe(false);
      });
    });

    it('should fetch balances when wallet is connected', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(mockBalanceService.fetchBalances).toHaveBeenCalledWith(
          mockWalletAddress,
          mockPublicClient
        );
      });

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
        expect(result.current.wethBalance).toBe('0.5');
      });
    });

    it('should not fetch balances when wallet is not connected', () => {
      renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, null)
      );

      expect(mockBalanceService.fetchBalances).not.toHaveBeenCalled();
    });
  });

  describe('refreshBalances', () => {
    it('should refresh balances successfully', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await act(async () => {
        await result.current.refreshBalances();
      });

      expect(mockBalanceService.fetchBalances).toHaveBeenCalledWith(
        mockWalletAddress,
        mockPublicClient
      );
      expect(result.current.ethBalance).toBe('1.0');
      expect(result.current.wethBalance).toBe('0.5');
    });

    it('should handle balance fetch errors', async () => {
      mockBalanceService.fetchBalances.mockRejectedValue(new Error('Network error'));

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await act(async () => {
        await result.current.refreshBalances();
      });

      expect(result.current.error).toBe('Failed to fetch balances. Please try again.');
      expect(result.current.ethBalance).toBe('0');
      expect(result.current.wethBalance).toBe('0');
    });
  });

  describe('validateBalance', () => {
    it('should validate ETH balance successfully', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      // Wait for initial balance fetch
      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      act(() => {
        const isValid = result.current.validateBalance('0.5', 'eth');
        expect(isValid).toBe(true);
      });

      expect(result.current.validationErrors.eth).toBeUndefined();
    });

    it('should validate WETH balance successfully', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      // Wait for initial balance fetch
      await waitFor(() => {
        expect(result.current.wethBalance).toBe('0.5');
      });

      act(() => {
        const isValid = result.current.validateBalance('0.3', 'weth');
        expect(isValid).toBe(true);
      });

      expect(result.current.validationErrors.weth).toBeUndefined();
    });

    it('should return false for invalid amount', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      // Wait for initial balance fetch
      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      mockBalanceService.parseAmount.mockReturnValue(null);

      act(() => {
        const isValid = result.current.validateBalance('invalid', 'eth');
        expect(isValid).toBe(false);
      });

      expect(result.current.validationErrors.eth).toBe('Please enter a valid amount greater than 0');
    });

    it('should return false for insufficient balance', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      // Wait for initial balance fetch
      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      mockBalanceService.getBalanceValidationError.mockReturnValue('Insufficient ETH balance');

      act(() => {
        const isValid = result.current.validateBalance('2.0', 'eth');
        expect(isValid).toBe(false);
      });

      expect(result.current.validationErrors.eth).toBe('Insufficient ETH balance');
    });
  });

  describe('swapEthToWeth', () => {
    it('should execute ETH to WETH swap successfully', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      // Wait for initial balance fetch
      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      let swapResult: boolean;
      await act(async () => {
        swapResult = await result.current.swapEthToWeth('0.5');
      });

      expect(swapResult!).toBe(true);
      expect(mockSwapService.executeSwap).toHaveBeenCalledWith(
        '0.5',
        'eth-to-weth',
        mockWalletAddress,
        mockWalletClient,
        mockPublicClient
      );
      expect(mockSwapService.trackTransactionStatus).toHaveBeenCalled();
      expect(result.current.transactionStatus).toBe('success');
    });

    it('should handle swap failure', async () => {
      mockSwapService.executeSwap.mockResolvedValue({
        success: false,
        error: 'Insufficient funds'
      });

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      // Wait for initial balance fetch
      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      let swapResult: boolean;
      await act(async () => {
        swapResult = await result.current.swapEthToWeth('0.5');
      });

      expect(swapResult!).toBe(false);
      expect(result.current.error).toBe('eth-to-weth swap failed');
      expect(result.current.transactionStatus).toBe('error');
    });

    it('should handle transaction failure', async () => {
      mockSwapService.trackTransactionStatus.mockResolvedValue('failed');

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      // Wait for initial balance fetch
      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      let swapResult: boolean;
      await act(async () => {
        swapResult = await result.current.swapEthToWeth('0.5');
      });

      expect(swapResult!).toBe(false);
      expect(result.current.error).toBe('eth-to-weth swap failed');
      expect(result.current.transactionStatus).toBe('error');
    });

    it('should not execute swap without wallet connection', async () => {
      const { result } = renderHook(() => 
        useSwap(null, null, null)
      );

      let swapResult: boolean;
      await act(async () => {
        swapResult = await result.current.swapEthToWeth('0.5');
      });

      expect(swapResult!).toBe(false);
      expect(result.current.error).toBe('Wallet not connected. Please connect your wallet first.');
      expect(mockSwapService.executeSwap).not.toHaveBeenCalled();
    });
  });

  describe('swapWethToEth', () => {
    it('should execute WETH to ETH swap successfully', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      // Wait for initial balance fetch
      await waitFor(() => {
        expect(result.current.wethBalance).toBe('0.5');
      });

      let swapResult: boolean;
      await act(async () => {
        swapResult = await result.current.swapWethToEth('0.3');
      });

      expect(swapResult!).toBe(true);
      expect(mockSwapService.executeSwap).toHaveBeenCalledWith(
        '0.3',
        'weth-to-eth',
        mockWalletAddress,
        mockWalletClient,
        mockPublicClient
      );
      expect(mockSwapService.trackTransactionStatus).toHaveBeenCalled();
      expect(result.current.transactionStatus).toBe('success');
    });

    it('should handle swap failure', async () => {
      mockSwapService.executeSwap.mockResolvedValue({
        success: false,
        error: 'Insufficient WETH balance'
      });

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      // Wait for initial balance fetch
      await waitFor(() => {
        expect(result.current.wethBalance).toBe('0.5');
      });

      let swapResult: boolean;
      await act(async () => {
        swapResult = await result.current.swapWethToEth('0.3');
      });

      expect(swapResult!).toBe(false);
      expect(result.current.error).toBe('weth-to-eth swap failed');
      expect(result.current.transactionStatus).toBe('error');
    });
  });

  describe('state management', () => {
    it('should reset state when wallet disconnects', async () => {
      const { result, rerender } = renderHook(
        ({ walletAddress }) => useSwap(mockPublicClient, mockWalletClient, walletAddress),
        { initialProps: { walletAddress: mockWalletAddress } }
      );

      // Wait for initial balance fetch
      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      // Disconnect wallet
      rerender({ walletAddress: null });

      expect(result.current.ethBalance).toBe('0');
      expect(result.current.wethBalance).toBe('0');
      expect(result.current.isSwapping).toBe(false);
      expect(result.current.transactionStatus).toBe('idle');
      expect(result.current.error).toBe(null);
      expect(result.current.validationErrors).toEqual({});
    });

    it('should handle successful swap transaction status', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      // Wait for initial balance fetch
      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      // Execute successful swap
      await act(async () => {
        await result.current.swapEthToWeth('0.5');
      });

      expect(result.current.transactionStatus).toBe('success');
    });

    it('should handle failed swap transaction status', async () => {
      mockSwapService.executeSwap.mockResolvedValue({
        success: false,
        error: 'Test error'
      });

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      // Wait for initial balance fetch
      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      // Execute failed swap
      await act(async () => {
        await result.current.swapEthToWeth('0.5');
      });

      expect(result.current.transactionStatus).toBe('error');
      expect(result.current.error).toBe('eth-to-weth swap failed');
    });
  });

  // Additional comprehensive tests for useSwap hook
  describe('validation edge cases', () => {
    it('should handle zero amount validation', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      mockBalanceService.parseAmount.mockReturnValue(BigInt(0));

      act(() => {
        const isValid = result.current.validateBalance('0', 'eth');
        expect(isValid).toBe(false);
      });

      expect(result.current.validationErrors.eth).toBe('Please enter a valid amount greater than 0');
    });

    it('should handle negative amount validation', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      mockBalanceService.parseAmount.mockReturnValue(null);

      act(() => {
        const isValid = result.current.validateBalance('-1', 'eth');
        expect(isValid).toBe(false);
      });

      expect(result.current.validationErrors.eth).toBe('Please enter a valid amount greater than 0');
    });

    it('should clear validation errors when amount becomes valid', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      // First set an invalid amount
      mockBalanceService.parseAmount.mockReturnValue(null);
      act(() => {
        result.current.validateBalance('invalid', 'eth');
      });
      expect(result.current.validationErrors.eth).toBeDefined();

      // Then set a valid amount
      mockBalanceService.parseAmount.mockReturnValue(BigInt('500000000000000000'));
      mockBalanceService.getBalanceValidationError.mockReturnValue(null);
      
      act(() => {
        const isValid = result.current.validateBalance('0.5', 'eth');
        expect(isValid).toBe(true);
      });

      expect(result.current.validationErrors.eth).toBeUndefined();
    });

    it('should handle gas fee buffer for ETH validation', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      const ethAmount = BigInt('1000000000000000000'); // 1 ETH
      const gasBuffer = BigInt('1000000000000000'); // 0.001 ETH
      
      mockBalanceService.parseAmount.mockReturnValue(ethAmount);
      
      act(() => {
        result.current.validateBalance('1.0', 'eth');
      });

      // Should call getBalanceValidationError with amount + gas buffer
      expect(mockBalanceService.getBalanceValidationError).toHaveBeenCalledWith(
        mockBalanceData.eth,
        ethAmount + gasBuffer,
        'ETH'
      );
    });

    it('should not add gas buffer for WETH validation', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.wethBalance).toBe('0.5');
      });

      const wethAmount = BigInt('500000000000000000'); // 0.5 WETH
      
      mockBalanceService.parseAmount.mockReturnValue(wethAmount);
      
      act(() => {
        result.current.validateBalance('0.5', 'weth');
      });

      // Should call getBalanceValidationError with exact amount (no gas buffer)
      expect(mockBalanceService.getBalanceValidationError).toHaveBeenCalledWith(
        mockBalanceData.weth,
        wethAmount,
        'WETH'
      );
    });
  });

  describe('transaction status lifecycle', () => {
    it('should progress through transaction statuses correctly', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      expect(result.current.transactionStatus).toBe('idle');

      // Start swap
      const swapPromise = act(async () => {
        return result.current.swapEthToWeth('0.5');
      });

      // Should be pending during swap
      expect(result.current.transactionStatus).toBe('pending');
      expect(result.current.isSwapping).toBe(true);

      await swapPromise;

      // Should be success after completion
      expect(result.current.transactionStatus).toBe('success');
      expect(result.current.isSwapping).toBe(false);
    });

    it('should handle transaction status tracking callback', async () => {
      const statusCallback = vi.fn();
      mockSwapService.trackTransactionStatus.mockImplementation(async (txHash, client, callback) => {
        callback('pending');
        callback('confirmed');
        return 'confirmed';
      });

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      await act(async () => {
        await result.current.swapEthToWeth('0.5');
      });

      expect(mockSwapService.trackTransactionStatus).toHaveBeenCalledWith(
        '0xabcdef1234567890',
        mockPublicClient,
        expect.any(Function)
      );
    });

    it('should handle transaction timeout', async () => {
      mockSwapService.executeSwap.mockImplementation(async () => {
        await new Promise(resolve => setTimeout(resolve, 100));
        throw new Error('Transaction timeout');
      });

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      await act(async () => {
        const success = await result.current.swapEthToWeth('0.5');
        expect(success).toBe(false);
      });

      expect(result.current.transactionStatus).toBe('error');
      expect(result.current.error).toBe('eth-to-weth swap failed');
    });
  });

  describe('balance refresh behavior', () => {
    it('should refresh balances after successful swap', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      const initialFetchCount = mockBalanceService.fetchBalances.mock.calls.length;

      await act(async () => {
        await result.current.swapEthToWeth('0.5');
      });

      // Should have called fetchBalances again after successful swap
      expect(mockBalanceService.fetchBalances.mock.calls.length).toBe(initialFetchCount + 1);
    });

    it('should not refresh balances after failed swap', async () => {
      mockSwapService.executeSwap.mockResolvedValue({
        success: false,
        error: 'Swap failed'
      });

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      const initialFetchCount = mockBalanceService.fetchBalances.mock.calls.length;

      await act(async () => {
        await result.current.swapEthToWeth('0.5');
      });

      // Should not have called fetchBalances again after failed swap
      expect(mockBalanceService.fetchBalances.mock.calls.length).toBe(initialFetchCount);
    });

    it('should handle balance refresh errors gracefully', async () => {
      // Mock successful swap but failed balance refresh
      mockBalanceService.fetchBalances
        .mockResolvedValueOnce(mockBalanceData) // Initial fetch
        .mockRejectedValueOnce(new Error('Balance refresh failed')); // Refresh after swap

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      await act(async () => {
        const success = await result.current.swapEthToWeth('0.5');
        expect(success).toBe(true); // Swap should still succeed
      });

      expect(result.current.transactionStatus).toBe('success');
    });
  });

  describe('network and client changes', () => {
    it('should refresh balances when public client changes', async () => {
      const newPublicClient = {} as PublicClient;
      
      const { result, rerender } = renderHook(
        ({ publicClient }) => useSwap(publicClient, mockWalletClient, mockWalletAddress),
        { initialProps: { publicClient: mockPublicClient } }
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      const initialFetchCount = mockBalanceService.fetchBalances.mock.calls.length;

      // Change public client
      rerender({ publicClient: newPublicClient });

      await waitFor(() => {
        expect(mockBalanceService.fetchBalances.mock.calls.length).toBe(initialFetchCount + 1);
      });
    });

    it('should handle null clients gracefully', async () => {
      const { result } = renderHook(() => 
        useSwap(null, null, mockWalletAddress)
      );

      expect(result.current.ethBalance).toBe('0');
      expect(result.current.wethBalance).toBe('0');
      expect(mockBalanceService.fetchBalances).not.toHaveBeenCalled();

      await act(async () => {
        const success = await result.current.swapEthToWeth('0.5');
        expect(success).toBe(false);
      });

      expect(result.current.error).toBe('Wallet not connected. Please connect your wallet first.');
    });
  });

  describe('error handling and recovery', () => {
    it('should handle swap service errors with proper error messages', async () => {
      const customError = new Error('Custom swap error');
      mockSwapService.executeSwap.mockRejectedValue(customError);
      mockSwapService.getSwapErrorMessage.mockReturnValue('Custom error message');

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      await act(async () => {
        const success = await result.current.swapEthToWeth('0.5');
        expect(success).toBe(false);
      });

      expect(mockSwapService.getSwapErrorMessage).toHaveBeenCalledWith(customError, 'eth-to-weth');
      expect(result.current.error).toBe('Custom error message');
    });

    it('should clear errors on successful operations', async () => {
      // First cause an error
      mockBalanceService.fetchBalances.mockRejectedValueOnce(new Error('Network error'));

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.error).toBe('Failed to fetch balances. Please try again.');
      });

      // Then succeed
      mockBalanceService.fetchBalances.mockResolvedValue(mockBalanceData);

      await act(async () => {
        await result.current.refreshBalances();
      });

      expect(result.current.error).toBe(null);
    });

    it('should handle missing transaction hash', async () => {
      mockSwapService.executeSwap.mockResolvedValue({
        success: true,
        txHash: undefined
      });

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      await act(async () => {
        const success = await result.current.swapEthToWeth('0.5');
        expect(success).toBe(false);
      });

      expect(result.current.error).toBe('eth-to-weth swap failed');
      expect(result.current.transactionStatus).toBe('error');
    });
  });

  describe('concurrent operations', () => {
    it('should prevent concurrent swaps', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      // Start first swap
      const firstSwap = act(async () => {
        return result.current.swapEthToWeth('0.3');
      });

      // Try to start second swap while first is in progress
      await act(async () => {
        const secondSwap = await result.current.swapEthToWeth('0.2');
        expect(secondSwap).toBe(false); // Should fail because first swap is in progress
      });

      await firstSwap;
    });

    it('should handle validation during active swap', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      // Start swap
      const swapPromise = act(async () => {
        return result.current.swapEthToWeth('0.5');
      });

      // Try validation during swap
      act(() => {
        const isValid = result.current.validateBalance('0.3', 'eth');
        expect(isValid).toBe(true); // Validation should still work
      });

      await swapPromise;
    });
  });
});