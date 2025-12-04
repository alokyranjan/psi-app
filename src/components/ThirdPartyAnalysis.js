'use client';

import React, { useState, useMemo } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ChevronDown, ChevronRight, ExternalLink, ChevronLeft, ChevronRight as ChevronRightIcon } from 'lucide-react';
import { Button } from '@/components/ui/button';

// Helper function to normalize script URLs for grouping
function normalizeScriptUrl(url) {
  if (!url || url === '') {
    return {
      entity: 'Unknown Script',
      normalizedUrl: 'unknown-script',
      domain: 'unknown'
    };
  }

  try {
    const urlObj = new URL(url);
    const domain = urlObj.hostname;
    
    // Group Google Tag Manager scripts
    if (domain.includes('googletagmanager.com')) {
      return {
        entity: 'Google Tag Manager',
        normalizedUrl: 'googletagmanager.com/gtm.js',
        domain: 'googletagmanager.com'
      };
    }
    
    // Group Google Analytics (only actual Google Analytics domains)
    if (domain.includes('google-analytics.com') || domain.includes('googleanalytics.com') || 
        (domain.includes('google.com') && urlObj.pathname.includes('analytics'))) {
      return {
        entity: 'Google Analytics',
        normalizedUrl: `${domain}/analytics`,
        domain
      };
    }
    
    // Group Facebook/Meta scripts
    if (domain.includes('facebook.') || domain.includes('fbcdn.')) {
      return {
        entity: 'Facebook/Meta',
        normalizedUrl: `${domain}/facebook-tracking`,
        domain
      };
    }
    
    // Group CDN scripts by main domain
    if (domain.includes('cdn') || domain.includes('cloudflare') || domain.includes('amazonaws')) {
      const pathParts = urlObj.pathname.split('/').filter(Boolean);
      const scriptName = pathParts[pathParts.length - 1] || 'script';
      return {
        entity: `CDN Script (${domain})`,
        normalizedUrl: `${domain}/${scriptName}`,
        domain
      };
    }
    
    // Default grouping by domain
    return {
      entity: domain,
      normalizedUrl: `${domain}${urlObj.pathname}`,
      domain
    };
      } catch (e) {
    return {
      entity: `Invalid URL (${url})`,
      normalizedUrl: url,
      domain: 'unknown'
    };
  }
}

// Helper function to format numbers
function formatNumber(num, decimals = 1) {
  if (num === 0) return '0';
  if (num < 1) return num.toFixed(2);
  return num.toFixed(decimals);
}

// Helper function to format time in ms
function formatTime(ms) {
  if (ms < 1000) return `${formatNumber(ms)}ms`;
  return `${formatNumber(ms / 1000)}s`;
}

// Helper function to format file size
function formatBytes(bytes) {
  if (bytes === 0) return '0 B';
  const k = 1024;
  const sizes = ['B', 'KB', 'MB', 'GB'];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return `${formatNumber(bytes / Math.pow(k, i))} ${sizes[i]}`;
}

// Pagination component
function PaginationControls({ 
  currentPage, 
  totalPages, 
  pageSize, 
  totalItems, 
  onPageChange, 
  onPageSizeChange 
}) {
  const pageSizeOptions = [5, 10, 20, 50];
  
  return (
    <div className="flex items-center justify-between px-2 py-4">
      <div className="flex items-center space-x-2">
        <span className="text-sm text-muted-foreground">
          Showing {Math.min((currentPage - 1) * pageSize + 1, totalItems)} to{' '}
          {Math.min(currentPage * pageSize, totalItems)} of {totalItems} entries
        </span>
      </div>
      
      <div className="flex items-center space-x-2">
        <div className="flex items-center space-x-2">
          <span className="text-sm text-muted-foreground">Show:</span>
          <select 
            value={pageSize} 
            onChange={(e) => onPageSizeChange(Number(e.target.value))}
            className="text-sm border rounded px-2 py-1 bg-background"
          >
            {pageSizeOptions.map(size => (
              <option key={size} value={size}>{size}</option>
            ))}
          </select>
        </div>
        
        <div className="flex items-center space-x-1">
          <Button
            variant="outline"
            size="sm"
            onClick={() => onPageChange(currentPage - 1)}
            disabled={currentPage <= 1}
          >
            <ChevronLeft className="h-4 w-4" />
          </Button>
          
          <span className="text-sm text-muted-foreground px-2">
            Page {currentPage} of {totalPages}
          </span>
          
          <Button
            variant="outline"
            size="sm"
            onClick={() => onPageChange(currentPage + 1)}
            disabled={currentPage >= totalPages}
          >
            <ChevronRightIcon className="h-4 w-4" />
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function ThirdPartyAnalysis({ results }) {
  const [expandedEntities, setExpandedEntities] = useState(new Set());
  const [expandedScripts, setExpandedScripts] = useState(new Set());
  const [expandedEntityScripts, setExpandedEntityScripts] = useState(new Set());
  const [expandedScriptVariants, setExpandedScriptVariants] = useState(new Set());
  
  // Pagination state
  const [entitiesPage, setEntitiesPage] = useState(1);
  const [scriptsPage, setScriptsPage] = useState(1);
  const [entitiesPageSize, setEntitiesPageSize] = useState(10);
  const [scriptsPageSize, setScriptsPageSize] = useState(10);

  // Process all third-party data from the results
  const { entityAnalysis, scriptAnalysis } = useMemo(() => {
    const entityMap = new Map();
    const scriptMap = new Map();
    
    results.forEach(result => {
      if (!result.auditsJson) return;
      
      // Extract third-party summary data
      const thirdPartySummary = result.auditsJson['third-party-summary'];
      if (thirdPartySummary?.details?.items) {
        thirdPartySummary.details.items.forEach((item, index) => {
          // Handle entities that have subItems (individual scripts)
          if (item.subItems && item.subItems.items && Array.isArray(item.subItems.items)) {
            
            item.subItems.items.forEach(subItem => {
              const normalized = normalizeScriptUrl(subItem.url || '');
              const entityKey = item.entity || normalized.entity; // Use the entity name from the parent
              const scriptKey = normalized.normalizedUrl;
              
              // Note: In PSI data, blockingTime and mainThreadTime are often aggregated at entity level
              // Individual scripts may only have transferSize data
              const blockingTime = subItem.blockingTime || 0;
              const mainThreadTime = subItem.mainThreadTime || 0;
              const transferSize = subItem.transferSize || 0;
              
              // Entity-level aggregation
              if (!entityMap.has(entityKey)) {
                entityMap.set(entityKey, {
                  entity: entityKey,
                  domain: normalized.domain,
                  totalBlockingTime: 0,
                  totalMainThreadTime: 0,
                  totalTransferSize: 0,
                  sitesAffected: new Set(),
                  scripts: new Map(),
                  siteDetails: []
                });
              }
              
              const entityData = entityMap.get(entityKey);
              entityData.totalBlockingTime += blockingTime;
              entityData.totalMainThreadTime += mainThreadTime;
              entityData.totalTransferSize += transferSize;
              entityData.sitesAffected.add(result.url);
              entityData.siteDetails.push({
                url: result.url,
                blockingTime: blockingTime,
                mainThreadTime: mainThreadTime,
                transferSize: transferSize
              });
              
              // Track individual scripts within entity
              if (!entityData.scripts.has(subItem.url)) {
                entityData.scripts.set(subItem.url, {
                  url: subItem.url,
                  blockingTime: 0,
                  mainThreadTime: 0,
                  transferSize: 0,
                  sitesUsed: new Set(),
                  siteDetails: []
                });
              }
              const scriptInEntity = entityData.scripts.get(subItem.url);
              scriptInEntity.blockingTime += blockingTime;
              scriptInEntity.mainThreadTime += mainThreadTime;
              scriptInEntity.transferSize += transferSize;
              scriptInEntity.sitesUsed.add(result.url);
              scriptInEntity.siteDetails.push({
                url: result.url,
                blockingTime: blockingTime,
                mainThreadTime: mainThreadTime,
                transferSize: transferSize
              });
              
              // Script-level aggregation
              if (!scriptMap.has(scriptKey)) {
                scriptMap.set(scriptKey, {
                  normalizedUrl: scriptKey,
                  entity: entityKey,
                  domain: normalized.domain,
                  totalBlockingTime: 0,
                  totalMainThreadTime: 0,
                  totalTransferSize: 0,
                  sitesAffected: new Set(),
                  variants: new Map(),
                  siteDetails: []
                });
              }
              
              const scriptData = scriptMap.get(scriptKey);
              scriptData.totalBlockingTime += blockingTime;
              scriptData.totalMainThreadTime += mainThreadTime;
              scriptData.totalTransferSize += transferSize;
              scriptData.sitesAffected.add(result.url);
              scriptData.siteDetails.push({
                url: result.url,
                blockingTime: blockingTime,
                mainThreadTime: mainThreadTime,
                transferSize: transferSize
              });
              
              // Track variants (actual URLs)
              if (!scriptData.variants.has(subItem.url)) {
                scriptData.variants.set(subItem.url, {
                  url: subItem.url,
                  blockingTime: 0,
                  mainThreadTime: 0,
                  transferSize: 0,
                  sitesUsed: new Set(),
                  siteDetails: []
                });
              }
              const variant = scriptData.variants.get(subItem.url);
              variant.blockingTime += blockingTime;
              variant.mainThreadTime += mainThreadTime;
              variant.transferSize += transferSize;
              variant.sitesUsed.add(result.url);
              variant.siteDetails.push({
                url: result.url,
                blockingTime: blockingTime,
                mainThreadTime: mainThreadTime,
                transferSize: transferSize
              });
            });
          } else {
            // Handle items that don't have subItems (fallback to old logic)
            const normalized = normalizeScriptUrl(item.url || '');
            const entityKey = normalized.entity;
            const scriptKey = normalized.normalizedUrl;
            
            // Entity-level aggregation
            if (!entityMap.has(entityKey)) {
              entityMap.set(entityKey, {
                entity: entityKey,
                domain: normalized.domain,
                totalBlockingTime: 0,
                totalMainThreadTime: 0,
                totalTransferSize: 0,
                sitesAffected: new Set(),
                scripts: new Map(),
                siteDetails: []
              });
            }
            
            const entityData = entityMap.get(entityKey);
            entityData.totalBlockingTime += item.blockingTime || 0;
            entityData.totalMainThreadTime += item.mainThreadTime || 0;
            entityData.totalTransferSize += item.transferSize || 0;
            entityData.sitesAffected.add(result.url);
            entityData.siteDetails.push({
              url: result.url,
              blockingTime: item.blockingTime || 0,
              mainThreadTime: item.mainThreadTime || 0,
              transferSize: item.transferSize || 0
            });
            
            // Track individual scripts within entity
            if (!entityData.scripts.has(item.url)) {
              entityData.scripts.set(item.url, {
                url: item.url,
                blockingTime: 0,
                mainThreadTime: 0,
                transferSize: 0,
                sitesUsed: new Set(),
                siteDetails: []
              });
            }
            const scriptInEntity = entityData.scripts.get(item.url);
            scriptInEntity.blockingTime += item.blockingTime || 0;
            scriptInEntity.mainThreadTime += item.mainThreadTime || 0;
            scriptInEntity.transferSize += item.transferSize || 0;
            scriptInEntity.sitesUsed.add(result.url);
            scriptInEntity.siteDetails.push({
              url: result.url,
              blockingTime: item.blockingTime || 0,
              mainThreadTime: item.mainThreadTime || 0,
              transferSize: item.transferSize || 0
            });
            
            // Script-level aggregation
            if (!scriptMap.has(scriptKey)) {
              scriptMap.set(scriptKey, {
                normalizedUrl: scriptKey,
                entity: entityKey,
                domain: normalized.domain,
                totalBlockingTime: 0,
                totalMainThreadTime: 0,
                totalTransferSize: 0,
                sitesAffected: new Set(),
                variants: new Map(),
                siteDetails: []
              });
            }
            
            const scriptData = scriptMap.get(scriptKey);
            scriptData.totalBlockingTime += item.blockingTime || 0;
            scriptData.totalMainThreadTime += item.mainThreadTime || 0;
            scriptData.totalTransferSize += item.transferSize || 0;
            scriptData.sitesAffected.add(result.url);
            scriptData.siteDetails.push({
              url: result.url,
              blockingTime: item.blockingTime || 0,
              mainThreadTime: item.mainThreadTime || 0,
              transferSize: item.transferSize || 0
            });
            
            // Track variants (actual URLs)
            if (!scriptData.variants.has(item.url)) {
              scriptData.variants.set(item.url, {
                url: item.url,
                blockingTime: 0,
                mainThreadTime: 0,
                transferSize: 0,
                sitesUsed: new Set(),
                siteDetails: []
              });
            }
            const variant = scriptData.variants.get(item.url);
            variant.blockingTime += item.blockingTime || 0;
            variant.mainThreadTime += item.mainThreadTime || 0;
            variant.transferSize += item.transferSize || 0;
            variant.sitesUsed.add(result.url);
            variant.siteDetails.push({
              url: result.url,
              blockingTime: item.blockingTime || 0,
              mainThreadTime: item.mainThreadTime || 0,
              transferSize: item.transferSize || 0
            });
          }
        });
      }
    });
    
    // Sort by impact (blockingTime > mainThreadTime > transferSize)
    const sortByImpact = (a, b) => {
      if (a.totalBlockingTime !== b.totalBlockingTime) {
        return b.totalBlockingTime - a.totalBlockingTime;
      }
      if (a.totalMainThreadTime !== b.totalMainThreadTime) {
        return b.totalMainThreadTime - a.totalMainThreadTime;
      }
      return b.totalTransferSize - a.totalTransferSize;
    };

    // Sort function for individual scripts/variants
    const sortByScriptImpact = (a, b) => {
      if (a.blockingTime !== b.blockingTime) {
        return b.blockingTime - a.blockingTime;
      }
      if (a.mainThreadTime !== b.mainThreadTime) {
        return b.mainThreadTime - a.mainThreadTime;
      }
      return b.transferSize - a.transferSize;
    };

    // Convert to arrays and calculate averages
    const entityAnalysis = Array.from(entityMap.values()).map(entity => {
      const blockingTimes = entity.siteDetails.map(site => site.blockingTime);
      const mainThreadTimes = entity.siteDetails.map(site => site.mainThreadTime);
      const transferSizes = entity.siteDetails.map(site => site.transferSize);
      
      const getStats = (values) => {
        const sorted = values.sort((a, b) => a - b);
        return {
          min: Math.min(...values),
          max: Math.max(...values),
          median: sorted[Math.floor(sorted.length / 2)],
          avg: values.reduce((sum, val) => sum + val, 0) / values.length
        };
      };
      
      return {
        ...entity,
        sitesAffected: entity.sitesAffected.size,
        usagePercentage: (entity.sitesAffected.size / results.length) * 100,
        avgBlockingTime: entity.totalBlockingTime / entity.sitesAffected.size,
        avgMainThreadTime: entity.totalMainThreadTime / entity.sitesAffected.size,
        avgTransferSize: entity.totalTransferSize / entity.sitesAffected.size,
        blockingTimeStats: getStats(blockingTimes),
        mainThreadTimeStats: getStats(mainThreadTimes),
        transferSizeStats: getStats(transferSizes),
        scripts: Array.from(entity.scripts.values()).map(script => ({
          ...script,
          sitesUsed: script.sitesUsed.size
        })).sort(sortByScriptImpact)
      };
    });
    
    const scriptAnalysis = Array.from(scriptMap.values()).map(script => {
      const blockingTimes = script.siteDetails.map(site => site.blockingTime);
      const mainThreadTimes = script.siteDetails.map(site => site.mainThreadTime);
      const transferSizes = script.siteDetails.map(site => site.transferSize);
      
      const getStats = (values) => {
        const sorted = values.sort((a, b) => a - b);
        return {
          min: Math.min(...values),
          max: Math.max(...values),
          median: sorted[Math.floor(sorted.length / 2)],
          avg: values.reduce((sum, val) => sum + val, 0) / values.length
        };
      };
      
      return {
        ...script,
        sitesAffected: script.sitesAffected.size,
        usagePercentage: (script.sitesAffected.size / results.length) * 100,
        avgBlockingTime: script.totalBlockingTime / script.sitesAffected.size,
        avgMainThreadTime: script.totalMainThreadTime / script.sitesAffected.size,
        avgTransferSize: script.totalTransferSize / script.sitesAffected.size,
        blockingTimeStats: getStats(blockingTimes),
        mainThreadTimeStats: getStats(mainThreadTimes),
        transferSizeStats: getStats(transferSizes),
        variants: Array.from(script.variants.values()).map(variant => ({
          ...variant,
          sitesUsed: variant.sitesUsed.size
        })).sort(sortByScriptImpact)
      };
    });
    
    entityAnalysis.sort(sortByImpact);
    scriptAnalysis.sort(sortByImpact);
    
    return { entityAnalysis, scriptAnalysis };
  }, [results]);

  // Pagination calculations
  const entitiesStartIndex = (entitiesPage - 1) * entitiesPageSize;
  const entitiesEndIndex = entitiesStartIndex + entitiesPageSize;
  const paginatedEntities = entityAnalysis.slice(entitiesStartIndex, entitiesEndIndex);
  const entitiesPageCount = Math.ceil(entityAnalysis.length / entitiesPageSize);

  const scriptsStartIndex = (scriptsPage - 1) * scriptsPageSize;
  const scriptsEndIndex = scriptsStartIndex + scriptsPageSize;
  const paginatedScripts = scriptAnalysis.slice(scriptsStartIndex, scriptsEndIndex);
  const scriptsPageCount = Math.ceil(scriptAnalysis.length / scriptsPageSize);

  const toggleEntityExpansion = (entity) => {
    const newExpanded = new Set(expandedEntities);
    if (newExpanded.has(entity)) {
      newExpanded.delete(entity);
    } else {
      newExpanded.add(entity);
    }
    setExpandedEntities(newExpanded);
  };

  const toggleScriptExpansion = (script) => {
    const newExpanded = new Set(expandedScripts);
    if (newExpanded.has(script)) {
      newExpanded.delete(script);
    } else {
      newExpanded.add(script);
    }
    setExpandedScripts(newExpanded);
  };

  const toggleEntityScriptExpansion = (scriptUrl) => {
    const newExpanded = new Set(expandedEntityScripts);
    if (newExpanded.has(scriptUrl)) {
      newExpanded.delete(scriptUrl);
    } else {
      newExpanded.add(scriptUrl);
    }
    setExpandedEntityScripts(newExpanded);
  };

  const toggleScriptVariantExpansion = (variantUrl) => {
    const newExpanded = new Set(expandedScriptVariants);
    if (newExpanded.has(variantUrl)) {
      newExpanded.delete(variantUrl);
    } else {
      newExpanded.add(variantUrl);
    }
    setExpandedScriptVariants(newExpanded);
  };

  const getImpactBadge = (blockingTime) => {
    if (blockingTime > 500) return <Badge variant="destructive">Critical</Badge>;
    if (blockingTime > 250) return <Badge variant="secondary">High</Badge>;
    if (blockingTime > 100) return <Badge variant="outline">Medium</Badge>;
    return <Badge variant="default">Low</Badge>;
  };

  return (
    <div className="space-y-6">
      {/* Summary Stats */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold">{entityAnalysis.length}</div>
            <div className="text-sm text-muted-foreground">Unique Entities</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold">{scriptAnalysis.length}</div>
            <div className="text-sm text-muted-foreground">Script Groups</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold">
              {formatTime(entityAnalysis.reduce((sum, e) => sum + e.totalBlockingTime, 0))}
            </div>
            <div className="text-sm text-muted-foreground">Total Blocking Time</div>
          </CardContent>
        </Card>
        <Card>
          <CardContent className="p-4">
            <div className="text-2xl font-bold">
              {formatBytes(entityAnalysis.reduce((sum, e) => sum + e.totalTransferSize, 0))}
            </div>
            <div className="text-sm text-muted-foreground">Total Transfer Size</div>
          </CardContent>
        </Card>
      </div>

      <Tabs defaultValue="entities" className="w-full">
        <TabsList className="grid w-full grid-cols-2">
          <TabsTrigger value="entities">By Entity</TabsTrigger>
          <TabsTrigger value="scripts">By Script</TabsTrigger>
        </TabsList>
        
        <TabsContent value="entities" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Third-Party Entities Analysis</CardTitle>
              <p className="text-sm text-muted-foreground">
                Grouped by service provider (e.g., Google Tag Manager, Facebook)
              </p>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-8"></TableHead>
                      <TableHead className="min-w-[200px]">Entity</TableHead>
                      <TableHead className="min-w-[80px]">Impact</TableHead>
                      <TableHead className="min-w-[100px] hidden md:table-cell">Blocking Time</TableHead>
                      <TableHead className="min-w-[100px] hidden md:table-cell">Main Thread</TableHead>
                      <TableHead className="min-w-[100px]">Transfer Size</TableHead>
                      <TableHead className="min-w-[80px]">Sites</TableHead>
                      <TableHead className="min-w-[80px] hidden lg:table-cell">Usage %</TableHead>
                    </TableRow>
                  </TableHeader>
                                  <TableBody>
                  {paginatedEntities.map((entity, index) => (
                      <React.Fragment key={entity.entity}>
                        <TableRow className="cursor-pointer hover:bg-muted/50" onClick={() => toggleEntityExpansion(entity.entity)}>
                          <TableCell>
                            {expandedEntities.has(entity.entity) ? 
                              <ChevronDown className="h-4 w-4" /> : 
                              <ChevronRight className="h-4 w-4" />
                            }
                          </TableCell>
                          <TableCell className="font-medium">{entity.entity}</TableCell>
                          <TableCell>{getImpactBadge(entity.totalBlockingTime)}</TableCell>
                          <TableCell className="hidden md:table-cell">{formatTime(entity.totalBlockingTime)}</TableCell>
                          <TableCell className="hidden md:table-cell">{formatTime(entity.totalMainThreadTime)}</TableCell>
                          <TableCell>{formatBytes(entity.totalTransferSize)}</TableCell>
                          <TableCell>{entity.sitesAffected}</TableCell>
                          <TableCell className="hidden lg:table-cell">{formatNumber(entity.usagePercentage)}%</TableCell>
                        </TableRow>
                        
                        {/* Mobile info row - shows hidden data on smaller screens */}
                        <TableRow className="md:hidden">
                          <TableCell></TableCell>
                          <TableCell colSpan={6} className="py-2 text-xs text-muted-foreground">
                            <div className="flex flex-wrap gap-4">
                              <span>BT: {formatTime(entity.totalBlockingTime)}</span>
                              <span>MT: {formatTime(entity.totalMainThreadTime)}</span>
                              <span className="lg:hidden">Usage: {formatNumber(entity.usagePercentage)}%</span>
                            </div>
                          </TableCell>
                        </TableRow>
                      
                                              {expandedEntities.has(entity.entity) && (
                        <TableRow>
                          <TableCell colSpan={8} className="p-0">
                            <div className="p-4 bg-muted/20 border-l-4 border-primary">
                              {/* Performance Statistics */}
                              <div className="mb-4 p-3 bg-background/50 rounded-lg border">
                                <h4 className="font-medium mb-3 text-sm">Performance Statistics Across Sites</h4>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                                  <div>
                                    <div className="font-medium text-muted-foreground mb-1">Blocking Time</div>
                                    <div className="space-y-1">
                                      <div>Avg: <span className="font-mono text-red-600">{formatTime(entity.blockingTimeStats.avg)}</span></div>
                                      <div>Min: <span className="font-mono text-green-600">{formatTime(entity.blockingTimeStats.min)}</span></div>
                                      <div>Max: <span className="font-mono text-red-700">{formatTime(entity.blockingTimeStats.max)}</span></div>
                                      <div>Median: <span className="font-mono text-blue-600">{formatTime(entity.blockingTimeStats.median)}</span></div>
                                    </div>
                                  </div>
                                  <div>
                                    <div className="font-medium text-muted-foreground mb-1">Main Thread Time</div>
                                    <div className="space-y-1">
                                      <div>Avg: <span className="font-mono text-orange-600">{formatTime(entity.mainThreadTimeStats.avg)}</span></div>
                                      <div>Min: <span className="font-mono text-green-600">{formatTime(entity.mainThreadTimeStats.min)}</span></div>
                                      <div>Max: <span className="font-mono text-orange-700">{formatTime(entity.mainThreadTimeStats.max)}</span></div>
                                      <div>Median: <span className="font-mono text-blue-600">{formatTime(entity.mainThreadTimeStats.median)}</span></div>
                                    </div>
                                  </div>
                                  <div>
                                    <div className="font-medium text-muted-foreground mb-1">Transfer Size</div>
                                    <div className="space-y-1">
                                      <div>Avg: <span className="font-mono text-blue-600">{formatBytes(entity.transferSizeStats.avg)}</span></div>
                                      <div>Min: <span className="font-mono text-green-600">{formatBytes(entity.transferSizeStats.min)}</span></div>
                                      <div>Max: <span className="font-mono text-blue-700">{formatBytes(entity.transferSizeStats.max)}</span></div>
                                      <div>Median: <span className="font-mono text-purple-600">{formatBytes(entity.transferSizeStats.median)}</span></div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                              
                              <h4 className="font-medium mb-2">Scripts in this entity:</h4>
                              <div className="space-y-2">
                                {entity.scripts.length > 0 ? entity.scripts.map(script => (
                                                                      <div key={script.url} className="bg-background/50 rounded-lg border border-border/50">
                                    <div 
                                      className="p-3 cursor-pointer hover:bg-muted/50 transition-colors"
                                      onClick={() => toggleEntityScriptExpansion(script.url)}
                                    >
                                      <div className="flex items-center space-x-2 mb-2">
                                        {expandedEntityScripts.has(script.url) ? 
                                          <ChevronDown className="h-3 w-3 text-muted-foreground" /> : 
                                          <ChevronRight className="h-3 w-3 text-muted-foreground" />
                                        }
                                        <ExternalLink className="h-3 w-3 text-blue-500" />
                                        <span 
                                          className="font-mono text-xs cursor-help" 
                                          title={script.url}
                                          style={{ 
                                            maxWidth: '400px',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                            whiteSpace: 'nowrap'
                                          }}
                                        >
                                          {script.url}
                                        </span>
                                      </div>
                                      <div className="flex flex-wrap gap-3 text-xs">
                                        <div className="flex items-center space-x-1">
                                          <span className="font-medium text-foreground">Size:</span>
                                          <span className="text-blue-600">{formatBytes(script.transferSize)}</span>
                                        </div>
                                        {script.blockingTime > 0 && (
                                          <div className="flex items-center space-x-1">
                                            <span className="font-medium text-foreground">BT:</span>
                                            <span className="text-red-600">{formatTime(script.blockingTime)}</span>
                                          </div>
                                        )}
                                        {script.mainThreadTime > 0 && (
                                          <div className="flex items-center space-x-1">
                                            <span className="font-medium text-foreground">MT:</span>
                                            <span className="text-orange-600">{formatTime(script.mainThreadTime)}</span>
                                          </div>
                                        )}
                                        <div className="flex items-center space-x-1">
                                          <span className="font-medium text-foreground">Sites:</span>
                                          <span className="text-purple-600 cursor-pointer hover:underline">{script.sitesUsed}</span>
                                        </div>
                                      </div>
                                    </div>
                                    
                                    {expandedEntityScripts.has(script.url) && (
                                      <div className="px-6 pb-3 border-t border-border/30">
                                        <div className="pt-3">
                                          <h5 className="text-xs font-medium text-muted-foreground mb-2">Sites using this script:</h5>
                                          <div className="space-y-1">
                                            {(script.siteDetails || []).map((site, idx) => (
                                              <div key={idx} className="flex items-center justify-between p-2 bg-muted/30 rounded text-xs">
                                                <span className="font-mono text-xs">{site.url}</span>
                                                <div className="flex gap-3 text-muted-foreground">
                                                  <span>Size: {formatBytes(site.transferSize)}</span>
                                                  {site.blockingTime > 0 && <span>BT: {formatTime(site.blockingTime)}</span>}
                                                  {site.mainThreadTime > 0 && <span>MT: {formatTime(site.mainThreadTime)}</span>}
                                                </div>
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                )) : (
                                  <div className="text-center py-4 text-muted-foreground text-xs">
                                    No individual scripts available - metrics shown at entity level
                                  </div>
                                )}
                              </div>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                  ))}
                </TableBody>
              </Table>
              </div>
              
              <PaginationControls
                currentPage={entitiesPage}
                totalPages={entitiesPageCount}
                pageSize={entitiesPageSize}
                totalItems={entityAnalysis.length}
                onPageChange={setEntitiesPage}
                onPageSizeChange={(newSize) => {
                  setEntitiesPageSize(newSize);
                  setEntitiesPage(1); // Reset to first page when changing page size
                }}
              />
            </CardContent>
          </Card>
        </TabsContent>
        
        <TabsContent value="scripts" className="space-y-4">
          <Card>
            <CardHeader>
              <CardTitle>Script Groups Analysis</CardTitle>
              <p className="text-sm text-muted-foreground">
                Normalized script URLs with variants grouped together
              </p>
            </CardHeader>
            <CardContent>
              <div className="overflow-x-auto">
                <Table>
                  <TableHeader>
                    <TableRow>
                      <TableHead className="w-8"></TableHead>
                      <TableHead className="min-w-[250px]">Script</TableHead>
                      <TableHead className="min-w-[120px] hidden lg:table-cell">Entity</TableHead>
                      <TableHead className="min-w-[80px]">Impact</TableHead>
                      <TableHead className="min-w-[100px] hidden md:table-cell">Blocking Time</TableHead>
                      <TableHead className="min-w-[100px] hidden md:table-cell">Main Thread</TableHead>
                      <TableHead className="min-w-[100px]">Transfer Size</TableHead>
                      <TableHead className="min-w-[80px]">Sites</TableHead>
                      <TableHead className="min-w-[80px] hidden xl:table-cell">Usage %</TableHead>
                    </TableRow>
                  </TableHeader>
                  <TableBody>
                    {paginatedScripts.map((script, index) => (
                      <React.Fragment key={script.normalizedUrl}>
                        <TableRow className="cursor-pointer hover:bg-muted/50" onClick={() => toggleScriptExpansion(script.normalizedUrl)}>
                          <TableCell>
                            {expandedScripts.has(script.normalizedUrl) ? 
                              <ChevronDown className="h-4 w-4" /> : 
                              <ChevronRight className="h-4 w-4" />
                            }
                          </TableCell>
                          <TableCell className="font-mono text-xs">
                            <span 
                              className="cursor-help" 
                              title={script.normalizedUrl}
                              style={{ 
                                maxWidth: '300px',
                                overflow: 'hidden',
                                textOverflow: 'ellipsis',
                                whiteSpace: 'nowrap',
                                display: 'inline-block'
                              }}
                            >
                              {script.normalizedUrl}
                            </span>
                          </TableCell>
                          <TableCell className="hidden lg:table-cell">{script.entity}</TableCell>
                          <TableCell>{getImpactBadge(script.totalBlockingTime)}</TableCell>
                          <TableCell className="hidden md:table-cell">{formatTime(script.totalBlockingTime)}</TableCell>
                          <TableCell className="hidden md:table-cell">{formatTime(script.totalMainThreadTime)}</TableCell>
                          <TableCell>{formatBytes(script.totalTransferSize)}</TableCell>
                          <TableCell>{script.sitesAffected}</TableCell>
                          <TableCell className="hidden xl:table-cell">{formatNumber(script.usagePercentage)}%</TableCell>
                        </TableRow>
                        
                        {/* Mobile info row - shows hidden data on smaller screens */}
                        <TableRow className="lg:hidden">
                          <TableCell></TableCell>
                          <TableCell colSpan={7} className="py-2 text-xs text-muted-foreground">
                            <div className="flex flex-wrap gap-4">
                              <span className="lg:hidden">Entity: {script.entity}</span>
                              <span className="md:hidden">BT: {formatTime(script.totalBlockingTime)}</span>
                              <span className="md:hidden">MT: {formatTime(script.totalMainThreadTime)}</span>
                              <span className="xl:hidden">Usage: {formatNumber(script.usagePercentage)}%</span>
                            </div>
                          </TableCell>
                        </TableRow>
                      
                      {expandedScripts.has(script.normalizedUrl) && (
                        <TableRow>
                          <TableCell colSpan={9} className="p-0">
                            <div className="p-4 bg-muted/20 border-l-4 border-primary">
                              {/* Performance Statistics */}
                              <div className="mb-4 p-3 bg-background/50 rounded-lg border">
                                <h4 className="font-medium mb-3 text-sm">Performance Statistics Across Sites</h4>
                                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                                  <div>
                                    <div className="font-medium text-muted-foreground mb-1">Blocking Time</div>
                                    <div className="space-y-1">
                                      <div>Avg: <span className="font-mono text-red-600">{formatTime(script.blockingTimeStats.avg)}</span></div>
                                      <div>Min: <span className="font-mono text-green-600">{formatTime(script.blockingTimeStats.min)}</span></div>
                                      <div>Max: <span className="font-mono text-red-700">{formatTime(script.blockingTimeStats.max)}</span></div>
                                      <div>Median: <span className="font-mono text-blue-600">{formatTime(script.blockingTimeStats.median)}</span></div>
                                    </div>
                                  </div>
                                  <div>
                                    <div className="font-medium text-muted-foreground mb-1">Main Thread Time</div>
                                    <div className="space-y-1">
                                      <div>Avg: <span className="font-mono text-orange-600">{formatTime(script.mainThreadTimeStats.avg)}</span></div>
                                      <div>Min: <span className="font-mono text-green-600">{formatTime(script.mainThreadTimeStats.min)}</span></div>
                                      <div>Max: <span className="font-mono text-orange-700">{formatTime(script.mainThreadTimeStats.max)}</span></div>
                                      <div>Median: <span className="font-mono text-blue-600">{formatTime(script.mainThreadTimeStats.median)}</span></div>
                                    </div>
                                  </div>
                                  <div>
                                    <div className="font-medium text-muted-foreground mb-1">Transfer Size</div>
                                    <div className="space-y-1">
                                      <div>Avg: <span className="font-mono text-blue-600">{formatBytes(script.transferSizeStats.avg)}</span></div>
                                      <div>Min: <span className="font-mono text-green-600">{formatBytes(script.transferSizeStats.min)}</span></div>
                                      <div>Max: <span className="font-mono text-blue-700">{formatBytes(script.transferSizeStats.max)}</span></div>
                                      <div>Median: <span className="font-mono text-purple-600">{formatBytes(script.transferSizeStats.median)}</span></div>
                                    </div>
                                  </div>
                                </div>
                              </div>
                              
                              <h4 className="font-medium mb-2">URL variants:</h4>
                              <div className="space-y-2">
                                {script.variants.map(variant => (
                                  <div key={variant.url} className="bg-background/50 rounded-lg border border-border/50">
                                    <div 
                                      className="p-3 cursor-pointer hover:bg-muted/50 transition-colors"
                                      onClick={() => toggleScriptVariantExpansion(variant.url)}
                                    >
                                      <div className="flex items-center space-x-2 mb-2">
                                        {expandedScriptVariants.has(variant.url) ? 
                                          <ChevronDown className="h-3 w-3 text-muted-foreground" /> : 
                                          <ChevronRight className="h-3 w-3 text-muted-foreground" />
                                        }
                                        <ExternalLink className="h-3 w-3 text-blue-500" />
                                        <span 
                                          className="font-mono text-xs cursor-help" 
                                          title={variant.url}
                                          style={{ 
                                            maxWidth: '400px',
                                            overflow: 'hidden',
                                            textOverflow: 'ellipsis',
                                            whiteSpace: 'nowrap'
                                          }}
                                        >
                                          {variant.url}
                                        </span>
                                      </div>
                                      <div className="flex flex-wrap gap-3 text-xs">
                                        <div className="flex items-center space-x-1">
                                          <span className="font-medium text-foreground">Size:</span>
                                          <span className="text-blue-600">{formatBytes(variant.transferSize)}</span>
                                        </div>
                                        {variant.blockingTime > 0 && (
                                          <div className="flex items-center space-x-1">
                                            <span className="font-medium text-foreground">BT:</span>
                                            <span className="text-red-600">{formatTime(variant.blockingTime)}</span>
                                          </div>
                                        )}
                                        {variant.mainThreadTime > 0 && (
                                          <div className="flex items-center space-x-1">
                                            <span className="font-medium text-foreground">MT:</span>
                                            <span className="text-orange-600">{formatTime(variant.mainThreadTime)}</span>
                                          </div>
                                        )}
                                        <div className="flex items-center space-x-1">
                                          <span className="font-medium text-foreground">Sites:</span>
                                          <span className="text-purple-600 cursor-pointer hover:underline">{variant.sitesUsed}</span>
                                        </div>
                                      </div>
                                    </div>
                                    
                                    {expandedScriptVariants.has(variant.url) && (
                                      <div className="px-6 pb-3 border-t border-border/30">
                                        <div className="pt-3">
                                          <h5 className="text-xs font-medium text-muted-foreground mb-2">Sites using this script variant:</h5>
                                          <div className="space-y-1">
                                                                                         {(variant.siteDetails || []).map((site, idx) => (
                                              <div key={idx} className="flex items-center justify-between p-2 bg-muted/30 rounded text-xs">
                                                <span className="font-mono text-xs">{site.url}</span>
                                                <div className="flex gap-3 text-muted-foreground">
                                                  <span>Size: {formatBytes(site.transferSize)}</span>
                                                  {site.blockingTime > 0 && <span>BT: {formatTime(site.blockingTime)}</span>}
                                                  {site.mainThreadTime > 0 && <span>MT: {formatTime(site.mainThreadTime)}</span>}
                                                </div>
                                              </div>
                                            ))}
                                          </div>
                                        </div>
                                      </div>
                                    )}
                                  </div>
                                ))}
                              </div>
                            </div>
                          </TableCell>
                        </TableRow>
                      )}
                    </React.Fragment>
                                      ))}
                </TableBody>
                              </Table>
                </div>
                
                <PaginationControls
                  currentPage={scriptsPage}
                  totalPages={scriptsPageCount}
                  pageSize={scriptsPageSize}
                  totalItems={scriptAnalysis.length}
                  onPageChange={setScriptsPage}
                  onPageSizeChange={(newSize) => {
                    setScriptsPageSize(newSize);
                    setScriptsPage(1); // Reset to first page when changing page size
                  }}
                />
              </CardContent>
            </Card>
        </TabsContent>
      </Tabs>
    </div>
  );
} 