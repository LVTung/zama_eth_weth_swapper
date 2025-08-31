import React, { useState, useEffect } from 'react';
import { FHEPerformanceMonitor } from '../utils/fheCache';
import './FHEPerformanceDashboard.css';

interface PerformanceData {
  averageDecryptTime: number;
  averageEncryptTime: number;
  averageInitTime: number;
  successRate: number;
  totalOperations: number;
  recentErrors: string[];
  cache: {
    size: number;
    hitRate: number;
    oldestEntry: number | null;
    newestEntry: number | null;
  };
  timestamp: number;
}

interface FHEPerformanceDashboardProps {
  isVisible?: boolean;
  onClose?: () => void;
}

/**
 * FHE Performance Dashboard Component
 * Requirements: 3.2, 2.1 - Performance monitoring and optimization for FHE operations
 */
export const FHEPerformanceDashboard: React.FC<FHEPerformanceDashboardProps> = ({
  isVisible = false,
  onClose
}) => {
  const [performanceData, setPerformanceData] = useState<PerformanceData | null>(null);
  const [isExpanded, setIsExpanded] = useState(false);

  useEffect(() => {
    if (!isVisible) return;

    const monitor = FHEPerformanceMonitor.getInstance();
    
    // Get initial data
    setPerformanceData(monitor.getSnapshot());

    // Subscribe to updates
    const unsubscribe = monitor.subscribe((data) => {
      setPerformanceData(data);
    });

    return unsubscribe;
  }, [isVisible]);

  if (!isVisible || !performanceData) {
    return null;
  }

  const formatTime = (ms: number) => {
    if (ms < 1000) return `${ms}ms`;
    return `${(ms / 1000).toFixed(1)}s`;
  };

  const formatPercentage = (value: number) => {
    return `${(value * 100).toFixed(1)}%`;
  };

  const getPerformanceStatus = () => {
    if (performanceData.successRate < 0.8) return 'poor';
    if (performanceData.averageDecryptTime > 5000) return 'slow';
    if (performanceData.cache.hitRate > 0.7) return 'excellent';
    return 'good';
  };

  const status = getPerformanceStatus();

  return (
    <div className={`fhe-performance-dashboard ${isExpanded ? 'expanded' : 'collapsed'}`}>
      <div className="dashboard-header">
        <div className="dashboard-title">
          <span className="performance-icon">📊</span>
          <span>FHE Performance</span>
          <div className={`status-indicator ${status}`} title={`Performance: ${status}`}>
            {status === 'excellent' && '🟢'}
            {status === 'good' && '🟡'}
            {status === 'slow' && '🟠'}
            {status === 'poor' && '🔴'}
          </div>
        </div>
        
        <div className="dashboard-controls">
          <button 
            className="expand-button"
            onClick={() => setIsExpanded(!isExpanded)}
            title={isExpanded ? 'Collapse dashboard' : 'Expand dashboard'}
          >
            {isExpanded ? '▼' : '▶'}
          </button>
          {onClose && (
            <button 
              className="close-button"
              onClick={onClose}
              title="Close dashboard"
            >
              ✕
            </button>
          )}
        </div>
      </div>

      {isExpanded && (
        <div className="dashboard-content">
          {/* Quick Stats */}
          <div className="quick-stats">
            <div className="stat-item">
              <span className="stat-label">Decrypt Time</span>
              <span className="stat-value">{formatTime(performanceData.averageDecryptTime)}</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Success Rate</span>
              <span className="stat-value">{formatPercentage(performanceData.successRate)}</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Cache Hit Rate</span>
              <span className="stat-value">{formatPercentage(performanceData.cache.hitRate)}</span>
            </div>
            <div className="stat-item">
              <span className="stat-label">Total Ops</span>
              <span className="stat-value">{performanceData.totalOperations}</span>
            </div>
          </div>

          {/* Detailed Metrics */}
          <div className="detailed-metrics">
            <div className="metric-section">
              <h4>Operation Times</h4>
              <div className="metric-grid">
                <div className="metric-item">
                  <span className="metric-label">Decrypt</span>
                  <div className="metric-bar">
                    <div 
                      className="metric-fill decrypt"
                      style={{ width: `${Math.min(performanceData.averageDecryptTime / 50, 100)}%` }}
                    />
                  </div>
                  <span className="metric-value">{formatTime(performanceData.averageDecryptTime)}</span>
                </div>
                
                <div className="metric-item">
                  <span className="metric-label">Encrypt</span>
                  <div className="metric-bar">
                    <div 
                      className="metric-fill encrypt"
                      style={{ width: `${Math.min(performanceData.averageEncryptTime / 50, 100)}%` }}
                    />
                  </div>
                  <span className="metric-value">{formatTime(performanceData.averageEncryptTime)}</span>
                </div>
                
                <div className="metric-item">
                  <span className="metric-label">Init</span>
                  <div className="metric-bar">
                    <div 
                      className="metric-fill init"
                      style={{ width: `${Math.min(performanceData.averageInitTime / 100, 100)}%` }}
                    />
                  </div>
                  <span className="metric-value">{formatTime(performanceData.averageInitTime)}</span>
                </div>
              </div>
            </div>

            <div className="metric-section">
              <h4>Cache Performance</h4>
              <div className="cache-stats">
                <div className="cache-item">
                  <span className="cache-label">Cache Size</span>
                  <span className="cache-value">{performanceData.cache.size} entries</span>
                </div>
                <div className="cache-item">
                  <span className="cache-label">Hit Rate</span>
                  <div className="cache-progress">
                    <div 
                      className="cache-progress-fill"
                      style={{ width: `${performanceData.cache.hitRate * 100}%` }}
                    />
                  </div>
                  <span className="cache-value">{formatPercentage(performanceData.cache.hitRate)}</span>
                </div>
              </div>
            </div>

            {/* Recent Errors */}
            {performanceData.recentErrors.length > 0 && (
              <div className="metric-section">
                <h4>Recent Issues</h4>
                <div className="error-list">
                  {performanceData.recentErrors.slice(0, 3).map((error, index) => (
                    <div key={index} className="error-item">
                      <span className="error-icon">⚠️</span>
                      <span className="error-text">{error}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Performance Recommendations */}
            <div className="metric-section">
              <h4>Recommendations</h4>
              <div className="recommendations">
                {performanceData.averageDecryptTime > 3000 && (
                  <div className="recommendation">
                    <span className="rec-icon">💡</span>
                    <span className="rec-text">Decryption is slow. Consider caching results longer.</span>
                  </div>
                )}
                
                {performanceData.cache.hitRate < 0.5 && (
                  <div className="recommendation">
                    <span className="rec-icon">💡</span>
                    <span className="rec-text">Low cache hit rate. Increase cache TTL or size.</span>
                  </div>
                )}
                
                {performanceData.successRate < 0.9 && (
                  <div className="recommendation">
                    <span className="rec-icon">⚠️</span>
                    <span className="rec-text">High failure rate detected. Check network connectivity.</span>
                  </div>
                )}
                
                {performanceData.totalOperations > 100 && performanceData.cache.hitRate > 0.8 && (
                  <div className="recommendation">
                    <span className="rec-icon">✅</span>
                    <span className="rec-text">Performance is optimal. Cache is working well.</span>
                  </div>
                )}
              </div>
            </div>
          </div>

          {/* Footer */}
          <div className="dashboard-footer">
            <span className="last-updated">
              Last updated: {new Date(performanceData.timestamp).toLocaleTimeString()}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};

export default FHEPerformanceDashboard;