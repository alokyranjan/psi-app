# PSI Analysis Optimization

## Overview

The PSI Dashboard has been optimized to process hundreds of URLs in parallel instead of sequentially, dramatically reducing processing time from hours to minutes.

## Performance Improvements

### Before Optimization
- **Sequential Processing**: One URL at a time
- **Time for 100 URLs**: ~13-15 minutes (8 seconds per URL)
- **Time for 500 URLs**: ~65-75 minutes
- **No retry logic**: Failed requests required manual reprocessing

### After Optimization
- **Parallel Processing**: Up to 10 URLs simultaneously
- **Time for 100 URLs**: ~2-3 minutes
- **Time for 500 URLs**: ~10-15 minutes
- **Smart retry logic**: Automatic retry with exponential backoff
- **Batch processing**: Respects API rate limits
- **Real-time progress**: Live updates with time estimates

## Configuration

### Environment Variables

You can customize the parallel processing behavior using these environment variables:

```bash
# Core settings
PSI_MAX_CONCURRENCY=10        # Max simultaneous requests
PSI_BATCH_SIZE=50             # URLs per batch
PSI_PRESET=balanced           # Use predefined preset

# Rate limiting
PSI_BATCH_DELAY=2000          # Delay between batches (ms)
PSI_REQUEST_DELAY=100         # Delay between requests (ms)

# Retry configuration
PSI_RETRY_ATTEMPTS=3          # Max retry attempts
PSI_RETRY_DELAY=1000          # Delay between retries (ms)

# API settings
PSI_API_TIMEOUT=60000         # Request timeout (ms)

# Logging
PSI_DETAILED_LOGGING=true     # Enable detailed logs
PSI_LOG_PROGRESS=true         # Log progress updates
```

### Presets

Three predefined configurations are available:

#### Conservative (Shared API Keys)
```javascript
{
  maxConcurrency: 3,
  batchSize: 20,
  delayBetweenBatches: 5000,
  retryAttempts: 2
}
```

#### Balanced (Default)
```javascript
{
  maxConcurrency: 10,
  batchSize: 50,
  delayBetweenBatches: 2000,
  retryAttempts: 3
}
```

#### Aggressive (Dedicated API Keys)
```javascript
{
  maxConcurrency: 20,
  batchSize: 100,
  delayBetweenBatches: 1000,
  retryAttempts: 5
}
```

## API Rate Limits

Google's PSI API allows:
- **25,000 requests per day**
- **240 requests per minute**

The optimization respects these limits through:
- Controlled concurrency
- Batch processing with delays
- Rate limiting between requests

## Real-time Updates

The dashboard now provides:
- **Processing estimates**: Time and batch predictions
- **Live progress**: Real-time completion percentage
- **Batch tracking**: Current batch and remaining time
- **Error handling**: Retry attempts and failure notifications

## Technical Implementation

### Parallel Processing Architecture

1. **Batch Creation**: URLs split into configurable batches
2. **Semaphore Control**: Limits concurrent requests
3. **Promise.all**: Parallel execution within batches
4. **Rate Limiting**: Delays between batches and requests
5. **Error Handling**: Retry logic with exponential backoff

### Key Components

- **Semaphore Class**: Controls concurrency
- **Batch Processing**: Manages rate limits
- **Retry Logic**: Handles API failures
- **Progress Tracking**: Real-time updates
- **Configuration System**: Flexible settings

## Usage Examples

### Basic Usage
```javascript
// Uses default balanced settings
PSI_PRESET=balanced npm run dev
```

### Conservative Mode (Shared API Key)
```javascript
PSI_PRESET=conservative npm run dev
```

### Custom Configuration
```javascript
PSI_MAX_CONCURRENCY=15 PSI_BATCH_SIZE=75 npm run dev
```

## Monitoring and Logs

The system provides detailed logging:

```
[Socket.io] Starting parallel processing for run ID: 1
[Socket.io] Found 250 URLs to process with 10 concurrent workers
[Socket.io] Estimated processing time: 5 minutes (5 batches)
[Socket.io] Processing batch 1/5 with 50 URLs
[Socket.io] Batch 1 completed in 45s. Progress: 20%
[Socket.io] Processing batch 2/5 with 50 URLs
...
```

## Best Practices

1. **Start Conservative**: Use default settings first
2. **Monitor Performance**: Watch logs for bottlenecks
3. **Adjust Gradually**: Increase concurrency slowly
4. **Respect Limits**: Don't exceed API quotas
5. **Handle Failures**: Review failed URLs and retry

## Troubleshooting

### Common Issues

**High Failure Rate**
- Reduce `maxConcurrency`
- Increase `delayBetweenBatches`
- Check API key limits

**Slow Processing**
- Increase `maxConcurrency` (up to 20)
- Reduce `delayBetweenBatches`
- Use `aggressive` preset

**API Quota Exceeded**
- Use `conservative` preset
- Reduce `batchSize`
- Increase delays

### Error Messages

- `PSI API timeout`: Increase `PSI_API_TIMEOUT`
- `Rate limit exceeded`: Reduce concurrency or increase delays
- `Invalid PSI response`: Check URL validity and API key

## Performance Metrics

Expected processing times with default settings:

| URLs | Sequential | Parallel | Improvement |
|------|------------|----------|-------------|
| 50   | 6-7 min    | 1-2 min  | 3-4x faster |
| 100  | 13-15 min  | 2-3 min  | 5-6x faster |
| 250  | 33-40 min  | 5-8 min  | 6-7x faster |
| 500  | 65-75 min  | 10-15 min| 5-6x faster |

*Times may vary based on network conditions and API response times.* 