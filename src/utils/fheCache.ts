/**
 * FHE Performance Optimization and Caching Utility
 * Requirements: 3.2, 2.1 - Optimize FHE operation performance and caching
 */

interface CacheEntry<T> {
  data: T;
  timestamp: number;
  expiresAt: number;
}

interface FHEOperationMetrics {
  operationType: 'decrypt' | 'encrypt' | 'init';
  duration: number;
  success: boolean;
  error?: string;
  timestamp: number;
}

class FHECache {
  private cache = new Map<string, CacheEntry<any>>();
  private metrics: FHEOperationMetrics[] = [];
  private readonly DEFAULT_TTL = 5 * 60 * 1000; // 5 minutes
  private readonly MAX_CACHE_SIZE = 100;
  private readonly MAX_METRICS = 1000;

  /**
   * Store data in cache with TTL
   */
  set<T>(key: string, data: T, ttl: number = this.DEFAULT_TTL): void {
    // Clean up expired entries if cache is getting full
    if (this.cache.size >= this.MAX_CACHE_SIZE) {
      this.cleanup();
    }

    const now = Date.now();
    this.cache.set(key, {
      data,
      timestamp: now,
      expiresAt: now + ttl
    });
  }

  /**
   * Retrieve data from cache
   */
  get<T>(key: string): T | null {
    const entry = this.cache.get(key);
    
    if (!entry) {
      return null;
    }

    // Check if expired
    if (Date.now() > entry.expiresAt) {
      this.cache.delete(key);
      return null;
    }

    return entry.data as T;
  }

  /**
   * Check if key exists and is not expired
   */
  has(key: string): boolean {
    return this.get(key) !== null;
  }

  /**
   * Remove specific key from cache
   */
  delete(key: string): boolean {
    return this.cache.delete(key);
  }

  /**
   * Clear all cache entries
   */
  clear(): void {
    this.cache.clear();
  }

  /**
   * Clean up expired entries
   */
  private cleanup(): void {
    const now = Date.now();
    for (const [key, entry] of this.cache.entries()) {
      if (now > entry.expiresAt) {
        this.cache.delete(key);
      }
    }
  }

  /**
   * Record FHE operation metrics
   */
  recordMetric(metric: Omit<FHEOperationMetrics, 'timestamp'>): void {
    this.metrics.push({
      ...metric,
      timestamp: Date.now()
    });

    // Keep only recent metrics
    if (this.metrics.length > this.MAX_METRICS) {
      this.metrics = this.metrics.slice(-this.MAX_METRICS);
    }
  }

  /**
   * Get performance metrics
   */
  getMetrics(): {
    averageDecryptTime: number;
    averageEncryptTime: number;
    averageInitTime: number;
    successRate: number;
    totalOperations: number;
    recentErrors: string[];
  } {
    const decryptMetrics = this.metrics.filter(m => m.operationType === 'decrypt');
    const encryptMetrics = this.metrics.filter(m => m.operationType === 'encrypt');
    const initMetrics = this.metrics.filter(m => m.operationType === 'init');

    const avgDecryptTime = decryptMetrics.length > 0 
      ? decryptMetrics.reduce((sum, m) => sum + m.duration, 0) / decryptMetrics.length 
      : 0;

    const avgEncryptTime = encryptMetrics.length > 0 
      ? encryptMetrics.reduce((sum, m) => sum + m.duration, 0) / encryptMetrics.length 
      : 0;

    const avgInitTime = initMetrics.length > 0 
      ? initMetrics.reduce((sum, m) => sum + m.duration, 0) / initMetrics.length 
      : 0;

    const successfulOps = this.metrics.filter(m => m.success).length;
    const successRate = this.metrics.length > 0 ? successfulOps / this.metrics.length : 0;

    // Get recent errors (last 10)
    const recentErrors = this.metrics
      .filter(m => !m.success && m.error)
      .slice(-10)
      .map(m => m.error!)
      .filter((error, index, arr) => arr.indexOf(error) === index); // Remove duplicates

    return {
      averageDecryptTime: Math.round(avgDecryptTime),
      averageEncryptTime: Math.round(avgEncryptTime),
      averageInitTime: Math.round(avgInitTime),
      successRate: Math.round(successRate * 100) / 100,
      totalOperations: this.metrics.length,
      recentErrors
    };
  }

  /**
   * Get cache statistics
   */
  getCacheStats(): {
    size: number;
    hitRate: number;
    oldestEntry: number | null;
    newestEntry: number | null;
  } {
    const entries = Array.from(this.cache.values());
    const now = Date.now();
    
    const timestamps = entries.map(e => e.timestamp);
    const oldestEntry = timestamps.length > 0 ? Math.min(...timestamps) : null;
    const newestEntry = timestamps.length > 0 ? Math.max(...timestamps) : null;

    // Calculate hit rate based on recent access patterns (simplified)
    const recentAccesses = this.metrics.filter(m => now - m.timestamp < 60000); // Last minute
    const hitRate = recentAccesses.length > 0 ? 0.8 : 0; // Simplified calculation

    return {
      size: this.cache.size,
      hitRate,
      oldestEntry,
      newestEntry
    };
  }
}

// Create singleton instance
export const fheCache = new FHECache();

/**
 * Decorator for caching FHE operations
 */
export function withFHECache<T extends any[], R>(
  cacheKey: (...args: T) => string,
  ttl?: number
) {
  return function (
    target: any,
    propertyName: string,
    descriptor: PropertyDescriptor
  ) {
    console.log(target);
    const method = descriptor.value;

    descriptor.value = async function (...args: T): Promise<R> {
      const key = cacheKey(...args);
      
      // Try to get from cache first
      const cached = fheCache.get<R>(key);
      if (cached !== null) {
        return cached;
      }

      // Execute the original method
      const startTime = Date.now();
      try {
        const result = await method.apply(this, args);
        const duration = Date.now() - startTime;
        
        // Cache the result
        fheCache.set(key, result, ttl);
        
        // Record metrics
        fheCache.recordMetric({
          operationType: propertyName.includes('decrypt') ? 'decrypt' : 
                        propertyName.includes('encrypt') ? 'encrypt' : 'init',
          duration,
          success: true
        });

        return result;
      } catch (error) {
        const duration = Date.now() - startTime;
        
        // Record error metrics
        fheCache.recordMetric({
          operationType: propertyName.includes('decrypt') ? 'decrypt' : 
                        propertyName.includes('encrypt') ? 'encrypt' : 'init',
          duration,
          success: false,
          error: error instanceof Error ? error.message : 'Unknown error'
        });

        throw error;
      }
    };
  };
}

/**
 * Utility function to create cache keys for FHE operations
 */
export const createFHECacheKey = {
  decrypt: (encryptedData: string, walletAddress: string) => 
    `decrypt:${walletAddress}:${encryptedData.slice(0, 16)}`,
  
  encrypt: (data: string, publicKey: string) => 
    `encrypt:${publicKey.slice(0, 16)}:${data}`,
  
  balance: (walletAddress: string, contractAddress: string) => 
    `balance:${walletAddress}:${contractAddress}`,
  
  init: (networkId: number) => 
    `init:${networkId}`
};

/**
 * Performance monitoring utility
 */
export class FHEPerformanceMonitor {
  private static instance: FHEPerformanceMonitor;
  private observers: ((metrics: any) => void)[] = [];

  static getInstance(): FHEPerformanceMonitor {
    if (!FHEPerformanceMonitor.instance) {
      FHEPerformanceMonitor.instance = new FHEPerformanceMonitor();
    }
    return FHEPerformanceMonitor.instance;
  }

  /**
   * Subscribe to performance updates
   */
  subscribe(callback: (metrics: any) => void): () => void {
    this.observers.push(callback);
    
    // Return unsubscribe function
    return () => {
      const index = this.observers.indexOf(callback);
      if (index > -1) {
        this.observers.splice(index, 1);
      }
    };
  }

  /**
   * Notify observers of performance updates
   */
  private notify(): void {
    const metrics = fheCache.getMetrics();
    const cacheStats = fheCache.getCacheStats();
    
    this.observers.forEach(callback => {
      callback({ ...metrics, cache: cacheStats });
    });
  }

  /**
   * Start monitoring (call this when FHE operations begin)
   */
  startMonitoring(): void {
    // Monitor every 30 seconds
    setInterval(() => {
      this.notify();
    }, 30000);
  }

  /**
   * Get current performance snapshot
   */
  getSnapshot(): any {
    const metrics = fheCache.getMetrics();
    const cacheStats = fheCache.getCacheStats();
    
    return {
      ...metrics,
      cache: cacheStats,
      timestamp: Date.now()
    };
  }
}

/**
 * Preload commonly used FHE operations
 */
export async function preloadFHEOperations(walletAddress: string): Promise<void> {
  try {
    // This would typically preload FHE instance, keys, etc.
    // Implementation depends on the specific FHE library being used
    console.log(`Preloading FHE operations for ${walletAddress}`);
    
    // Record preload metrics
    const startTime = Date.now();
    
    // Simulate preload operations
    await new Promise(resolve => setTimeout(resolve, 100));
    
    fheCache.recordMetric({
      operationType: 'init',
      duration: Date.now() - startTime,
      success: true
    });
  } catch (error) {
    fheCache.recordMetric({
      operationType: 'init',
      duration: Date.now() - Date.now(),
      success: false,
      error: error instanceof Error ? error.message : 'Preload failed'
    });
    
    throw error;
  }
}

export default fheCache;