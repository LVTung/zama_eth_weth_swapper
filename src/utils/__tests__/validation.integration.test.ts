import { describe, it, expect } from 'vitest';
import { validateInputRealTime, validateSwapInput } from '../validation';
import type { SwapValidationError } from '../../types/swap';

describe('Validation Integration Tests', () => {
  it('should work with SwapValidationError type', () => {
    const validationErrors: SwapValidationError = {};
    
    // Test ETH validation
    const ethResult = validateSwapInput('2.0', '1.0', 'ETH');
    if (!ethResult.isValid) {
      validationErrors.eth = ethResult.error;
    }
    
    // Test WETH validation
    const wethResult = validateSwapInput('0.5', '1.0', 'WETH');
    if (!wethResult.isValid) {
      validationErrors.weth = wethResult.error;
    }
    
    expect(validationErrors.eth).toBe('Insufficient ETH balance. Available: 1.0 ETH');
    expect(validationErrors.weth).toBeUndefined();
  });

  it('should handle real-time validation for swap interface', () => {
    const ethBalance = '1.5';
    const wethBalance = '2.0';
    
    // Test valid ETH input
    const validEthInput = validateInputRealTime('1.0', ethBalance, 'ETH');
    expect(validEthInput.isValid).toBe(true);
    expect(validEthInput.sanitizedValue).toBe('1.0');
    
    // Test invalid WETH input (insufficient balance)
    const invalidWethInput = validateInputRealTime('3.0abc', wethBalance, 'WETH');
    expect(invalidWethInput.isValid).toBe(false);
    expect(invalidWethInput.sanitizedValue).toBe('3.0');
    expect(invalidWethInput.error).toBe('Insufficient WETH balance. Available: 2.0 WETH');
  });

  it('should validate decimal precision for token amounts', () => {
    // Test maximum 18 decimal places (ETH precision)
    const maxDecimals = '1.' + '0'.repeat(18);
    const validResult = validateSwapInput(maxDecimals, '2.0', 'ETH');
    expect(validResult.isValid).toBe(true);
    
    // Test more than 18 decimal places
    const tooManyDecimals = '1.' + '0'.repeat(19);
    const invalidResult = validateSwapInput(tooManyDecimals, '2.0', 'ETH');
    expect(invalidResult.isValid).toBe(false);
    expect(invalidResult.error).toBe('Maximum 18 decimal places allowed');
  });

  it('should handle edge cases for token swaps', () => {
    // Test zero balance
    const zeroBalanceResult = validateSwapInput('1.0', '0', 'ETH');
    expect(zeroBalanceResult.isValid).toBe(false);
    expect(zeroBalanceResult.error).toBe('Insufficient ETH balance. Available: 0 ETH');
    
    // Test very small amounts
    const smallAmountResult = validateSwapInput('0.000000000000000001', '1.0', 'WETH');
    expect(smallAmountResult.isValid).toBe(true);
    
    // Test empty input (should be valid for clearing fields)
    const emptyResult = validateSwapInput('', '1.0', 'ETH');
    expect(emptyResult.isValid).toBe(true);
  });
});