'use client';

import { useState, useEffect, useCallback } from 'react';
import io from 'socket.io-client';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import Link from 'next/link';
import { History, Calendar, Globe, TrendingUp, Clock, ExternalLink, Loader2, CheckCircle, AlertCircle, Square } from 'lucide-react';

let socket;

// Simple debounce function
function debounce(func, wait) {
  let timeout;
  return function executedFunction(...args) {
    const later = () => {
      clearTimeout(timeout);
      func(...args);
    };
    clearTimeout(timeout);
    timeout = setTimeout(later, wait);
  };
}

export default function HistoryPage() {
  const [runs, setRuns] = useState([]);
  const [isConnected, setIsConnected] = useState(false);
  const [updateQueue, setUpdateQueue] = useState(new Map());
  const [stoppingRuns, setStoppingRuns] = useState(new Set());

  useEffect(() => {
    fetchRuns();
    initializeSocket();

    return () => {
      if (socket) {
        socket.disconnect();
      }
    };
  }, []); // Remove runs dependency to prevent re-initialization

  // Separate effect for periodic refresh
  useEffect(() => {
    const refreshInterval = setInterval(() => {
      const hasActiveRuns = runs.some(run => {
        const stats = getRunStats(run);
        return stats.status === 'In Progress';
      });
      
      if (hasActiveRuns) {
        fetchRuns();
      }
    }, 30000); // Refresh every 30 seconds if there are active runs

    return () => {
      clearInterval(refreshInterval);
    };
  }, [runs]); // This can depend on runs since it's just for the interval

  const initializeSocket = async () => {
    // Initialize the socket connection for real-time updates
    try {
      await fetch('/api/socket');
      socket = io();

      socket.on('connect', () => {
        console.log('[History] Connected to socket server');
        setIsConnected(true);
      });

      socket.on('connect_error', (err) => {
        console.error('[History] Socket connection error:', err.message);
        setIsConnected(false);
      });

      socket.on('disconnect', () => {
        console.log('[History] Disconnected from socket server');
        setIsConnected(false);
      });

      socket.on('result-updated', (updatedResult) => {
        // Reduced logging frequency
        if (Math.random() < 0.1) { // Only log 10% of result updates
          console.log('[History] Received result-updated event:', updatedResult);
        }
        updateRunResult(updatedResult);
      });

      socket.on('processing-started', ({ runId, totalUrls, estimate }) => {
        console.log(`[History] Processing started for run ${runId}`);
        updateRunStatus(runId, 'In Progress');
      });

      socket.on('processing-progress', (progressData) => {
        // Only log every 10th progress update
        if (progressData.progressPercent % 10 === 0) {
          console.log('[History] Processing progress:', progressData.progressPercent + '%');
        }
        updateRunProgress(progressData);
      });

      socket.on('run-completed', ({ runId }) => {
        console.log(`[History] Run ${runId} completed!`);
        updateRunStatus(runId, 'Completed');
      });

      socket.on('run-cancelled', ({ runId }) => {
        console.log(`[History] Run ${runId} was cancelled! Updating status to Stopped`);
        updateRunStatus(runId, 'Stopped');
        // Remove from stopping runs set
        setStoppingRuns(prev => {
          const newSet = new Set(prev);
          newSet.delete(runId);
          console.log(`[History] Removed run ${runId} from stopping runs set`);
          return newSet;
        });
      });
    } catch (error) {
      console.error('[History] Failed to initialize socket:', error);
    }
  };

  // Optimized update mechanism to prevent excessive re-renders
  const debouncedUpdateRuns = useCallback(
    debounce(() => {
      setRuns(prevRuns => {
        let hasChanges = false;
        const updatedRuns = prevRuns.map(run => {
          const runUpdates = updateQueue.get(run.id);
          if (!runUpdates || runUpdates.length === 0) {
            return run;
          }
          
          hasChanges = true;
          let updatedRun = { ...run };
          
          // Apply all queued updates for this run efficiently
          runUpdates.forEach(update => {
            if (update.type === 'result') {
              if (!updatedRun.results) updatedRun.results = [];
              const resultIndex = updatedRun.results.findIndex(r => r.id === update.data.id);
              if (resultIndex !== -1) {
                updatedRun.results[resultIndex] = update.data;
              } else {
                updatedRun.results.push(update.data);
              }
            } else if (update.type === 'progress') {
              updatedRun.progressData = update.data;
            } else if (update.type === 'status') {
              updatedRun.status = update.data;
            }
          });
          
          return updatedRun;
        });
        
        // Clear the update queue
        setUpdateQueue(new Map());
        
        // Only return new array if there were actual changes
        return hasChanges ? updatedRuns : prevRuns;
      });
    }, 250), // Reduced debounce time for better responsiveness
    [updateQueue]
  );

  const updateRunResult = (updatedResult) => {
    setUpdateQueue(prevQueue => {
      const newQueue = new Map(prevQueue);
      const runId = updatedResult.runId;
      
      if (!newQueue.has(runId)) {
        newQueue.set(runId, []);
      }
      
      newQueue.get(runId).push({
        type: 'result',
        data: updatedResult
      });
      
      return newQueue;
    });
    
    debouncedUpdateRuns();
  };

  const updateRunStatus = (runId, status) => {
    setUpdateQueue(prevQueue => {
      const newQueue = new Map(prevQueue);
      
      if (!newQueue.has(runId)) {
        newQueue.set(runId, []);
      }
      
      newQueue.get(runId).push({
        type: 'status',
        data: status
      });
      
      return newQueue;
    });
    
    debouncedUpdateRuns();
  };

  const updateRunProgress = (progressData) => {
    setUpdateQueue(prevQueue => {
      const newQueue = new Map(prevQueue);
      const runId = progressData.runId;
      
      if (!newQueue.has(runId)) {
        newQueue.set(runId, []);
      }
      
      newQueue.get(runId).push({
        type: 'progress',
        data: progressData
      });
      
      return newQueue;
    });
    
    debouncedUpdateRuns();
  };

  const handleStopRun = (runId) => {
    console.log(`[History] Attempting to stop run ${runId}`);
    if (socket && !stoppingRuns.has(runId)) {
      console.log(`[History] Socket connected, sending stop request for run ${runId}`);
      setStoppingRuns(prev => new Set(prev).add(runId));
      socket.emit('stop-psi-run', runId);
    } else {
      console.log(`[History] Cannot stop run ${runId} - socket:`, !!socket, 'already stopping:', stoppingRuns.has(runId));
    }
  };

  const fetchRuns = async () => {
    try {
      const response = await fetch('/api/runs');
      if (response.ok) {
        const data = await response.json();
        setRuns(data);
      }
    } catch (error) {
      console.error('Failed to fetch runs:', error);
    }
  };

  const formatDate = (dateString) => {
    return new Date(dateString).toLocaleDateString('en-US', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  };

  const getRunStats = (run) => {
    if (!run.results || run.results.length === 0) {
      return { 
        total: 0, 
        completed: 0, 
        failed: 0,
        processing: 0,
        pending: 0,
        cancelled: 0,
        finished: 0,
        completionRate: 0,
        status: 'Pending',
        progressData: null
      };
    }
    
    const total = run.results.length;
    const completed = run.results.filter(r => r.status === 'COMPLETED').length;
    const failed = run.results.filter(r => r.status === 'FAILED').length;
    const processing = run.results.filter(r => r.status === 'PROCESSING').length;
    const pending = run.results.filter(r => r.status === 'PENDING').length;
    const cancelled = run.results.filter(r => r.status === 'CANCELLED').length;
    const finished = completed + failed + cancelled;
    const completionRate = total > 0 ? Math.round((finished / total) * 100) : 0;
    
    let status = 'Pending';
    if (run.status === 'STOPPED') {
      status = 'Stopped';
    } else if (completionRate === 100) {
      if (cancelled > 0 && failed === 0) {
        status = 'Stopped';
      } else if (failed > 0) {
        status = 'Completed with Errors';
      } else {
        status = 'Completed';
      }
    } else if (processing > 0 || (completed + failed) > 0) {
      status = 'In Progress';
    }

    return { 
      total, 
      completed, 
      failed, 
      processing, 
      pending, 
      cancelled,
      finished, 
      completionRate, 
      status,
      progressData: run.progressData || null
    };
  };

  if (runs.length === 0) {
    return (
      <div className="w-full max-w-4xl mx-auto py-12 animate-fade-in">
        <Card className="modern-card text-center">
          <CardContent className="py-12">
            <div className="mx-auto w-16 h-16 bg-gradient-to-br from-gray-400 to-gray-600 rounded-2xl flex items-center justify-center mb-6 opacity-50">
              <History className="w-8 h-8 text-white" />
            </div>
            <h2 className="text-2xl font-bold text-muted-foreground mb-2">No Analysis History</h2>
            <p className="text-muted-foreground">
              You haven't run any PageSpeed analyses yet. 
              <Link href="/" className="text-blue-600 hover:text-blue-700 ml-1 font-medium">
                Start your first analysis
              </Link>
            </p>
          </CardContent>
        </Card>
      </div>
    );
  }

  return (
    <div className="w-full max-w-6xl space-y-8 animate-fade-in">
      {/* Header Section */}
      <Card className="modern-card border-0 bg-gradient-to-br from-purple-50 to-blue-100 dark:from-purple-950/30 dark:to-blue-950/30">
        <CardHeader className="text-center pb-6">
          <div className="mx-auto w-16 h-16 bg-gradient-to-br from-purple-500 to-blue-600 rounded-2xl flex items-center justify-center mb-4 shadow-lg">
            <History className="w-8 h-8 text-white" />
          </div>
          <CardTitle className="text-3xl font-bold bg-gradient-to-r from-purple-600 to-blue-600 bg-clip-text text-transparent">
            Analysis History
          </CardTitle>
          <p className="text-lg text-muted-foreground">
            Review your past PageSpeed Insights analyses and track performance trends
          </p>
          {isConnected && (
            <div className="flex items-center justify-center space-x-2 mt-4">
              <div className="w-2 h-2 bg-green-500 rounded-full animate-pulse"></div>
              <span className="text-sm text-green-600 dark:text-green-400">
                Real-time updates active
              </span>
            </div>
          )}
        </CardHeader>
      </Card>

      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
        <Card className="metric-card">
          <CardContent className="p-6">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-gradient-to-br from-green-500 to-emerald-500 rounded-xl flex items-center justify-center">
                <TrendingUp className="w-5 h-5 text-white" />
              </div>
              <div>
                <p className="text-2xl font-bold">{runs.length}</p>
                <p className="text-sm text-muted-foreground">Total Analyses</p>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="metric-card">
          <CardContent className="p-6">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-gradient-to-br from-blue-500 to-cyan-500 rounded-xl flex items-center justify-center">
                <Globe className="w-5 h-5 text-white" />
              </div>
              <div>
                <p className="text-2xl font-bold">
                  {runs.reduce((acc, run) => acc + (run.results?.length || 0), 0)}
                </p>
                <p className="text-sm text-muted-foreground">Sites Tested</p>
              </div>
            </div>
          </CardContent>
        </Card>
        
        <Card className="metric-card">
          <CardContent className="p-6">
            <div className="flex items-center space-x-3">
              <div className="w-10 h-10 bg-gradient-to-br from-purple-500 to-pink-500 rounded-xl flex items-center justify-center">
                <Clock className="w-5 h-5 text-white" />
              </div>
              <div>
                <p className="text-2xl font-bold">
                  {runs.length > 0 ? formatDate(runs[0].createdAt).split(',')[0] : '-'}
                </p>
                <p className="text-sm text-muted-foreground">Latest Analysis</p>
              </div>
            </div>
          </CardContent>
        </Card>
      </div>

      {/* Analysis History List */}
      <Card className="modern-card">
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <Calendar className="w-5 h-5 text-blue-500" />
            <span>Recent Analyses</span>
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="space-y-4">
            {runs.map((run, index) => {
              const stats = getRunStats(run);
              
              const getBadgeVariant = () => {
                if (stats.status === 'Completed') return 'success';
                if (stats.status === 'Completed with Errors') return 'destructive';
                if (stats.status === 'In Progress') return 'secondary';
                if (stats.status === 'Stopped') return 'secondary';
                return 'outline';
              };

              const getProgressBarColor = () => {
                if (stats.failed > 0) return "bg-gradient-to-r from-red-500 to-orange-500";
                return "bg-gradient-to-r from-blue-500 to-green-500";
              };

              return (
                <div key={run.id} className="relative">
                  <Link href={`/runs/${run.id}`}>
                    <div 
                      className="group p-6 rounded-xl border border-border/50 hover:border-blue-200 dark:hover:border-blue-800 bg-gradient-to-r from-background to-muted/20 hover:from-blue-50 hover:to-indigo-50 dark:hover:from-blue-950/20 dark:hover:to-indigo-950/20 transition-all duration-300 hover:shadow-lg cursor-pointer animate-slide-in"
                      style={{ animationDelay: `${index * 100}ms` }}
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-start space-x-4 flex-1">
                        <div className={`w-12 h-12 rounded-xl flex items-center justify-center shadow-md group-hover:scale-105 transition-transform duration-200 ${
                          stats.status === 'In Progress' 
                            ? 'bg-gradient-to-br from-blue-500 to-indigo-600' 
                            : stats.status === 'Completed'
                            ? 'bg-gradient-to-br from-green-500 to-emerald-600'
                            : stats.status === 'Completed with Errors'
                            ? 'bg-gradient-to-br from-orange-500 to-red-600'
                            : stats.status === 'Stopped'
                            ? 'bg-gradient-to-br from-gray-500 to-gray-600'
                            : 'bg-gradient-to-br from-gray-500 to-gray-600'
                        }`}>
                          {stats.status === 'In Progress' ? (
                            <Loader2 className="w-5 h-5 text-white animate-spin" />
                          ) : stats.status === 'Completed' ? (
                            <CheckCircle className="w-5 h-5 text-white" />
                          ) : stats.status === 'Completed with Errors' ? (
                            <AlertCircle className="w-5 h-5 text-white" />
                          ) : stats.status === 'Stopped' ? (
                            <Square className="w-5 h-5 text-white" />
                          ) : (
                            <span className="text-white font-bold">#{run.id}</span>
                          )}
                        </div>
                        
                        <div className="space-y-2 flex-1">
                          <div className="flex items-center justify-between">
                            <h3 className="font-semibold text-lg group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">
                              Analysis Run #{run.id}
                            </h3>
                            <ExternalLink className="w-4 h-4 text-muted-foreground group-hover:text-blue-500 transition-colors" />
                          </div>
                          
                          <div className="flex items-center space-x-4 text-sm text-muted-foreground">
                            <div className="flex items-center space-x-1">
                              <Calendar className="w-4 h-4" />
                              <span>{formatDate(run.createdAt)}</span>
                            </div>
                            <div className="flex items-center space-x-1">
                              <Globe className="w-4 h-4" />
                              <span>{stats.total} sites</span>
                            </div>
                            {stats.status === 'In Progress' && stats.progressData && (
                              <div className="flex items-center space-x-1 text-blue-600 dark:text-blue-400">
                                <Clock className="w-4 h-4" />
                                <span>
                                  Batch {stats.progressData.batchIndex || 1}/{stats.progressData.totalBatches || 1}
                                </span>
                              </div>
                            )}
                          </div>
                          
                          <div className="flex items-center justify-between">
                            <div className="flex items-center space-x-4">
                              <Badge 
                                variant={getBadgeVariant()}
                                className="status-badge"
                              >
                                {stats.status}
                              </Badge>
                              
                              {stats.status === 'In Progress' && (
                                <div className="flex items-center space-x-2 text-xs text-muted-foreground">
                                  <span>{stats.processing} processing</span>
                                  <span>•</span>
                                  <span>{stats.pending} pending</span>
                                </div>
                              )}
                            </div>
                            
                            <div className="flex items-center space-x-2">
                              <div className="w-24 h-2 bg-muted rounded-full overflow-hidden">
                                <div 
                                  className={`h-full transition-all duration-500 ${getProgressBarColor()}`}
                                  style={{ width: `${stats.completionRate}%` }}
                                ></div>
                              </div>
                              <span className="text-xs font-medium min-w-[35px]">{stats.completionRate}%</span>
                            </div>
                          </div>
                          
                          {stats.status === 'In Progress' && stats.progressData && (
                            <div className="mt-3 p-3 bg-blue-50 dark:bg-blue-950/20 rounded-lg border border-blue-200 dark:border-blue-800">
                              <div className="flex items-center justify-between text-sm">
                                <div className="flex items-center space-x-4">
                                  <span className="text-blue-700 dark:text-blue-300 font-medium">
                                    {stats.progressData.processedCount || stats.completed + stats.failed}/{stats.total} completed
                                  </span>
                                  {stats.progressData.estimatedTimeRemaining && (
                                    <span className="text-blue-600 dark:text-blue-400">
                                      ~{Math.ceil(stats.progressData.estimatedTimeRemaining / 60000)}min remaining
                                    </span>
                                  )}
                                </div>
                                <div className="flex items-center space-x-2">
                                  <div className="w-2 h-2 bg-blue-500 rounded-full animate-pulse"></div>
                                  <span className="text-blue-600 dark:text-blue-400 text-xs">Live</span>
                                </div>
                              </div>
                            </div>
                          )}
                          
                          {stats.status === 'Completed with Errors' && (
                            <div className="mt-3 p-3 bg-orange-50 dark:bg-orange-950/20 rounded-lg border border-orange-200 dark:border-orange-800">
                              <div className="flex items-center justify-between text-sm">
                                <span className="text-orange-700 dark:text-orange-300">
                                  {stats.completed} successful, {stats.failed} failed
                                </span>
                                <span className="text-orange-600 dark:text-orange-400 text-xs">
                                  {Math.round((stats.completed / stats.total) * 100)}% success rate
                                </span>
                              </div>
                            </div>
                          )}
                          
                          {stats.status === 'Stopped' && (
                            <div className="mt-3 p-3 bg-gray-50 dark:bg-gray-950/20 rounded-lg border border-gray-200 dark:border-gray-800">
                              <div className="flex items-center justify-between text-sm">
                                <span className="text-gray-700 dark:text-gray-300">
                                  Analysis stopped - {stats.completed} completed, {stats.cancelled} cancelled
                                </span>
                                <span className="text-gray-600 dark:text-gray-400 text-xs">
                                  {Math.round((stats.completed / stats.total) * 100)}% completed
                                </span>
                              </div>
                            </div>
                          )}
                        </div>
                      </div>
                    </div>
                  </div>
                  </Link>
                  
                  {/* Stop Button - positioned absolutely for in-progress runs */}
                  {stats.status === 'In Progress' && (
                    <div className="absolute top-4 right-4 z-10">
                      <Button 
                        onClick={(e) => {
                          e.preventDefault();
                          e.stopPropagation();
                          handleStopRun(run.id);
                        }}
                        disabled={stoppingRuns.has(run.id)}
                        size="sm"
                        variant="destructive"
                        className="shadow-lg hover:shadow-red-500/25 transition-all duration-300 disabled:opacity-50"
                      >
                        {stoppingRuns.has(run.id) ? (
                          <>
                            <Loader2 className="w-4 h-4 mr-2 animate-spin" />
                            Stopping...
                          </>
                        ) : (
                          <>
                            <Square className="w-4 h-4 mr-2" />
                            Stop
                          </>
                        )}
                      </Button>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </CardContent>
      </Card>
    </div>
  );
} 