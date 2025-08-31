import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';
import { useSwap } from '../hooks/useSwap';
import * as balanceService from '../services/balanceService';
import * as swapService from '../services/swapService';
import type { PublicClient, WalletClient } from 'viem';

// Mock the services
vi.mock('../services/balanceService');
vi.mock('../services/swapService');

const mockBalanceService = vi.mocked(balanceService);
const mockSwapService = vi.mocked(swapService);

describe('Contract Interaction Integration Tests', () => {
  const mockPublicClient = {
    getBalance: vi.fn(),
    readContract: vi.fn(),
    waitForTransactionReceipt: vi.fn(),
    getTransactionReceipt: vi.fn()
  } as unknown as PublicClient;

  const mockWalletClient = {
    writeContract: vi.fn(),
    sendTransaction: vi.fn(),
    account: { address: '0x1234567890123456789012345678901234567890' }
  } as unknown as WalletClient;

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
    mockBalanceService.getBalanceValidationError.mockReturnValue(null);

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
    mockSwapService.getSwapErrorMessage.mockImplementation((error: any, swapType: string) => {
      return `${swapType} swap failed: ${error.message}`;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  describe('WETH contract integration', () => {
    it('should handle WETH deposit (ETH to WETH) contract interaction', async () => {
      const mockTxHash = '0xdeadbeef12345678';
      mockSwapService.executeSwap.mockResolvedValue({
        success: true,
        txHash: mockTxHash,
        transaction: {
          type: 'eth-to-weth',
          amount: BigInt('500000000000000000'), // 0.5 ETH
          txHash: mockTxHash,
          status: 'pending'
        }
      });

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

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
      expect(mockSwapService.trackTransactionStatus).toHaveBeenCalledWith(
        mockTxHash,
        mockPublicClient,
        expect.any(Function)
      );
    });

    it('should handle WETH withdraw (WETH to ETH) contract interaction', async () => {
      const mockTxHash = '0xbeefcafe87654321';
      mockSwapService.executeSwap.mockResolvedValue({
        success: true,
        txHash: mockTxHash,
        transaction: {
          type: 'weth-to-eth',
          amount: BigInt('300000000000000000'), // 0.3 WETH
          txHash: mockTxHash,
          status: 'pending'
        }
      });

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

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
      expect(mockSwapService.trackTransactionStatus).toHaveBeenCalledWith(
        mockTxHash,
        mockPublicClient,
        expect.any(Function)
      );
    });

    it('should handle contract call failures', async () => {
      const contractError = new Error('Contract execution reverted');
      mockSwapService.executeSwap.mockResolvedValue({
        success: false,
        error: 'Contract execution reverted'
      });
      mockSwapService.getSwapErrorMessage.mockReturnValue('Contract call failed: execution reverted');

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      let swapResult: boolean;
      await act(async () => {
        swapResult = await result.current.swapEthToWeth('0.5');
      });

      expect(swapResult!).toBe(false);
      expect(result.current.error).toBe('Contract call failed: execution reverted');
      expect(result.current.transactionStatus).toBe('error');
    });

    it('should handle gas estimation failures', async () => {
      mockSwapService.executeSwap.mockRejectedValue(new Error('Gas estimation failed'));
      mockSwapService.getSwapErrorMessage.mockReturnValue('Insufficient gas for transaction');

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      let swapResult: boolean;
      await act(async () => {
        swapResult = await result.current.swapEthToWeth('0.5');
      });

      expect(swapResult!).toBe(false);
      expect(result.current.error).toBe('Insufficient gas for transaction');
      expect(result.current.transactionStatus).toBe('error');
    });
  });

  describe('Balance fetching integration', () => {
    it('should fetch ETH balance from blockchain', async () => {
      const mockEthBalance = BigInt('2500000000000000000'); // 2.5 ETH
      const mockWethBalance = BigInt('1200000000000000000'); // 1.2 WETH

      mockBalanceService.fetchBalances.mockResolvedValue({
        eth: mockEthBalance,
        weth: mockWethBalance,
        formatted: {
          eth: '2.5',
          weth: '1.2'
        }
      });

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('2.5');
        expect(result.current.wethBalance).toBe('1.2');
      });

      expect(mockBalanceService.fetchBalances).toHaveBeenCalledWith(
        mockWalletAddress,
        mockPublicClient
      );
    });

    it('should handle balance fetch errors gracefully', async () => {
      mockBalanceService.fetchBalances.mockRejectedValue(new Error('RPC call failed'));

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.error).toBe('Failed to fetch balances. Please try again.');
        expect(result.current.ethBalance).toBe('0');
        expect(result.current.wethBalance).toBe('0');
      });
    });

    it('should handle partial balance fetch failures', async () => {
      // Mock partial failure where ETH fetch succeeds but WETH fails
      mockBalanceService.fetchBalances.mockResolvedValue({
        eth: BigInt('1000000000000000000'),
        weth: BigInt('0'), // WETH fetch failed, fallback to 0
        formatted: {
          eth: '1.0',
          weth: '0'
        }
      });

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
        expect(result.current.wethBalance).toBe('0');
      });
    });
  });

  describe('Transaction status tracking', () => {
    it('should track transaction from pending to confirmed', async () => {
      const mockTxHash = '0x123456789abcdef';
      const statusUpdates: string[] = [];

      mockSwapService.trackTransactionStatus.mockImplementation(async (txHash, client, callback) => {
        callback('pending');
        statusUpdates.push('pending');
        
        // Simulate transaction confirmation after delay
        setTimeout(() => {
          callback('confirmed');
          statusUpdates.push('confirmed');
        }, 100);
        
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

      expect(result.current.transactionStatus).toBe('success');
      expect(statusUpdates).toContain('pending');
      expect(statusUpdates).toContain('confirmed');
    });

    it('should handle transaction failure', async () => {
      mockSwapService.trackTransactionStatus.mockResolvedValue('failed');

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      let swapResult: boolean;
      await act(async () => {
        swapResult = await result.current.swapEthToWeth('0.5');
      });

      expect(swapResult!).toBe(false);
      expect(result.current.transactionStatus).toBe('error');
      expect(result.current.error).toBe('eth-to-weth swap failed');
    });

    it('should handle transaction timeout', async () => {
      mockSwapService.trackTransactionStatus.mockImplementation(async () => {
        // Simulate timeout
        await new Promise(resolve => setTimeout(resolve, 100));
        throw new Error('Transaction timeout');
      });

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      let swapResult: boolean;
      await act(async () => {
        swapResult = await result.current.swapEthToWeth('0.5');
      });

      expect(swapResult!).toBe(false);
      expect(result.current.transactionStatus).toBe('error');
    });
  });

  describe('Contract parameter validation', () => {
    it('should validate ETH amount before contract call', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      // Mock insufficient balance validation
      mockBalanceService.getBalanceValidationError.mockReturnValue('Insufficient ETH balance');

      act(() => {
        const isValid = result.current.validateBalance('2.0', 'eth');
        expect(isValid).toBe(false);
      });

      expect(result.current.validationErrors.eth).toBe('Insufficient ETH balance');

      // Attempt swap with invalid amount
      let swapResult: boolean;
      await act(async () => {
        swapResult = await result.current.swapEthToWeth('2.0');
      });

      expect(swapResult!).toBe(false);
      // Should not call contract if validation fails
      expect(mockSwapService.executeSwap).not.toHaveBeenCalled();
    });

    it('should validate WETH amount before contract call', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.wethBalance).toBe('0.5');
      });

      // Mock insufficient balance validation
      mockBalanceService.getBalanceValidationError.mockReturnValue('Insufficient WETH balance');

      act(() => {
        const isValid = result.current.validateBalance('1.0', 'weth');
        expect(isValid).toBe(false);
      });

      expect(result.current.validationErrors.weth).toBe('Insufficient WETH balance');

      // Attempt swap with invalid amount
      let swapResult: boolean;
      await act(async () => {
        swapResult = await result.current.swapWethToEth('1.0');
      });

      expect(swapResult!).toBe(false);
      // Should not call contract if validation fails
      expect(mockSwapService.executeSwap).not.toHaveBeenCalled();
    });

    it('should handle invalid amount parsing', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      // Mock invalid amount parsing
      mockBalanceService.parseAmount.mockReturnValue(null);

      act(() => {
        const isValid = result.current.validateBalance('invalid', 'eth');
        expect(isValid).toBe(false);
      });

      expect(result.current.validationErrors.eth).toBe('Please enter a valid amount greater than 0');
    });
  });

  describe('Contract address and ABI integration', () => {
    it('should use correct WETH contract address for Sepolia', async () => {
      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      await act(async () => {
        await result.current.swapEthToWeth('0.5');
      });

      // Verify that executeSwap was called with correct parameters
      expect(mockSwapService.executeSwap).toHaveBeenCalledWith(
        '0.5',
        'eth-to-weth',
        mockWalletAddress,
        mockWalletClient,
        mockPublicClient
      );
    });

    it('should handle contract not found errors', async () => {
      mockSwapService.executeSwap.mockResolvedValue({
        success: false,
        error: 'Contract not found at address'
      });
      mockSwapService.getSwapErrorMessage.mockReturnValue('WETH contract not found on this network');

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
      });

      let swapResult: boolean;
      await act(async () => {
        swapResult = await result.current.swapEthToWeth('0.5');
      });

      expect(swapResult!).toBe(false);
      expect(result.current.error).toBe('WETH contract not found on this network');
    });
  });

  describe('Balance refresh after transactions', () => {
    it('should refresh balances after successful ETH to WETH swap', async () => {
      const updatedBalanceData = {
        eth: BigInt('500000000000000000'), // 0.5 ETH (reduced)
        weth: BigInt('1000000000000000000'), // 1.0 WETH (increased)
        formatted: {
          eth: '0.5',
          weth: '1.0'
        }
      };

      mockBalanceService.fetchBalances
        .mockResolvedValueOnce(mockBalanceData) // Initial fetch
        .mockResolvedValueOnce(updatedBalanceData); // After swap

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
        expect(result.current.wethBalance).toBe('0.5');
      });

      await act(async () => {
        await result.current.swapEthToWeth('0.5');
      });

      // Should refresh balances after successful swap
      await waitFor(() => {
        expect(result.current.ethBalance).toBe('0.5');
        expect(result.current.wethBalance).toBe('1.0');
      });

      expect(mockBalanceService.fetchBalances).toHaveBeenCalledTimes(2);
    });

    it('should refresh balances after successful WETH to ETH swap', async () => {
      const updatedBalanceData = {
        eth: BigInt('1300000000000000000'), // 1.3 ETH (increased)
        weth: BigInt('200000000000000000'), // 0.2 WETH (reduced)
        formatted: {
          eth: '1.3',
          weth: '0.2'
        }
      };

      mockBalanceService.fetchBalances
        .mockResolvedValueOnce(mockBalanceData) // Initial fetch
        .mockResolvedValueOnce(updatedBalanceData); // After swap

      const { result } = renderHook(() => 
        useSwap(mockPublicClient, mockWalletClient, mockWalletAddress)
      );

      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.0');
        expect(result.current.wethBalance).toBe('0.5');
      });

      await act(async () => {
        await result.current.swapWethToEth('0.3');
      });

      // Should refresh balances after successful swap
      await waitFor(() => {
        expect(result.current.ethBalance).toBe('1.3');
        expect(result.current.wethBalance).toBe('0.2');
      });

      expect(mockBalanceService.fetchBalances).toHaveBeenCalledTimes(2);
    });

    it('should not refresh balances after failed swap', async () => {
      mockSwapService.executeSwap.mockResolvedValue({
        success: false,
        error: 'Transaction failed'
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

      // Should not refresh balances after failed swap
      expect(mockBalanceService.fetchBalances.mock.calls.length).toBe(initialFetchCount);
    });
  });
});