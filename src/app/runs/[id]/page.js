'use client';

import { useState, useEffect, useMemo } from 'react';
import { notFound, useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import io from 'socket.io-client';
import AggregationResults from '@/components/AggregationResults';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Badge } from '@/components/ui/badge';
import { Progress } from '@/components/ui/progress';
import { ArrowLeft, CheckCircle, XCircle, Clock, Loader2, FileText, BarChart3, Layout, Wifi, WifiOff } from 'lucide-react';

let socket;

async function getRun(id, page = 1, pageSize = 20) {
  const url = `${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/api/runs/${id}?includeResults=true&page=${page}&pageSize=${pageSize}`;
  
  try {
    const res = await fetch(url, { 
      cache: 'no-store',
      // Add timeout for large datasets
      signal: AbortSignal.timeout(45000) // 45 second timeout
    });
    
    if (!res.ok) {
      if (res.status === 404) notFound();
      throw new Error(`Failed to fetch run: ${res.status}`);
    }
    
    const data = await res.json();
    
    // Handle timeout errors gracefully
    if (data.error && data.error.includes('timeout')) {
      console.warn('Run data partially available due to large dataset');
    }
    
    return data;
  } catch (error) {
    if (error.name === 'TimeoutError') {
      // Try to get basic run info without results
      try {
        const basicRes = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/api/runs/${id}?includeResults=false`);
        if (basicRes.ok) {
          const basicData = await basicRes.json();
          return {
            ...basicData,
            results: [],
            error: 'Results temporarily unavailable due to large dataset size. Please use the refresh button.',
            pagination: null
          };
        }
      } catch (basicError) {
        console.error('Failed to get basic run info:', basicError);
      }
    }
    throw error;
  }
}

export default function RunDetailsPage() {
  const params = useParams();
  const router = useRouter();
  const [run, setRun] = useState(null);
  const [loading, setLoading] = useState(true);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize] = useState(20); // Fixed page size for now
  const [isLiveRun, setIsLiveRun] = useState(false);
  const [connectionStatus, setConnectionStatus] = useState('disconnected');
  const [aggregationData, setAggregationData] = useState(null);
  const [aggregationLoading, setAggregationLoading] = useState(true);
  const [thirdPartyLoading, setThirdPartyLoading] = useState(false);
  const [clsAnalysisLoading, setClsAnalysisLoading] = useState(false);

  useEffect(() => {
    if (!params.id) return;
    
    const fetchRun = async () => {
      try {
        const runData = await getRun(params.id, currentPage, pageSize);
        setRun(runData);
        
        // Debug: Log current statuses
        if (runData.results) {
          const statusCounts = runData.results.reduce((acc, r) => {
            acc[r.status] = (acc[r.status] || 0) + 1;
            return acc;
          }, {});
          console.log(`[Run ${params.id} Page ${currentPage}] Status counts:`, statusCounts);
        }
        
        // Check if this is a live run (has PROCESSING or PENDING results)
        const hasActiveResults = runData.results?.some(r => 
          r.status === 'PROCESSING' || r.status === 'PENDING'
        );
        setIsLiveRun(hasActiveResults);
        console.log(`[Run ${params.id}] Live run detected: ${hasActiveResults}`);
        
      } catch (error) {
        console.error("Failed to fetch run:", error);
        // Set a basic error state
        setRun({
          id: params.id,
          error: 'Failed to load run data. This may be due to a large dataset causing database timeouts.',
          results: []
        });
      } finally {
        setLoading(false);
      }
    };
    fetchRun();
  }, [params.id, currentPage, pageSize]);

  // Fetch aggregation data separately
  useEffect(() => {
    if (!params.id) return;
    
    const fetchAggregationData = async () => {
      try {
        const response = await fetch(`/api/runs/${params.id}/aggregation`);
        if (response.ok) {
          const data = await response.json();
          setAggregationData(data);
        } else {
          console.warn('Failed to fetch aggregation data:', response.status);
        }
      } catch (error) {
        console.error('Error fetching aggregation data:', error);
      } finally {
        setAggregationLoading(false);
      }
    };
    
    fetchAggregationData();
  }, [params.id]);

  // WebSocket connection for live runs
  useEffect(() => {
    if (!isLiveRun || !params.id) return;

    const initializeSocket = async () => {
      await fetch('/api/socket');
      
      socket = io({
        reconnection: true,
        reconnectionDelay: 1000,
        reconnectionDelayMax: 5000,
        maxReconnectionAttempts: 10
      });

      socket.on('connect', () => {
        console.log('Connected to socket server for live updates');
        setConnectionStatus('connected');
      });

      socket.on('disconnect', () => {
        console.log('Disconnected from socket server');
        setConnectionStatus('disconnected');
      });

      socket.on('result-updated', (updatedResult) => {
        // Only update if this result belongs to our run
        if (updatedResult.runId === parseInt(params.id)) {
          console.log(`[Live Run ${params.id}] Status update: ${updatedResult.url} -> ${updatedResult.status}`);
          
          setRun(prevRun => {
            if (!prevRun) return prevRun;
            
            const updatedResults = prevRun.results.map(result =>
              result.id === updatedResult.id ? updatedResult : result
            );
            
            return {
              ...prevRun,
              results: updatedResults
            };
          });

          // If a result just completed, refresh aggregation data
          if (updatedResult.status === 'COMPLETED') {
            setTimeout(async () => {
              try {
                const response = await fetch(`/api/runs/${params.id}/aggregation`);
                if (response.ok) {
                  const data = await response.json();
                  setAggregationData(data);
                }
              } catch (error) {
                console.error('Failed to refresh aggregation data:', error);
              }
            }, 1000); // Small delay to ensure database is updated
          }
        }
      });

      socket.on('run-completed', ({ runId }) => {
        if (runId === parseInt(params.id)) {
          console.log(`Run ${runId} completed!`);
          setIsLiveRun(false);
        }
      });
    };

    initializeSocket();

    return () => {
      if (socket) {
        socket.disconnect();
      }
    };
  }, [isLiveRun, params.id]);

  const getBadgeVariant = (status) => {
    switch (status) {
      case 'COMPLETED': return 'success';
      case 'PROCESSING': return 'secondary';
      case 'PENDING': return 'outline';
      case 'FAILED': return 'destructive';
      default: return 'default';
    }
  };

  const getStatusIcon = (status) => {
    switch (status) {
      case 'COMPLETED': return <CheckCircle className="w-4 h-4 text-green-500" />;
      case 'PROCESSING': return <Loader2 className="w-4 h-4 text-blue-500 animate-spin" />;
      case 'PENDING': return <Clock className="w-4 h-4 text-yellow-500" />;
      case 'FAILED': return <XCircle className="w-4 h-4 text-red-500" />;
      default: return <Clock className="w-4 h-4 text-gray-500" />;
    }
  };

  const getPerformanceColor = (score) => {
    if (score >= 90) return 'text-green-600 dark:text-green-400';
    if (score >= 50) return 'text-yellow-600 dark:text-yellow-400';
    return 'text-red-600 dark:text-red-400';
  };

  const handleThirdPartyAnalysis = () => {
    setThirdPartyLoading(true);
    router.push(`/runs/${run.id}/third-party-analysis`);
  };

  const handleClsAnalysis = () => {
    setClsAnalysisLoading(true);
    router.push(`/runs/${run.id}/cls-analysis`);
  };

  // Results are already paginated and sorted from the server with proper status priority
  const displayResults = run?.results || [];
  const totalPages = run?.pagination?.totalPages || 1;

  if (loading) {
    return (
      <div className="w-full max-w-4xl mx-auto py-12 animate-fade-in">
        <Card className="modern-card text-center">
          <CardContent className="py-12">
            <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-muted-foreground">Loading run details...</p>
          </CardContent>
        </Card>
      </div>
    );
  }

  if (!run) {
    return notFound();
  }

  return (
    <div className="w-full max-w-6xl space-y-8">
      <Card className="modern-card border-0 bg-gradient-to-br from-blue-50 to-indigo-100 dark:from-blue-950/30 dark:to-indigo-950/30">
        <CardContent className="p-6">
          <div className="flex items-center justify-between mb-4">
            <Link 
              href="/history" 
              className="inline-flex items-center space-x-2 text-sm text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300 transition-colors"
            >
              <ArrowLeft className="w-4 h-4" />
              <span>Back to History</span>
            </Link>
            
            <div className="flex items-center space-x-3">
              <button 
                onClick={handleThirdPartyAnalysis}
                disabled={thirdPartyLoading}
                className="inline-flex items-center space-x-2 px-4 py-2 bg-gradient-to-r from-purple-500 to-indigo-600 text-white rounded-lg hover:from-purple-600 hover:to-indigo-700 transition-all duration-200 shadow-lg hover:shadow-xl transform hover:scale-105 disabled:opacity-70 disabled:cursor-not-allowed disabled:transform-none"
              >
                {thirdPartyLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <BarChart3 className="w-4 h-4" />
                )}
                <span>{thirdPartyLoading ? 'Loading...' : 'Third-Party Analysis'}</span>
              </button>
              
              <button 
                onClick={handleClsAnalysis}
                disabled={clsAnalysisLoading}
                className="inline-flex items-center space-x-2 px-4 py-2 bg-gradient-to-r from-orange-500 to-red-600 text-white rounded-lg hover:from-orange-600 hover:to-red-700 transition-all duration-200 shadow-lg hover:shadow-xl transform hover:scale-105 disabled:opacity-70 disabled:cursor-not-allowed disabled:transform-none"
              >
                {clsAnalysisLoading ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Layout className="w-4 h-4" />
                )}
                <span>{clsAnalysisLoading ? 'Loading...' : 'CLS Analysis'}</span>
              </button>
            </div>
          </div>
          
          <div className="flex items-start space-x-4">
            <div className="w-12 h-12 bg-gradient-to-br from-blue-500 to-indigo-600 rounded-xl flex items-center justify-center shadow-lg">
              <FileText className="w-6 h-6 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <h1 className="text-2xl font-bold text-foreground mb-2">
                Analysis Results for Run #{run.id}
                {isLiveRun && (
                  <Badge variant="secondary" className="ml-3">
                    <div className="flex items-center space-x-1">
                      <div className={`w-2 h-2 rounded-full ${
                        connectionStatus === 'connected' ? 'bg-green-500' : 'bg-yellow-500'
                      }`}></div>
                      <span>Live</span>
                    </div>
                  </Badge>
                )}
              </h1>
              <div className="flex items-center space-x-4 text-sm text-muted-foreground">
                <div className="flex items-center space-x-1">
                  <Clock className="w-4 h-4" />
                  <span>{isLiveRun ? 'Started' : 'Completed'} on {new Date(run.createdAt).toLocaleString()}</span>
                </div>
                {isLiveRun && (
                  <div className="flex items-center space-x-1">
                    {connectionStatus === 'connected' ? (
                      <Wifi className="w-4 h-4 text-green-500" />
                    ) : (
                      <WifiOff className="w-4 h-4 text-yellow-500" />
                    )}
                    <span className="text-xs">
                      {connectionStatus === 'connected' ? 'Live updates active' : 'Connecting...'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Error Banner for Database Timeouts */}
      {run.error && (
        <Card className="border-yellow-200 bg-yellow-50 dark:border-yellow-800 dark:bg-yellow-950/20">
          <CardContent className="pt-6">
            <div className="flex items-center space-x-3">
              <Clock className="w-5 h-5 text-yellow-600" />
              <div>
                <h3 className="font-semibold text-yellow-800 dark:text-yellow-200">
                  Large Dataset Detected
                </h3>
                <p className="text-sm text-yellow-700 dark:text-yellow-300 mt-1">
                  {run.error}
                </p>
                <p className="text-xs text-yellow-600 dark:text-yellow-400 mt-2">
                  Try using the refresh button or consider viewing this data in smaller batches.
                </p>
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      <AggregationResults 
        results={aggregationData?.completedResults || []} 
        totalCount={aggregationData?.totalResults || run.pagination?.totalResults || run.results?.length || 0}
        completedCount={aggregationData?.completedCount || 0}
        isPartialData={false}
        isLoading={aggregationLoading}
        error={aggregationData?.error}
      />

      <Card className="modern-card">
        <CardHeader>
          <CardTitle className="flex items-center space-x-2">
            <div className="w-8 h-8 bg-gradient-to-br from-green-500 to-blue-500 rounded-lg flex items-center justify-center">
              <FileText className="w-4 h-4 text-white" />
            </div>
            <span>Individual Site Results</span>
          </CardTitle>
          <CardDescription>
            Click on any URL to drill down into its detailed performance audit.
          </CardDescription>
        </CardHeader>
        <CardContent>
          <div className="rounded-xl border border-border/50 overflow-hidden">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/30">
                  <TableHead className="font-semibold">Website URL</TableHead>
                  <TableHead className="font-semibold">Status</TableHead>
                  <TableHead className="text-right font-semibold">Performance Score</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {displayResults.map((result, index) => (
                  <TableRow 
                    key={result.id} 
                    className="table-row-modern group"
                  >
                    <TableCell className="font-medium">
                      <Link 
                        href={`/results/${result.id}`} 
                        className="flex items-center space-x-3 hover:text-blue-600 dark:hover:text-blue-400 transition-colors duration-200 group-hover:translate-x-1"
                      >
                        <div className="w-2 h-2 rounded-full bg-blue-500 opacity-0 group-hover:opacity-100 transition-opacity duration-200"></div>
                        <span className="truncate max-w-md">{result.url}</span>
                      </Link>
                    </TableCell>
                    <TableCell>
                      <div className="flex items-center space-x-2">
                        {getStatusIcon(result.status)}
                        <Badge 
                          variant={getBadgeVariant(result.status)}
                          className="status-badge"
                        >
                          {result.status}
                        </Badge>
                      </div>
                    </TableCell>
                    <TableCell className="text-right">
                      {result.status === 'COMPLETED' ? (
                        <div className="flex items-center justify-end space-x-3">
                          <span className={`text-lg font-bold ${getPerformanceColor(result.performanceScore)}`}>
                            {Math.round(result.performanceScore)}
                          </span>
                          <Progress 
                            value={result.performanceScore} 
                            className="w-20 h-2" 
                          />
                        </div>
                      ) : (
                        <span className="text-muted-foreground">—</span>
                      )}
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
          
          {/* Pagination Controls */}
          {totalPages > 1 && (
            <div className="flex items-center justify-between px-4 py-4 border-t">
              <div className="text-sm text-muted-foreground">
                {run.pagination ? (
                  <>Showing {(currentPage - 1) * pageSize + 1} to {Math.min(currentPage * pageSize, run.pagination.totalResults)} of {run.pagination.totalResults} results</>
                ) : (
                  <>Showing {displayResults.length} results</>
                )}
              </div>
              <div className="flex items-center space-x-2">
                <button
                  onClick={() => setCurrentPage(Math.max(1, currentPage - 1))}
                  disabled={currentPage <= 1}
                  className="px-3 py-1 text-sm border rounded hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Previous
                </button>
                <span className="text-sm text-muted-foreground">
                  Page {currentPage} of {totalPages}
                </span>
                <button
                  onClick={() => setCurrentPage(Math.min(totalPages, currentPage + 1))}
                  disabled={currentPage >= totalPages}
                  className="px-3 py-1 text-sm border rounded hover:bg-muted disabled:opacity-50 disabled:cursor-not-allowed"
                >
                  Next
                </button>
              </div>
            </div>
          )}
        </CardContent>
      </Card>
    </div>
  );
} 