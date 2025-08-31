import { parseEther } from 'viem';

export interface ValidationResult {
  isValid: boolean;
  error?: string;
}

/**
 * Validates decimal number input with maximum 18 decimals
 * Requirements: 1.2, 1.3
 */
export function validateDecimalInput(value: string): ValidationResult {
  // Empty string is valid (allows clearing input)
  if (value === '') {
    return { isValid: true };
  }

  // Check for multiple decimal points first
  const decimalCount = (value.match(/\./g) || []).length;
  if (decimalCount > 1) {
    return {
      isValid: false,
      error: 'Only one decimal point is allowed'
    };
  }

  // Check for invalid characters (only digits, one decimal point allowed)
  const validPattern = /^[0-9]*\.?[0-9]*$/;
  if (!validPattern.test(value)) {
    return {
      isValid: false,
      error: 'Only numbers and decimal point are allowed'
    };
  }

  // Check decimal places (max 18)
  const decimalIndex = value.indexOf('.');
  if (decimalIndex !== -1) {
    const decimalPlaces = value.length - decimalIndex - 1;
    if (decimalPlaces > 18) {
      return {
        isValid: false,
        error: 'Maximum 18 decimal places allowed'
      };
    }
  }

  // Check for leading zeros (except for values like "0.1")
  if (value.length > 1 && value.startsWith('0') && value[1] !== '.') {
    return {
      isValid: false,
      error: 'Invalid number format'
    };
  }

  // Check if value is a valid positive number
  const numValue = parseFloat(value);
  if (isNaN(numValue) || numValue < 0) {
    return {
      isValid: false,
      error: 'Please enter a valid positive number'
    };
  }

  // Check if value is zero
  if (numValue === 0) {
    return {
      isValid: false,
      error: 'Amount must be greater than 0'
    };
  }

  return { isValid: true };
}

/**
 * Validates if user has sufficient balance for the swap
 * Requirements: 3.4, 4.4
 */
export function validateSufficientBalance(
  amount: string,
  balance: string,
  tokenType: 'ETH' | 'WETH'
): ValidationResult {
  if (!amount || amount === '') {
    return { isValid: true };
  }

  try {
    const amountWei = parseEther(amount);
    const balanceWei = parseEther(balance);

    if (amountWei > balanceWei) {
      return {
        isValid: false,
        error: `Insufficient ${tokenType} balance. Available: ${balance} ${tokenType}`
      };
    }

    return { isValid: true };
  } catch (error) {
    return {
      isValid: false,
      error: 'Invalid amount format'
    };
  }
}

/**
 * Sanitizes input amount by removing invalid characters
 * Requirements: 1.4
 */
export function sanitizeAmountInput(value: string): string {
  // Remove any non-numeric characters except decimal point
  let sanitized = value.replace(/[^0-9.]/g, '');
  
  // Handle multiple decimal points - keep only the first one
  const firstDecimalIndex = sanitized.indexOf('.');
  if (firstDecimalIndex !== -1) {
    const beforeDecimal = sanitized.substring(0, firstDecimalIndex + 1);
    const afterDecimal = sanitized.substring(firstDecimalIndex + 1).replace(/\./g, '');
    sanitized = beforeDecimal + afterDecimal;
  }

  // Limit decimal places to 18
  const decimalIndex = sanitized.indexOf('.');
  if (decimalIndex !== -1 && sanitized.length - decimalIndex - 1 > 18) {
    sanitized = sanitized.substring(0, decimalIndex + 19);
  }

  // Remove leading zeros except for decimal values like "0.1"
  if (sanitized.length > 1 && sanitized.startsWith('0') && sanitized[1] !== '.') {
    sanitized = sanitized.replace(/^0+/, '');
    if (sanitized === '') {
      sanitized = '0';
    }
  }

  return sanitized;
}

/**
 * Gets user-friendly error message for insufficient funds
 * Requirements: 3.4, 4.4
 */
export function getInsufficientFundsMessage(
  tokenType: 'ETH' | 'WETH',
  availableBalance: string
): string {
  const balance = parseFloat(availableBalance);
  const formattedBalance = balance < 0.000001 ? '< 0.000001' : availableBalance;
  
  if (tokenType === 'ETH') {
    return `Insufficient ETH balance. You have ${formattedBalance} ETH available (gas fees required).`;
  }
  
  return `Insufficient ${tokenType} balance. You have ${formattedBalance} ${tokenType} available.`;
}

/**
 * Gets user-friendly error message for common input validation errors
 * Requirements: 1.4
 */
export function getValidationErrorMessage(error: string, tokenType: 'ETH' | 'WETH'): string {
  if (error.includes('decimal point')) {
    return 'Please use only one decimal point in your amount.';
  }
  
  if (error.includes('decimal places')) {
    return 'Maximum 18 decimal places allowed.';
  }
  
  if (error.includes('Only numbers')) {
    return 'Please enter only numbers and decimal point.';
  }
  
  if (error.includes('greater than 0')) {
    return `Please enter a ${tokenType} amount greater than 0.`;
  }
  
  if (error.includes('Invalid number')) {
    return 'Please enter a valid number format.';
  }
  
  if (error.includes('Insufficient')) {
    return error; // Already user-friendly
  }
  
  return error; // Fallback to original error
}

/**
 * Validates the complete input including format and balance
 * Requirements: 1.2, 1.3, 1.4, 3.4, 4.4
 */
export function validateSwapInput(
  amount: string,
  balance: string,
  tokenType: 'ETH' | 'WETH'
): ValidationResult {
  // First validate the decimal input format
  const formatValidation = validateDecimalInput(amount);
  if (!formatValidation.isValid) {
    return formatValidation;
  }

  // If format is valid and not empty, check balance
  if (amount && amount !== '') {
    const balanceValidation = validateSufficientBalance(amount, balance, tokenType);
    if (!balanceValidation.isValid) {
      return balanceValidation;
    }
  }

  return { isValid: true };
}

/**
 * Real-time validation for input fields with immediate feedback
 * Requirements: 1.4
 */
export function validateInputRealTime(
  value: string,
  balance: string,
  tokenType: 'ETH' | 'WETH'
): {
  isValid: boolean;
  error?: string;
  sanitizedValue: string;
} {
  const sanitizedValue = sanitizeAmountInput(value);
  const validation = validateSwapInput(sanitizedValue, balance, tokenType);

  return {
    isValid: validation.isValid,
    error: validation.error ? getValidationErrorMessage(validation.error, tokenType) : undefined,
    sanitizedValue
  };
}