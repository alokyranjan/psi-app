'use client';

import React, { useMemo, memo } from 'react';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { TrendingUp, Activity, Zap, Clock, Globe } from 'lucide-react';

function getVitalCategory(value, vital) {
  switch (vital) {
    case 'largestContentfulPaint':
      return value <= 2500 ? 'Good' : value <= 4000 ? 'Needs Improvement' : 'Poor';
    case 'cumulativeLayoutShift':
      return value <= 0.1 ? 'Good' : value <= 0.25 ? 'Needs Improvement' : 'Poor';
    case 'totalBlockingTime':
      return value <= 200 ? 'Good' : value <= 600 ? 'Needs Improvement' : 'Poor';
    default:
      return 'Unknown';
  }
}



function AggregationResults({ results, totalCount, completedCount, isPartialData, isLoading, error }) {
  const completedResults = useMemo(() => {
    // If results is an array of performance data (from aggregation API), use it directly
    if (results && results.length > 0 && results[0].performanceScore !== undefined) {
      return results;
    }
    // Otherwise filter by status (legacy behavior for result objects)
    return results.filter(r => r.status === 'COMPLETED' && r.performanceScore != null);
  }, [results]);

  const aggregation = useMemo(() => {
    // Use provided completedCount if available, otherwise use actual results length
    const effectiveCompletedCount = completedCount !== undefined ? completedCount : completedResults.length;
    
    if (effectiveCompletedCount === 0) {
      return null;
    }

    const total = effectiveCompletedCount;
    const totalSites = totalCount || results.length; // Use provided total or fallback to results length
    
    const sum = (key) => completedResults.reduce((acc, r) => acc + (r[key] || 0), 0);
    
    const average = (key) => sum(key) / total;
    
    const distribution = (vital) => {
        const counts = { Good: 0, 'Needs Improvement': 0, Poor: 0 };
        for (const result of completedResults) {
            const category = getVitalCategory(result[vital], vital);
            counts[category]++;
        }
        return [
            { name: 'Good', count: counts.Good, fill: '#22c55e' },
            { name: 'Needs Improvement', count: counts['Needs Improvement'], fill: '#f59e0b' },
            { name: 'Poor', count: counts.Poor, fill: '#ef4444' },
        ];
    };

    return {
      total,
      totalSites,
      avgPerformance: average('performanceScore'),
      avgSpeedIndex: average('speedIndex') / 1000, // Convert from ms to seconds
      distributions: {
        lcp: distribution('largestContentfulPaint'),
        cls: distribution('cumulativeLayoutShift'),
        tbt: distribution('totalBlockingTime'),
      }
    };
  }, [completedResults, results, totalCount, completedCount]);

  if (isLoading) {
    return (
      <Card className="w-full">
        <CardHeader className="pb-4">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-gradient-to-br from-emerald-500 to-blue-500 rounded-lg flex items-center justify-center shadow-sm flex-shrink-0">
              <TrendingUp className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <CardTitle className="text-xl font-bold">Analysis Summary</CardTitle>
              <p className="text-sm text-muted-foreground">Loading comprehensive insights...</p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="flex justify-center items-center py-12">
            <div className="w-8 h-8 border-2 border-blue-500 border-t-transparent rounded-full animate-spin"></div>
          </div>
        </CardContent>
      </Card>
    );
  }

  if (!aggregation) {
    return (
      <Card className="w-full">
        <CardHeader className="pb-4">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-gradient-to-br from-emerald-500 to-blue-500 rounded-lg flex items-center justify-center shadow-sm flex-shrink-0">
              <TrendingUp className="w-5 h-5 text-white" />
            </div>
            <div className="min-w-0 flex-1">
              <CardTitle className="text-xl font-bold">Analysis Summary</CardTitle>
              <p className="text-sm text-muted-foreground">
                {error || 'No completed analysis data available yet'}
              </p>
            </div>
          </div>
        </CardHeader>
        <CardContent className="space-y-6">
          <div className="text-center py-8 text-muted-foreground">
            <Globe className="w-12 h-12 mx-auto mb-4 opacity-50" />
            <p>{error || 'Complete some site analyses to see summary metrics.'}</p>
            {totalCount > 0 && completedCount === 0 && (
              <div className="mt-4 p-4 bg-blue-50 dark:bg-blue-950/20 rounded-lg">
                <p className="text-sm text-blue-700 dark:text-blue-300">
                  <strong>Analysis in progress:</strong> {totalCount} sites are being analyzed. 
                  Results will appear here as they complete.
                </p>
              </div>
            )}
          </div>
        </CardContent>
      </Card>
    );
  }

  const Chart = memo(({ data, title, description }) => {
    const totalSites = data.reduce((sum, item) => sum + item.count, 0);
    
    return (
      <Card className="h-full">
        <CardHeader className="pb-4">
          <CardTitle className="text-base font-semibold flex items-center space-x-2">
            <Activity className="w-4 h-4 text-blue-500 flex-shrink-0" />
            <span className="truncate">{title}</span>
          </CardTitle>
          <p className="text-xs text-muted-foreground">{description}</p>
        </CardHeader>
        <CardContent className="pt-0 space-y-3">
          {data.map((item, index) => {
            const percentage = totalSites > 0 ? (item.count / totalSites) * 100 : 0;
            return (
              <div key={item.name} className="space-y-1">
                <div className="flex items-center justify-between text-sm">
                  <span className="font-medium">{item.name}</span>
                  <span className="text-muted-foreground">
                    {item.count} ({percentage.toFixed(0)}%)
                  </span>
                </div>
                <div className="w-full bg-muted rounded-full h-2">
                  <div
                    className="h-2 rounded-full"
                    style={{
                      width: `${percentage}%`,
                      backgroundColor: item.fill
                    }}
                  />
                </div>
              </div>
            );
          })}
          {totalSites === 0 && (
            <div className="text-center py-4 text-muted-foreground text-sm">
              No data available
            </div>
          )}
              </CardContent>
    </Card>
  );
});

const MetricCard = memo(({ title, value, unit, icon: Icon, description }) => (
    <Card className="h-full border-0 bg-gradient-to-br from-card to-muted/30">
      <CardContent className="p-6">
        <div className="space-y-4">
          <div className="flex items-center space-x-3">
            <div className="w-10 h-10 bg-blue-500/15 rounded-xl flex items-center justify-center flex-shrink-0">
              <Icon className="w-5 h-5 text-blue-600" />
            </div>
            <p className="text-sm font-semibold text-muted-foreground uppercase tracking-wider truncate">
              {title}
            </p>
          </div>
          <div className="space-y-2">
            <p className="text-3xl font-bold text-foreground">
              {value}
              <span className="text-lg text-muted-foreground ml-1">{unit}</span>
            </p>
            <p className="text-sm text-muted-foreground leading-relaxed">{description}</p>
          </div>
        </div>
      </CardContent>
    </Card>
  ));

  return (
    <Card className="w-full">
      <CardHeader className="pb-4">
        <div className="flex items-center space-x-3">
          <div className="w-10 h-10 bg-gradient-to-br from-emerald-500 to-blue-500 rounded-lg flex items-center justify-center shadow-sm flex-shrink-0">
            <TrendingUp className="w-5 h-5 text-white" />
          </div>
          <div className="min-w-0 flex-1">
            <CardTitle className="text-xl font-bold">Analysis Summary</CardTitle>
            <p className="text-sm text-muted-foreground">Comprehensive insights from your PageSpeed analysis</p>
          </div>
        </div>
      </CardHeader>
      <CardContent className="space-y-6">
        {/* Partial Data Warning */}
        {isPartialData && (
          <div className="bg-orange-50 dark:bg-orange-950/20 border border-orange-200 dark:border-orange-800 rounded-lg p-4">
            <div className="flex items-center space-x-2">
              <div className="w-2 h-2 bg-orange-500 rounded-full"></div>
              <p className="text-sm text-orange-700 dark:text-orange-300">
                <strong>Note:</strong> Performance metrics calculated from completed sites visible on current page only. 
                Total site count reflects the entire run.
              </p>
            </div>
          </div>
        )}
        
        {/* Key Metrics Grid */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <MetricCard
            title="Sites Analyzed"
            value={aggregation.totalSites}
            unit="total"
            icon={Globe}
            description="Total websites in analysis"
          />
          <MetricCard
            title="Completed"
            value={aggregation.total}
            unit={`/${aggregation.totalSites}`}
            icon={TrendingUp}
            description="Successfully processed sites"
          />
          <MetricCard
            title="Avg Performance"
            value={Math.round(aggregation.avgPerformance)}
            unit="/100"
            icon={Zap}
            description="Overall site performance score"
          />
          <MetricCard
            title="Avg Speed Index"
            value={aggregation.avgSpeedIndex.toFixed(1)}
            unit="s"
            icon={Clock}
            description="Time to visual completion"
          />
        </div>

        {/* Core Web Vitals Distribution */}
        <div className="space-y-6">
          <div className="text-center">
            <h3 className="text-lg font-semibold">Core Web Vitals Distribution</h3>
            <p className="text-sm text-muted-foreground">Performance breakdown across key metrics</p>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            <Chart 
              data={aggregation.distributions.lcp} 
              title="Largest Contentful Paint" 
              description="Loading performance metric"
            />
            <Chart 
              data={aggregation.distributions.cls} 
              title="Cumulative Layout Shift" 
              description="Visual stability metric"
            />
            <Chart 
              data={aggregation.distributions.tbt} 
              title="Total Blocking Time" 
              description="Interactivity metric"
            />
          </div>
        </div>

        {/* Performance Summary */}
        <div className="bg-gradient-to-r from-blue-50 to-indigo-50 dark:from-blue-950/20 dark:to-indigo-950/20 rounded-lg p-4 border border-blue-200/50 dark:border-blue-800/30">
          <div className="flex items-start space-x-4">
            <div className="w-10 h-10 bg-blue-500 rounded-lg flex items-center justify-center shadow-sm flex-shrink-0">
              <TrendingUp className="w-5 h-5 text-white" />
            </div>
            <div className="flex-1 min-w-0">
              <h4 className="font-semibold text-base mb-2">Performance Insights</h4>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
                <div>
                  <p className="text-muted-foreground">
                    <span className="font-medium text-foreground">
                      {Math.round((aggregation.distributions.lcp.find(d => d.name === 'Good')?.count || 0) / aggregation.total * 100)}%
                    </span> of sites have good loading performance
                  </p>
                </div>
                <div>
                  <p className="text-muted-foreground">
                    <span className="font-medium text-foreground">
                      {Math.round((aggregation.distributions.cls.find(d => d.name === 'Good')?.count || 0) / aggregation.total * 100)}%
                    </span> maintain visual stability
                  </p>
                </div>
              </div>
            </div>
          </div>
        </div>
      </CardContent>
    </Card>
  );
}

export default memo(AggregationResults); 