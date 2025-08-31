// Tests for balance service functionality
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { formatBalance, parseAmount, hasSufficientBalance, getBalanceValidationError } from '../balanceService';
import { parseEther } from 'viem';

// Mock viem functions
vi.mock('viem', async () => {
  const actual = await vi.importActual('viem');
  return {
    ...actual,
    createPublicClient: vi.fn(() => ({
      getBalance: vi.fn(),
      readContract: vi.fn(),
    })),
  };
});

describe('balanceService', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  describe('formatBalance', () => {
    it('should format balance correctly with default decimals', () => {
      const balance = parseEther('1.234567890123456789');
      const formatted = formatBalance(balance);
      expect(formatted).toBe('1.234568');
    });

    it('should format balance with custom decimals', () => {
      const balance = parseEther('1.234567890123456789');
      const formatted = formatBalance(balance, 2);
      expect(formatted).toBe('1.23');
    });

    it('should handle zero balance', () => {
      const balance = BigInt(0);
      const formatted = formatBalance(balance);
      expect(formatted).toBe('0');
    });

    it('should handle very small balances', () => {
      const balance = BigInt(100); // 0.0000000000000001 ETH
      const formatted = formatBalance(balance);
      expect(formatted).toBe('< 0.000001');
    });

    it('should remove trailing zeros', () => {
      const balance = parseEther('1.500000');
      const formatted = formatBalance(balance);
      expect(formatted).toBe('1.5');
    });

    it('should handle formatting errors gracefully', () => {
      // Test with very small negative balance (edge case)
      const formatted = formatBalance(BigInt(-1));
      expect(formatted).toBe('< 0.000001');
    });
  });

  describe('parseAmount', () => {
    it('should parse valid decimal amounts', () => {
      const amount = parseAmount('1.5');
      expect(amount).toBe(parseEther('1.5'));
    });

    it('should parse integer amounts', () => {
      const amount = parseAmount('5');
      expect(amount).toBe(parseEther('5'));
    });

    it('should handle empty string', () => {
      const amount = parseAmount('');
      expect(amount).toBeNull();
    });

    it('should handle whitespace', () => {
      const amount = parseAmount('  ');
      expect(amount).toBeNull();
    });

    it('should handle just decimal point', () => {
      const amount = parseAmount('.');
      expect(amount).toBeNull();
    });

    it('should reject multiple decimal points', () => {
      const amount = parseAmount('1.2.3');
      expect(amount).toBeNull();
    });

    it('should reject too many decimal places', () => {
      const amount = parseAmount('1.1234567890123456789');
      expect(amount).toBeNull();
    });

    it('should clean non-numeric characters', () => {
      const amount = parseAmount('1.5abc');
      expect(amount).toBe(parseEther('1.5'));
    });

    it('should handle parsing errors gracefully', () => {
      const amount = parseAmount('invalid');
      expect(amount).toBeNull();
    });
  });

  describe('hasSufficientBalance', () => {
    it('should return true when balance is sufficient', () => {
      const userBalance = parseEther('10');
      const requiredAmount = parseEther('5');
      expect(hasSufficientBalance(userBalance, requiredAmount)).toBe(true);
    });

    it('should return true when balance equals required amount', () => {
      const userBalance = parseEther('5');
      const requiredAmount = parseEther('5');
      expect(hasSufficientBalance(userBalance, requiredAmount)).toBe(true);
    });

    it('should return false when balance is insufficient', () => {
      const userBalance = parseEther('3');
      const requiredAmount = parseEther('5');
      expect(hasSufficientBalance(userBalance, requiredAmount)).toBe(false);
    });

    it('should handle zero balances', () => {
      const userBalance = BigInt(0);
      const requiredAmount = parseEther('1');
      expect(hasSufficientBalance(userBalance, requiredAmount)).toBe(false);
    });
  });

  describe('getBalanceValidationError', () => {
    it('should return null for sufficient balance', () => {
      const userBalance = parseEther('10');
      const requiredAmount = parseEther('5');
      const error = getBalanceValidationError(userBalance, requiredAmount, 'ETH');
      expect(error).toBeNull();
    });

    it('should return error message for insufficient ETH balance', () => {
      const userBalance = parseEther('3');
      const requiredAmount = parseEther('5');
      const error = getBalanceValidationError(userBalance, requiredAmount, 'ETH');
      expect(error).toContain('Insufficient ETH balance');
      expect(error).toContain('You have 3 ETH');
      expect(error).toContain('but need 5 ETH');
    });

    it('should return error message for insufficient WETH balance', () => {
      const userBalance = parseEther('1.5');
      const requiredAmount = parseEther('2');
      const error = getBalanceValidationError(userBalance, requiredAmount, 'WETH');
      expect(error).toContain('Insufficient WETH balance');
      expect(error).toContain('You have 1.5 WETH');
      expect(error).toContain('but need 2 WETH');
    });
  });
});