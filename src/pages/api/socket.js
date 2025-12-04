import { Server } from 'socket.io';
import { fetchPsiApi } from '@/lib/psi';
import prisma from '@/lib/prisma';
import { getPsiConfig, estimateProcessingTime } from '@/lib/config';

// Get configuration (can be overridden with preset)
const PARALLEL_CONFIG = getPsiConfig(process.env.PSI_PRESET);

// Track cancelled runs and processing URLs
const cancelledRuns = new Set();
const processingUrls = new Map(); // Track when URLs started processing

// Circuit breaker for database operations
let databaseCircuitBreakerOpen = false;
let databaseFailureCount = 0;
const MAX_DB_FAILURES = 5;

function shouldBypassDatabase() {
  return databaseCircuitBreakerOpen;
}

function recordDatabaseFailure() {
  databaseFailureCount++;
  if (databaseFailureCount >= MAX_DB_FAILURES) {
    databaseCircuitBreakerOpen = true;
    console.error(`[Socket.io] Database circuit breaker OPEN after ${databaseFailureCount} failures. Bypassing all database operations.`);
  }
}

function resetDatabaseCircuitBreaker() {
  databaseFailureCount = 0;
  databaseCircuitBreakerOpen = false;
  console.log('[Socket.io] Database circuit breaker RESET. Database operations restored.');
}

// Database health monitoring
async function checkDatabaseHealth() {
  if (shouldBypassDatabase()) {
    // Try to restore database connection
    try {
      await Promise.race([
        prisma.$queryRaw`SELECT 1`,
        new Promise((_, reject) => 
          setTimeout(() => reject(new Error('Health check timeout')), 3000)
        )
      ]);
      resetDatabaseCircuitBreaker();
      return true;
    } catch (error) {
      console.error('[Socket.io] Database still unhealthy, circuit breaker remains open:', error);
      return false;
    }
  }
  
  try {
    // Simple query to test database connectivity
    await Promise.race([
      prisma.$queryRaw`SELECT 1`,
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Health check timeout')), 5000)
      )
    ]);
    return true;
  } catch (error) {
    console.error('[Socket.io] Database health check failed:', error);
    recordDatabaseFailure();
    return false;
  }
}

// Enhanced processing with parallel execution
async function processPsiRun(io, runId) {
  console.log(`[Socket.io] Starting parallel processing for run ID: ${runId}`);
  
  const resultsToProcess = await prisma.psiResult.findMany({
    where: { runId: runId, status: 'PENDING' },
  });

  const urlCount = resultsToProcess.length;
  const estimate = estimateProcessingTime(urlCount, PARALLEL_CONFIG);
  
  console.log(`[Socket.io] Found ${urlCount} URLs to process with ${PARALLEL_CONFIG.maxConcurrency} concurrent workers`);
  console.log(`[Socket.io] Estimated processing time: ${estimate.estimatedTimeMinutes} minutes (${estimate.batchCount} batches)`);
  
  // Start periodic cleanup for stuck URLs and database health monitoring
  const cleanupInterval = setInterval(async () => {
    if (!cancelledRuns.has(runId)) {
      // Check database health
      const isHealthy = await checkDatabaseHealth();
      if (!isHealthy) {
        console.error(`[Socket.io] Database unhealthy during run ${runId}. Consider stopping the run.`);
      }
      
      await cleanupStuckUrls(io, runId);
    }
  }, 60000); // Run cleanup every minute
  
  // Emit processing started event with estimate
  io.emit('processing-started', { 
    runId, 
    totalUrls: urlCount, 
    estimate 
  });

  // Process URLs in batches to respect rate limits
  const batches = createBatches(resultsToProcess, PARALLEL_CONFIG.batchSize);
  const startTime = Date.now();
  let processedCount = 0;
  
  for (let batchIndex = 0; batchIndex < batches.length; batchIndex++) {
      // Check if run has been cancelled
  if (cancelledRuns.has(runId)) {
    console.log(`[Socket.io] Run ${runId} has been cancelled. Stopping processing.`);
    clearInterval(cleanupInterval);
    await handleRunCancellation(io, runId);
    return;
  }
    
    const batch = batches[batchIndex];
    const batchStartTime = Date.now();
    
    console.log(`[Socket.io] Processing batch ${batchIndex + 1}/${batches.length} with ${batch.length} URLs`);
    
    // Process batch with controlled concurrency
    await processBatchWithConcurrency(io, batch, PARALLEL_CONFIG.maxConcurrency, runId);
    
    processedCount += batch.length;
    const batchDuration = Date.now() - batchStartTime;
    const totalDuration = Date.now() - startTime;
    const progressPercent = Math.round((processedCount / urlCount) * 100);
    
    // Emit progress update
    io.emit('processing-progress', {
      runId,
      processedCount,
      totalUrls: urlCount,
      progressPercent,
      batchIndex: batchIndex + 1,
      totalBatches: batches.length,
      avgTimePerBatch: totalDuration / (batchIndex + 1),
      estimatedTimeRemaining: ((batches.length - batchIndex - 1) * (totalDuration / (batchIndex + 1))),
    });
    
    console.log(`[Socket.io] Batch ${batchIndex + 1} completed in ${Math.round(batchDuration/1000)}s. Progress: ${progressPercent}%`);
    
    // Add delay between batches to respect rate limits (except for the last batch)
    if (batchIndex < batches.length - 1) {
      console.log(`[Socket.io] Waiting ${PARALLEL_CONFIG.delayBetweenBatches}ms before next batch...`);
      await sleep(PARALLEL_CONFIG.delayBetweenBatches);
    }
  }

  console.log(`[Socket.io] Finished processing all batches for run ID: ${runId}`);
  
  // Stop the cleanup interval
  clearInterval(cleanupInterval);
  
  // Clean up any remaining stuck URLs for this run
  await cleanupStuckUrls(io, runId);
  
  // Mark run as completed in database with error handling
  try {
    await Promise.race([
      prisma.run.update({
        where: { id: runId },
        data: { status: 'COMPLETED' },
      }),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Completion update timeout')), 15000)
      )
    ]);
    console.log(`[Socket.io] Run ${runId} marked as COMPLETED in database`);
  } catch (completionError) {
    console.error(`[Socket.io] Failed to mark run ${runId} as completed in database:`, completionError);
    // Continue anyway - the processing is done
  }
  
  // Remove from cancelled runs if it was there
  cancelledRuns.delete(runId);
  
  io.emit('run-completed', { runId });
}

// Clean up stuck URLs that have been processing too long
async function cleanupStuckUrls(io, runId) {
  const maxStuckTime = 600000; // 10 minutes
  const now = Date.now();
  const stuckUrls = [];
  
  // Find URLs that have been processing for too long
  for (const [resultId, startTime] of processingUrls.entries()) {
    if (now - startTime > maxStuckTime) {
      stuckUrls.push(resultId);
    }
  }
  
  if (stuckUrls.length > 0) {
    console.log(`[Socket.io] Found ${stuckUrls.length} stuck URLs for run ${runId}, marking as FAILED`);
    
    // Get the URLs for logging with circuit breaker protection
    let stuckResults = [];
    if (shouldBypassDatabase()) {
      console.log(`[Socket.io] ⚠️ Database circuit breaker open, using minimal data for stuck URLs`);
      stuckResults = stuckUrls.map(id => ({ id, url: 'unknown' }));
    } else {
      try {
        stuckResults = await Promise.race([
          prisma.psiResult.findMany({
            where: { 
              id: { in: stuckUrls },
              runId: runId 
            },
            select: { id: true, url: true }
          }),
          new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Stuck URLs fetch timeout')), 5000)
          )
        ]);
      } catch (fetchError) {
        console.error(`[Socket.io] Failed to fetch stuck URLs data:`, fetchError);
        recordDatabaseFailure();
        // Use minimal data
        stuckResults = stuckUrls.map(id => ({ id, url: 'unknown' }));
      }
    }
    
    stuckResults.forEach(result => {
      console.log(`[Socket.io] ⏰ Marking stuck URL as FAILED: ${result.url}`);
      processingUrls.delete(result.id);
    });
    
    // Update all stuck URLs to FAILED status with timeout protection
    if (shouldBypassDatabase()) {
      console.log(`[Socket.io] ⚠️ Database circuit breaker open, emitting stuck URL updates without save`);
      stuckResults.forEach(result => {
        io.emit('result-updated', {
          id: result.id,
          url: result.url,
          status: 'FAILED',
          runId: runId,
          error: 'Stuck processing',
          bypassedDb: true
        });
      });
    } else {
      try {
        await Promise.race([
          prisma.psiResult.updateMany({
            where: { 
              id: { in: stuckUrls },
              runId: runId,
              status: 'PROCESSING'
            },
            data: { status: 'FAILED' },
          }),
          new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Bulk update timeout')), 10000)
          )
        ]);
        
        // Try to get updated results
        try {
          const updatedResults = await Promise.race([
            prisma.psiResult.findMany({
              where: { id: { in: stuckUrls } }
            }),
            new Promise((_, reject) => 
              setTimeout(() => reject(new Error('Fetch timeout')), 5000)
            )
          ]);
          
          updatedResults.forEach(result => {
            io.emit('result-updated', result);
          });
        } catch (fetchError) {
          console.error(`[Socket.io] Failed to fetch updated stuck URLs:`, fetchError);
          recordDatabaseFailure();
          
          // Emit updates anyway with basic data
          stuckResults.forEach(result => {
            io.emit('result-updated', {
              id: result.id,
              url: result.url,
              status: 'FAILED',
              runId: runId,
              error: 'Stuck processing - database save may have failed'
            });
          });
        }
      } catch (updateError) {
        console.error(`[Socket.io] Failed to update stuck URLs to FAILED:`, updateError);
        recordDatabaseFailure();
        
        // Emit updates anyway without database save
        stuckResults.forEach(result => {
          io.emit('result-updated', {
            id: result.id,
            url: result.url,
            status: 'FAILED',
            runId: runId,
            error: 'Stuck processing - database save failed'
          });
        });
        
        console.log(`[Socket.io] ❌ Emitted FAILED status for stuck URLs without database save`);
      }
    }
  }
}

// Handle run cancellation
async function handleRunCancellation(io, runId) {
  console.log(`[Socket.io] Handling cancellation for run ID: ${runId}`);
  
  if (shouldBypassDatabase()) {
    console.log(`[Socket.io] ⚠️ Database circuit breaker open, forcing cancellation without database updates for run ${runId}`);
    cancelledRuns.delete(runId);
    io.emit('run-cancelled', { runId });
    console.log(`[Socket.io] Forced cancellation completed for run ${runId} (circuit breaker)`);
    return;
  }
  
  try {
    // Update run status to STOPPED with timeout protection
    await Promise.race([
      prisma.run.update({
        where: { id: runId },
        data: { status: 'STOPPED' },
      }),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Update timeout')), 15000)
      )
    ]);
    
    // Update all pending and processing results to CANCELLED with timeout protection
    await Promise.race([
      prisma.psiResult.updateMany({
        where: { 
          runId: runId, 
          status: { in: ['PENDING', 'PROCESSING'] }
        },
        data: { status: 'CANCELLED' },
      }),
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Update timeout')), 20000)
      )
    ]);
    
    // Remove from cancelled runs set
    cancelledRuns.delete(runId);
    
    // Emit cancellation event
    io.emit('run-cancelled', { runId });
    
    console.log(`[Socket.io] Run ${runId} successfully cancelled`);
  } catch (error) {
    console.error(`[Socket.io] Error cancelling run ${runId}:`, error);
    recordDatabaseFailure();
    
    // Handle database corruption/conversion errors
    if (error.code === 'GenericFailure' || error.message.includes('rust') || error.message.includes('napi') || error.message.includes('timeout')) {
      console.error(`[Socket.io] Database error during cancellation for run ${runId}. Forcing cancellation...`);
      
      // Force cancellation without database updates
      cancelledRuns.delete(runId);
      io.emit('run-cancelled', { runId });
      
      console.log(`[Socket.io] Forced cancellation completed for run ${runId}`);
    }
  }
}

// Create batches from array
function createBatches(array, batchSize) {
  const batches = [];
  for (let i = 0; i < array.length; i += batchSize) {
    batches.push(array.slice(i, i + batchSize));
  }
  return batches;
}

// Process a batch with controlled concurrency
async function processBatchWithConcurrency(io, batch, maxConcurrency, runId) {
  const semaphore = new Semaphore(maxConcurrency);
  
  const promises = batch.map(result => 
    semaphore.acquire().then(async (release) => {
      try {
        // Check if run has been cancelled before processing
        if (cancelledRuns.has(runId)) {
          return;
        }
        await processUrlWithRetry(io, result, runId);
      } finally {
        release();
      }
    })
  );

  await Promise.all(promises);
}

// Process a single URL with retry logic and overall timeout
async function processUrlWithRetry(io, result, runId) {
  const maxProcessingTime = 300000; // 5 minutes absolute maximum per URL
  const startTime = Date.now();
  let lastError;
  
  // Wrap the entire processing in a timeout
  const processWithTimeout = async () => {
    for (let attempt = 1; attempt <= PARALLEL_CONFIG.retryAttempts; attempt++) {
      // Check if run has been cancelled before each attempt
      if (cancelledRuns.has(runId)) {
        console.log(`[Socket.io] Run ${runId} cancelled. Skipping ${result.url}`);
        return;
      }
      
      // Check if we've exceeded the maximum processing time
      if (Date.now() - startTime > maxProcessingTime) {
        throw new Error(`Processing timeout: URL ${result.url} exceeded maximum processing time of ${maxProcessingTime/1000} seconds`);
      }
      
      try {
        // Update status to PROCESSING and notify frontend (only on first attempt)
        if (attempt === 1) {
          processingUrls.set(result.id, Date.now()); // Track when processing started
          
          if (shouldBypassDatabase()) {
            console.log(`[Socket.io] ⚠️ Database circuit breaker open, emitting PROCESSING status without save for ${result.url}`);
            io.emit('result-updated', {
              id: result.id,
              url: result.url,
              status: 'PROCESSING',
              runId: result.runId,
              bypassedDb: true
            });
          } else {
            try {
              let updatedResult = await Promise.race([
                prisma.psiResult.update({
                  where: { id: result.id },
                  data: { status: 'PROCESSING' },
                }),
                new Promise((_, reject) => 
                  setTimeout(() => reject(new Error('DB update timeout')), 5000)
                )
              ]);
              io.emit('result-updated', updatedResult);
            } catch (dbError) {
              console.error(`[Socket.io] Failed to update status to PROCESSING for ${result.url}:`, dbError);
              recordDatabaseFailure();
              
              // Emit update anyway
              io.emit('result-updated', {
                id: result.id,
                url: result.url,
                status: 'PROCESSING',
                runId: result.runId,
                error: 'Database update failed'
              });
              // Continue processing even if status update fails
            }
          }
        }

        // Fetch data from PSI API with additional timeout protection
        const psiData = await Promise.race([
          fetchPsiApi(result.url),
          new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Processing timeout')), maxProcessingTime - (Date.now() - startTime))
          )
        ]);

        // Update result with data and COMPLETED status
        if (shouldBypassDatabase()) {
          console.log(`[Socket.io] ⚠️ Database circuit breaker open, emitting update without save for ${result.url}`);
          io.emit('result-updated', {
            id: result.id,
            url: result.url,
            status: 'COMPLETED',
            ...psiData,
            runId: result.runId,
            bypassedDb: true
          });
          processingUrls.delete(result.id);
          console.log(`[Socket.io] ✅ Successfully processed ${result.url} (attempt ${attempt}) in ${Date.now() - startTime}ms (bypassed DB)`);
          return;
        }
        
        try {
          const updatedResult = await Promise.race([
            prisma.psiResult.update({
              where: { id: result.id },
              data: {
                ...psiData,
                status: 'COMPLETED',
              },
            }),
            new Promise((_, reject) => 
              setTimeout(() => reject(new Error('DB update timeout')), 10000)
            )
          ]);
          
          // Notify frontend with final result
          io.emit('result-updated', updatedResult);
          console.log(`[Socket.io] ✅ Successfully processed ${result.url} (attempt ${attempt}) in ${Date.now() - startTime}ms`);
          processingUrls.delete(result.id); // Remove from tracking
          return; // Success, exit retry loop
        } catch (dbError) {
          console.error(`[Socket.io] Failed to save completed result for ${result.url}:`, dbError);
          recordDatabaseFailure();
          
          // If database fails but PSI succeeded, still count as success and continue
          processingUrls.delete(result.id);
          
          // Try to emit update anyway with the PSI data we got
          io.emit('result-updated', {
            id: result.id,
            url: result.url,
            status: 'COMPLETED',
            ...psiData,
            runId: result.runId,
            error: 'Database save failed but processing successful'
          });
          
          console.log(`[Socket.io] ✅ PSI completed for ${result.url} but database save failed - continuing`);
          return;
        }

      } catch (error) {
        lastError = error;
        console.error(`[Socket.io] ❌ Failed to process ${result.url} (attempt ${attempt}/${PARALLEL_CONFIG.retryAttempts}):`, error.message);
        
        // If this isn't the last attempt and we haven't timed out, wait before retrying
        if (attempt < PARALLEL_CONFIG.retryAttempts && Date.now() - startTime < maxProcessingTime - PARALLEL_CONFIG.retryDelay) {
          console.log(`[Socket.io] Retrying ${result.url} in ${PARALLEL_CONFIG.retryDelay}ms...`);
          await sleep(PARALLEL_CONFIG.retryDelay);
        } else if (Date.now() - startTime >= maxProcessingTime) {
          // Break out of retry loop if we're approaching timeout
          break;
        }
      }
    }

    // All retries failed or timed out, mark as FAILED
    const processingTime = Date.now() - startTime;
    console.error(`[Socket.io] ❌ All retry attempts failed for ${result.url} after ${processingTime}ms. Final error:`, lastError?.message || 'Unknown error');
    processingUrls.delete(result.id); // Remove from tracking first
    
    if (shouldBypassDatabase()) {
      console.log(`[Socket.io] ⚠️ Database circuit breaker open, emitting FAILED status without save for ${result.url}`);
      io.emit('result-updated', {
        id: result.id,
        url: result.url,
        status: 'FAILED',
        runId: result.runId,
        error: 'All retries failed',
        bypassedDb: true
      });
    } else {
      try {
        // Try to update database with timeout protection
        const updatedResult = await Promise.race([
          prisma.psiResult.update({
            where: { id: result.id },
            data: { status: 'FAILED' },
          }),
          new Promise((_, reject) => 
            setTimeout(() => reject(new Error('FAILED status update timeout')), 3000)
          )
        ]);
        io.emit('result-updated', updatedResult);
      } catch (failedUpdateError) {
        console.error(`[Socket.io] Failed to update FAILED status for ${result.url}:`, failedUpdateError);
        recordDatabaseFailure();
        
        // Emit update anyway without database save
        io.emit('result-updated', {
          id: result.id,
          url: result.url,
          status: 'FAILED',
          runId: result.runId,
          error: 'All retries failed - database save failed'
        });
        
        console.log(`[Socket.io] ❌ Emitted FAILED status for ${result.url} without database save`);
      }
    }
  };

  try {
    await processWithTimeout();
  } catch (timeoutError) {
    // Handle absolute timeout
    console.error(`[Socket.io] ⏰ URL processing timed out for ${result.url}:`, timeoutError.message);
    processingUrls.delete(result.id); // Remove from tracking first
    
    if (shouldBypassDatabase()) {
      console.log(`[Socket.io] ⚠️ Database circuit breaker open, emitting timeout FAILED status without save for ${result.url}`);
      io.emit('result-updated', {
        id: result.id,
        url: result.url,
        status: 'FAILED',
        runId: result.runId,
        error: 'Processing timeout',
        bypassedDb: true
      });
    } else {
      try {
        // Try to update database with timeout protection
        const updatedResult = await Promise.race([
          prisma.psiResult.update({
            where: { id: result.id },
            data: { status: 'FAILED' },
          }),
          new Promise((_, reject) => 
            setTimeout(() => reject(new Error('FAILED status update timeout')), 3000)
          )
        ]);
        io.emit('result-updated', updatedResult);
      } catch (failedUpdateError) {
        console.error(`[Socket.io] Failed to update FAILED status for ${result.url}:`, failedUpdateError);
        recordDatabaseFailure();
        
        // Emit update anyway without database save
        io.emit('result-updated', {
          id: result.id,
          url: result.url,
          status: 'FAILED',
          runId: result.runId,
          error: 'Processing timeout - database save failed'
        });
        
        console.log(`[Socket.io] ❌ Emitted FAILED status for ${result.url} without database save`);
      }
    }
  }
}

// Simple semaphore implementation for controlling concurrency
class Semaphore {
  constructor(maxConcurrency) {
    this.maxConcurrency = maxConcurrency;
    this.currentConcurrency = 0;
    this.queue = [];
  }

  async acquire() {
    return new Promise((resolve) => {
      if (this.currentConcurrency < this.maxConcurrency) {
        this.currentConcurrency++;
        resolve(() => this.release());
      } else {
        this.queue.push(resolve);
      }
    });
  }

  release() {
    this.currentConcurrency--;
    if (this.queue.length > 0) {
      this.currentConcurrency++;
      const resolve = this.queue.shift();
      resolve(() => this.release());
    }
  }
}

// Utility function for delays
function sleep(ms) {
  return new Promise(resolve => setTimeout(resolve, ms));
}

const SocketHandler = (req, res) => {
  if (res.socket.server.io) {
    console.log('Socket is already running');
  } else {
    console.log('Socket is initializing');
    const io = new Server(res.socket.server, {
      cors: {
        origin: "*",
        methods: ["GET", "POST"]
      }
    });
    res.socket.server.io = io;

    io.on('connection', socket => {
      console.log('[Socket.io] New client connected');
      
      socket.on('start-psi-run', (runId) => {
        console.log(`[Socket.io] Starting parallel PSI run for ID: ${runId}`);
        // We call the processing function but don't wait for it to finish
        processPsiRun(io, runId);
      });
      
      socket.on('stop-psi-run', async (runId) => {
        console.log(`[Socket.io] Received stop request for run ID: ${runId}`);
        
        try {
          // Check if run exists and is not already stopped/completed
          // Use timeout protection for large datasets
          const run = await Promise.race([
            prisma.run.findUnique({
              where: { id: runId },
              // Don't include results to avoid timeout - just get basic run info
              select: {
                id: true,
                status: true,
                createdAt: true,
              }
            }),
            new Promise((_, reject) => 
              setTimeout(() => reject(new Error('Database query timeout')), 10000)
            )
          ]);
          
          if (!run) {
            console.log(`[Socket.io] Run ${runId} not found`);
            return;
          }
          
          if (run.status === 'STOPPED' || run.status === 'COMPLETED') {
            console.log(`[Socket.io] Run ${runId} is already ${run.status}`);
            return;
          }
          
          // Add to cancelled runs set
          cancelledRuns.add(runId);
          
          // Immediately handle cancellation
          await handleRunCancellation(io, runId);
          
          console.log(`[Socket.io] Stop request processed for run ID: ${runId}`);
        } catch (error) {
          console.error(`[Socket.io] Error processing stop request for run ${runId}:`, error);
          
          // Handle specific database errors
          if (error.code === 'GenericFailure' || error.message.includes('rust') || error.message.includes('napi')) {
            console.error(`[Socket.io] Database corruption detected for run ${runId}. Attempting recovery...`);
            
            // Try to force stop the run without database queries
            try {
              cancelledRuns.add(runId);
              
              // Emit cancellation event even if database fails
              io.emit('run-cancelled', { runId });
              
              console.log(`[Socket.io] Forced cancellation for run ${runId} due to database issues`);
            } catch (forceError) {
              console.error(`[Socket.io] Failed to force cancel run ${runId}:`, forceError);
            }
          }
        }
      });
      
      socket.on('disconnect', () => {
        console.log('[Socket.io] Client disconnected');
      });
    });
  }
  res.end();
};

export default SocketHandler; 