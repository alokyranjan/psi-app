// PSI Processing Configuration
// This file contains configuration presets and utility functions for PSI processing

// Default configuration values
const DEFAULT_CONFIG = {
  maxConcurrency: 10,
  batchSize: 50,
  delayBetweenBatches: 2000, // 2 seconds
  retryAttempts: 2,
  retryDelay: 1000, // 1 second
  requestTimeout: 90000, // 90 seconds (Google's API timeout is 120s)
};

// Preset configurations for different use cases
const PRESETS = {
  conservative: {
    maxConcurrency: 3,
    batchSize: 20,
    delayBetweenBatches: 3000,
    retryAttempts: 3,
    retryDelay: 2000,
    requestTimeout: 120000, // 2 minutes (max reliability)
  },
  balanced: {
    maxConcurrency: 10,
    batchSize: 50,
    delayBetweenBatches: 2000,
    retryAttempts: 3,
    retryDelay: 1000,
    requestTimeout: 90000, // 90 seconds (good balance)
  },
  aggressive: {
    maxConcurrency: 20,
    batchSize: 100,
    delayBetweenBatches: 1000,
    retryAttempts: 2,
    retryDelay: 500,
    requestTimeout: 60000, // 1 minute (faster failure)
  },
};

/**
 * Get PSI configuration based on preset or environment variables
 * @param {string} preset - The preset name (conservative, balanced, aggressive)
 * @returns {object} Configuration object
 */
export function getPsiConfig(preset = 'balanced') {
  const baseConfig = PRESETS[preset] || PRESETS.balanced;
  
  // Override with environment variables if provided
  return {
    maxConcurrency: parseInt(process.env.PSI_MAX_CONCURRENCY) || baseConfig.maxConcurrency,
    batchSize: parseInt(process.env.PSI_BATCH_SIZE) || baseConfig.batchSize,
    delayBetweenBatches: parseInt(process.env.PSI_DELAY_BETWEEN_BATCHES) || baseConfig.delayBetweenBatches,
    retryAttempts: parseInt(process.env.PSI_RETRY_ATTEMPTS) || baseConfig.retryAttempts,
    retryDelay: parseInt(process.env.PSI_RETRY_DELAY) || baseConfig.retryDelay,
    requestTimeout: parseInt(process.env.PSI_REQUEST_TIMEOUT) || baseConfig.requestTimeout,
  };
}

/**
 * Estimate processing time based on URL count and configuration
 * @param {number} urlCount - Number of URLs to process
 * @param {object} config - Configuration object
 * @returns {object} Estimation object with time and batch information
 */
export function estimateProcessingTime(urlCount, config) {
  const batchCount = Math.ceil(urlCount / config.batchSize);
  const urlsPerBatch = Math.min(config.batchSize, urlCount);
  
  // Estimate time per URL (including API call time and delays)
  const estimatedTimePerUrl = 2; // 2 seconds average per URL
  const timePerBatch = Math.ceil(urlsPerBatch / config.maxConcurrency) * estimatedTimePerUrl;
  const totalBatchTime = batchCount * timePerBatch;
  const totalDelayTime = (batchCount - 1) * (config.delayBetweenBatches / 1000);
  
  const estimatedTimeSeconds = totalBatchTime + totalDelayTime;
  const estimatedTimeMinutes = Math.ceil(estimatedTimeSeconds / 60);
  
  return {
    estimatedTimeSeconds,
    estimatedTimeMinutes,
    batchCount,
    urlsPerBatch,
    timePerBatch,
    config: config,
  };
}

/**
 * Validate API quota usage
 * @param {number} urlCount - Number of URLs to process
 * @param {number} dailyQuota - Daily API quota limit
 * @param {number} usedToday - Already used quota today
 * @returns {object} Validation result
 */
export function validateApiQuota(urlCount, dailyQuota = 25000, usedToday = 0) {
  const requestsNeeded = urlCount * 2; // Mobile + Desktop
  const remainingQuota = dailyQuota - usedToday;
  const canProcess = requestsNeeded <= remainingQuota;
  
  return {
    canProcess,
    requestsNeeded,
    remainingQuota,
    quotaUsagePercent: Math.round((requestsNeeded / remainingQuota) * 100),
  };
}

/**
 * Get performance recommendations based on URL count
 * @param {number} urlCount - Number of URLs to process
 * @returns {object} Recommendations object
 */
export function getPerformanceRecommendations(urlCount) {
  if (urlCount <= 50) {
    return {
      preset: 'balanced',
      reason: 'Small batch - balanced settings work well',
      estimatedTime: '2-5 minutes',
    };
  } else if (urlCount <= 200) {
    return {
      preset: 'balanced',
      reason: 'Medium batch - balanced settings recommended',
      estimatedTime: '5-15 minutes',
    };
  } else if (urlCount <= 1000) {
    return {
      preset: 'conservative',
      reason: 'Large batch - conservative settings for stability',
      estimatedTime: '15-45 minutes',
    };
  } else {
    return {
      preset: 'conservative',
      reason: 'Very large batch - conservative settings to avoid timeouts and API limits',
      estimatedTime: '45+ minutes',
      warning: 'Consider splitting into smaller batches for better reliability'
    };
  }
}

export default {
  getPsiConfig,
  estimateProcessingTime,
  validateApiQuota,
  getPerformanceRecommendations,
  PRESETS,
  DEFAULT_CONFIG,
}; 