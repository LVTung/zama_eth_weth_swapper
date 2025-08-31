import { describe, it, expect } from 'vitest';
import {
  validateDecimalInput,
  validateSufficientBalance,
  sanitizeAmountInput,
  getInsufficientFundsMessage,
  getValidationErrorMessage,
  validateSwapInput,
  validateInputRealTime
} from '../validation';

describe('validateDecimalInput', () => {
  it('should accept valid decimal numbers', () => {
    expect(validateDecimalInput('1.5')).toEqual({ isValid: true });
    expect(validateDecimalInput('0.1')).toEqual({ isValid: true });
    expect(validateDecimalInput('100')).toEqual({ isValid: true });
    expect(validateDecimalInput('0.000000000000000001')).toEqual({ isValid: true }); // 18 decimals
  });

  it('should accept empty string', () => {
    expect(validateDecimalInput('')).toEqual({ isValid: true });
  });

  it('should reject invalid characters', () => {
    const result = validateDecimalInput('1.5a');
    expect(result.isValid).toBe(false);
    expect(result.error).toBe('Only numbers and decimal point are allowed');
  });

  it('should reject multiple decimal points', () => {
    const result = validateDecimalInput('1.5.2');
    expect(result.isValid).toBe(false);
    expect(result.error).toBe('Only one decimal point is allowed');
  });

  it('should reject more than 18 decimal places', () => {
    const result = validateDecimalInput('1.0000000000000000001'); // 19 decimals
    expect(result.isValid).toBe(false);
    expect(result.error).toBe('Maximum 18 decimal places allowed');
  });

  it('should reject leading zeros', () => {
    const result = validateDecimalInput('01.5');
    expect(result.isValid).toBe(false);
    expect(result.error).toBe('Invalid number format');
  });

  it('should accept zero with decimal', () => {
    expect(validateDecimalInput('0.1')).toEqual({ isValid: true });
  });

  it('should reject negative numbers', () => {
    const result = validateDecimalInput('-1.5');
    expect(result.isValid).toBe(false);
    expect(result.error).toBe('Only numbers and decimal point are allowed');
  });

  it('should reject zero amount', () => {
    const result = validateDecimalInput('0');
    expect(result.isValid).toBe(false);
    expect(result.error).toBe('Amount must be greater than 0');
  });

  it('should reject zero with decimals', () => {
    const result = validateDecimalInput('0.0');
    expect(result.isValid).toBe(false);
    expect(result.error).toBe('Amount must be greater than 0');
  });
});

describe('validateSufficientBalance', () => {
  it('should accept amount less than balance', () => {
    expect(validateSufficientBalance('1.0', '2.0', 'ETH')).toEqual({ isValid: true });
  });

  it('should accept amount equal to balance', () => {
    expect(validateSufficientBalance('1.0', '1.0', 'ETH')).toEqual({ isValid: true });
  });

  it('should reject amount greater than balance', () => {
    const result = validateSufficientBalance('2.0', '1.0', 'ETH');
    expect(result.isValid).toBe(false);
    expect(result.error).toBe('Insufficient ETH balance. Available: 1.0 ETH');
  });

  it('should handle WETH token type', () => {
    const result = validateSufficientBalance('2.0', '1.0', 'WETH');
    expect(result.isValid).toBe(false);
    expect(result.error).toBe('Insufficient WETH balance. Available: 1.0 WETH');
  });

  it('should accept empty amount', () => {
    expect(validateSufficientBalance('', '1.0', 'ETH')).toEqual({ isValid: true });
  });

  it('should handle invalid amount format', () => {
    const result = validateSufficientBalance('invalid', '1.0', 'ETH');
    expect(result.isValid).toBe(false);
    expect(result.error).toBe('Invalid amount format');
  });
});

describe('sanitizeAmountInput', () => {
  it('should remove invalid characters', () => {
    expect(sanitizeAmountInput('1.5abc')).toBe('1.5');
    expect(sanitizeAmountInput('a1b.5c')).toBe('1.5');
  });

  it('should handle multiple decimal points', () => {
    expect(sanitizeAmountInput('1.5.2')).toBe('1.52');
    expect(sanitizeAmountInput('1..5')).toBe('1.5');
  });

  it('should limit decimal places to 18', () => {
    const input = '1.' + '0'.repeat(20); // 20 decimal places
    const expected = '1.' + '0'.repeat(18); // 18 decimal places
    expect(sanitizeAmountInput(input)).toBe(expected);
  });

  it('should remove leading zeros', () => {
    expect(sanitizeAmountInput('001.5')).toBe('1.5');
    expect(sanitizeAmountInput('000')).toBe('0');
  });

  it('should preserve decimal values starting with 0', () => {
    expect(sanitizeAmountInput('0.5')).toBe('0.5');
  });

  it('should handle empty string', () => {
    expect(sanitizeAmountInput('')).toBe('');
  });
});

describe('getInsufficientFundsMessage', () => {
  it('should return correct message for ETH', () => {
    expect(getInsufficientFundsMessage('ETH', '1.5')).toBe(
      'Insufficient ETH balance. You have 1.5 ETH available (gas fees required).'
    );
  });

  it('should return correct message for WETH', () => {
    expect(getInsufficientFundsMessage('WETH', '2.0')).toBe(
      'Insufficient WETH balance. You have 2.0 WETH available.'
    );
  });
});

describe('validateSwapInput', () => {
  it('should validate format and balance together', () => {
    expect(validateSwapInput('1.0', '2.0', 'ETH')).toEqual({ isValid: true });
  });

  it('should return format error first', () => {
    const result = validateSwapInput('1.5a', '2.0', 'ETH');
    expect(result.isValid).toBe(false);
    expect(result.error).toBe('Only numbers and decimal point are allowed');
  });

  it('should return balance error if format is valid', () => {
    const result = validateSwapInput('3.0', '2.0', 'ETH');
    expect(result.isValid).toBe(false);
    expect(result.error).toBe('Insufficient ETH balance. Available: 2.0 ETH');
  });

  it('should accept empty input', () => {
    expect(validateSwapInput('', '2.0', 'ETH')).toEqual({ isValid: true });
  });
});

describe('validateInputRealTime', () => {
  it('should sanitize and validate input', () => {
    const result = validateInputRealTime('1.5abc', '2.0', 'ETH');
    expect(result.sanitizedValue).toBe('1.5');
    expect(result.isValid).toBe(true);
    expect(result.error).toBeUndefined();
  });

  it('should return validation error', () => {
    const result = validateInputRealTime('3.0', '2.0', 'ETH');
    expect(result.sanitizedValue).toBe('3.0');
    expect(result.isValid).toBe(false);
    expect(result.error).toBe('Insufficient ETH balance. Available: 2.0 ETH');
  });

  it('should handle invalid characters and insufficient balance', () => {
    const result = validateInputRealTime('3.0abc', '2.0', 'ETH');
    expect(result.sanitizedValue).toBe('3.0');
    expect(result.isValid).toBe(false);
    expect(result.error).toBe('Insufficient ETH balance. Available: 2.0 ETH');
  });
});

// Additional comprehensive validation tests
describe('Edge case validation', () => {
  describe('validateDecimalInput edge cases', () => {
    it('should handle very long decimal strings', () => {
      const longDecimal = '1.' + '0'.repeat(50);
      const result = validateDecimalInput(longDecimal);
      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Maximum 18 decimal places allowed');
    });

    it('should handle strings with only decimal point', () => {
      const result = validateDecimalInput('.');
      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Please enter a valid positive number');
    });

    it('should handle strings starting with decimal point', () => {
      const result = validateDecimalInput('.5');
      expect(result.isValid).toBe(true);
    });

    it('should handle strings ending with decimal point', () => {
      const result = validateDecimalInput('5.');
      expect(result.isValid).toBe(true);
    });

    it('should handle whitespace input', () => {
      const result = validateDecimalInput('   ');
      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Only numbers and decimal point are allowed');
    });

    it('should handle unicode characters', () => {
      const result = validateDecimalInput('1.5€');
      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Only numbers and decimal point are allowed');
    });

    it('should handle scientific notation', () => {
      const result = validateDecimalInput('1e-18');
      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Only numbers and decimal point are allowed');
    });
  });

  describe('validateSufficientBalance edge cases', () => {
    it('should handle very small amounts', () => {
      const result = validateSufficientBalance('0.000000000000000001', '0.000000000000000002', 'ETH');
      expect(result.isValid).toBe(true);
    });

    it('should handle very large amounts', () => {
      const result = validateSufficientBalance('999999999999999999', '1000000000000000000', 'ETH');
      expect(result.isValid).toBe(true);
    });

    it('should handle precision edge cases', () => {
      const result = validateSufficientBalance('1.000000000000000001', '1.000000000000000000', 'ETH');
      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Insufficient ETH balance. Available: 1.000000000000000000 ETH');
    });

    it('should handle malformed balance strings', () => {
      const result = validateSufficientBalance('1.0', 'invalid', 'ETH');
      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Invalid amount format');
    });

    it('should handle negative balances', () => {
      const result = validateSufficientBalance('1.0', '-1.0', 'ETH');
      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Insufficient ETH balance. Available: -1.0 ETH'); // Current implementation behavior
    });
  });

  describe('sanitizeAmountInput edge cases', () => {
    it('should handle mixed invalid characters', () => {
      expect(sanitizeAmountInput('1a.b2c3d')).toBe('1.23');
    });

    it('should handle multiple consecutive decimal points', () => {
      expect(sanitizeAmountInput('1...5')).toBe('1.5');
    });

    it('should handle decimal points at start and end', () => {
      expect(sanitizeAmountInput('.123.')).toBe('.123');
    });

    it('should handle only invalid characters', () => {
      expect(sanitizeAmountInput('abcdef')).toBe('');
    });

    it('should handle very long input strings', () => {
      const longInput = '1.' + '2'.repeat(50) + 'abc';
      const expected = '1.' + '2'.repeat(18);
      expect(sanitizeAmountInput(longInput)).toBe(expected);
    });

    it('should handle leading zeros with decimals', () => {
      expect(sanitizeAmountInput('000.123')).toBe('.123'); // Current implementation behavior
    });

    it('should handle multiple leading zeros', () => {
      expect(sanitizeAmountInput('00000123')).toBe('123');
    });

    it('should preserve single zero', () => {
      expect(sanitizeAmountInput('0')).toBe('0');
    });
  });
});

describe('Error message generation', () => {
  describe('getInsufficientFundsMessage edge cases', () => {
    it('should handle very small balances', () => {
      const message = getInsufficientFundsMessage('ETH', '0.0000001');
      expect(message).toBe('Insufficient ETH balance. You have < 0.000001 ETH available (gas fees required).');
    });

    it('should handle zero balance', () => {
      const message = getInsufficientFundsMessage('ETH', '0');
      expect(message).toBe('Insufficient ETH balance. You have < 0.000001 ETH available (gas fees required).');
    });

    it('should handle negative balance', () => {
      const message = getInsufficientFundsMessage('ETH', '-1');
      expect(message).toBe('Insufficient ETH balance. You have < 0.000001 ETH available (gas fees required).');
    });

    it('should handle WETH with small balance', () => {
      const message = getInsufficientFundsMessage('WETH', '0.0000001');
      expect(message).toBe('Insufficient WETH balance. You have < 0.000001 WETH available.');
    });

    it('should handle normal balances', () => {
      const message = getInsufficientFundsMessage('ETH', '1.5');
      expect(message).toBe('Insufficient ETH balance. You have 1.5 ETH available (gas fees required).');
    });
  });

  describe('getValidationErrorMessage edge cases', () => {
    it('should handle all known error types', () => {
      const errorTypes = [
        'Only one decimal point is allowed',
        'Maximum 18 decimal places allowed',
        'Only numbers and decimal point are allowed',
        'Amount must be greater than 0',
        'Invalid number format',
        'Insufficient ETH balance. Available: 1.0 ETH'
      ];

      errorTypes.forEach(error => {
        const message = getValidationErrorMessage(error, 'ETH');
        expect(message).toBeTruthy();
        expect(typeof message).toBe('string');
      });
    });

    it('should return original error for unknown types', () => {
      const unknownError = 'Some unknown error';
      const message = getValidationErrorMessage(unknownError, 'ETH');
      expect(message).toBe(unknownError);
    });

    it('should handle empty error string', () => {
      const message = getValidationErrorMessage('', 'ETH');
      expect(message).toBe('');
    });
  });
});

describe('Complex validation scenarios', () => {
  describe('validateSwapInput complex cases', () => {
    it('should prioritize format errors over balance errors', () => {
      const result = validateSwapInput('1.5.2', '1.0', 'ETH');
      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Only one decimal point is allowed');
    });

    it('should handle edge case amounts', () => {
      const result = validateSwapInput('0.000000000000000001', '0.000000000000000002', 'ETH');
      expect(result.isValid).toBe(true);
    });

    it('should handle maximum precision amounts', () => {
      const maxPrecision = '1.' + '0'.repeat(18);
      const result = validateSwapInput(maxPrecision, '2.0', 'ETH');
      expect(result.isValid).toBe(true);
    });

    it('should reject over-precision amounts', () => {
      const overPrecision = '1.' + '0'.repeat(19);
      const result = validateSwapInput(overPrecision, '2.0', 'ETH');
      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Maximum 18 decimal places allowed');
    });
  });

  describe('validateInputRealTime complex cases', () => {
    it('should sanitize and validate in one step', () => {
      const result = validateInputRealTime('1.5abc.def', '2.0', 'ETH');
      expect(result.sanitizedValue).toBe('1.5');
      expect(result.isValid).toBe(true);
      expect(result.error).toBeUndefined();
    });

    it('should handle sanitization that creates invalid amounts', () => {
      const result = validateInputRealTime('abc', '2.0', 'ETH');
      expect(result.sanitizedValue).toBe('');
      expect(result.isValid).toBe(true); // Empty is valid
      expect(result.error).toBeUndefined();
    });

    it('should handle sanitization with balance validation', () => {
      const result = validateInputRealTime('3.0abc', '2.0', 'ETH');
      expect(result.sanitizedValue).toBe('3.0');
      expect(result.isValid).toBe(false);
      expect(result.error).toBe('Insufficient ETH balance. Available: 2.0 ETH');
    });

    it('should handle complex invalid input', () => {
      const result = validateInputRealTime('1.2.3.4abc', '2.0', 'ETH');
      expect(result.sanitizedValue).toBe('1.234');
      expect(result.isValid).toBe(true);
      expect(result.error).toBeUndefined();
    });
  });
});

describe('Performance and boundary testing', () => {
  it('should handle very long input strings efficiently', () => {
    const longInput = 'a'.repeat(1000) + '1.5' + 'b'.repeat(1000);
    const start = performance.now();
    const result = sanitizeAmountInput(longInput);
    const end = performance.now();
    
    expect(result).toBe('1.5');
    expect(end - start).toBeLessThan(100); // Should complete in less than 100ms
  });

  it('should handle repeated validation calls', () => {
    const start = performance.now();
    
    for (let i = 0; i < 1000; i++) {
      validateDecimalInput('1.5');
    }
    
    const end = performance.now();
    expect(end - start).toBeLessThan(100); // Should complete in less than 100ms
  });

  it('should handle boundary values for BigInt conversion', () => {
    // Test with maximum safe integer
    const maxSafe = Number.MAX_SAFE_INTEGER.toString();
    const result = validateSufficientBalance('1', maxSafe, 'ETH');
    expect(result.isValid).toBe(true);
  });
});