// Unit tests for swap service functionality
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { parseEther } from 'viem';
import {
  validateETHToWETHParams,
  validateWETHToETHParams,
  getSwapErrorMessage,
} from '../swapService';
import * as balanceService from '../balanceService';

// Mock the balance service
vi.mock('../balanceService', () => ({
  fetchETHBalance: vi.fn(),
  fetchWETHBalance: vi.fn(),
  hasSufficientBalance: vi.fn(),
  parseAmount: vi.fn(),
}));

describe('swapService', () => {
  const mockAddress = '0x1234567890123456789012345678901234567890' as `0x${string}`;
  
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('validateETHToWETHParams', () => {
    it('should validate valid ETH to WETH swap parameters', async () => {
      const amount = '1.0';
      const parsedAmount = parseEther(amount);
      const ethBalance = parseEther('2.0');

      vi.mocked(balanceService.parseAmount).mockReturnValue(parsedAmount);
      vi.mocked(balanceService.fetchETHBalance).mockResolvedValue(ethBalance);
      vi.mocked(balanceService.hasSufficientBalance).mockReturnValue(true);

      const result = await validateETHToWETHParams(amount, mockAddress);

      expect(result.isValid).toBe(true);
      expect(result.parsedAmount).toBe(parsedAmount);
      expect(result.error).toBeUndefined();
    });

    it('should reject invalid amount', async () => {
      const amount = 'invalid';

      vi.mocked(balanceService.parseAmount).mockReturnValue(null);

      const result = await validateETHToWETHParams(amount, mockAddress);

      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Please enter a valid amount greater than 0');
    });

    it('should reject insufficient ETH balance', async () => {
      const amount = '1.0';
      const parsedAmount = parseEther(amount);
      const ethBalance = parseEther('0.5');

      vi.mocked(balanceService.parseAmount).mockReturnValue(parsedAmount);
      vi.mocked(balanceService.fetchETHBalance).mockResolvedValue(ethBalance);
      vi.mocked(balanceService.hasSufficientBalance).mockReturnValue(false);

      const result = await validateETHToWETHParams(amount, mockAddress);

      expect(result.isValid).toBe(false);
      expect(result.error).toContain('Insufficient ETH balance');
    });
  });

  describe('validateWETHToETHParams', () => {
    it('should validate valid WETH to ETH swap parameters', async () => {
      const amount = '1.0';
      const parsedAmount = parseEther(amount);
      const wethBalance = parseEther('2.0');
      const ethBalance = parseEther('0.1'); // For gas

      vi.mocked(balanceService.parseAmount).mockReturnValue(parsedAmount);
      vi.mocked(balanceService.fetchWETHBalance).mockResolvedValue(wethBalance);
      vi.mocked(balanceService.fetchETHBalance).mockResolvedValue(ethBalance);
      vi.mocked(balanceService.hasSufficientBalance)
        .mockReturnValueOnce(true) // WETH balance check
        .mockReturnValueOnce(true); // ETH gas check

      const result = await validateWETHToETHParams(amount, mockAddress);

      expect(result.isValid).toBe(true);
      expect(result.parsedAmount).toBe(parsedAmount);
      expect(result.error).toBeUndefined();
    });

    it('should reject insufficient WETH balance', async () => {
      const amount = '1.0';
      const parsedAmount = parseEther(amount);
      const wethBalance = parseEther('0.5');

      vi.mocked(balanceService.parseAmount).mockReturnValue(parsedAmount);
      vi.mocked(balanceService.fetchWETHBalance).mockResolvedValue(wethBalance);
      vi.mocked(balanceService.hasSufficientBalance).mockReturnValue(false);

      const result = await validateWETHToETHParams(amount, mockAddress);

      expect(result.isValid).toBe(false);
      expect(result.error).toContain('Insufficient WETH balance');
    });
  });

  describe('getSwapErrorMessage', () => {
    it('should return user rejection message', () => {
      const error = new Error('User rejected the request');
      const result = getSwapErrorMessage(error, 'eth-to-weth');
      expect(result).toBe('Transaction was cancelled by user.');
    });

    it('should return insufficient funds message for ETH to WETH', () => {
      const error = new Error('insufficient funds');
      const result = getSwapErrorMessage(error, 'eth-to-weth');
      expect(result).toBe('Insufficient ETH balance for swap and gas fees.');
    });

    it('should return insufficient funds message for WETH to ETH', () => {
      const error = new Error('insufficient funds');
      const result = getSwapErrorMessage(error, 'weth-to-eth');
      expect(result).toBe('Insufficient WETH balance for swap.');
    });

    it('should return gas error message', () => {
      const error = new Error('gas estimation failed');
      const result = getSwapErrorMessage(error, 'eth-to-weth');
      expect(result).toBe('Gas estimation failed. Network may be congested, please try again.');
    });

    it('should return generic error message for unknown errors', () => {
      const error = new Error('unknown error');
      const result = getSwapErrorMessage(error, 'eth-to-weth');
      expect(result).toBe('ETH to WETH swap failed. Please try again.');
    });
  });
});