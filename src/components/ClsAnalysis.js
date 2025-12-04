'use client';

import React, { useState, useMemo } from 'react';
import { Card, CardHeader, CardTitle, CardContent } from '@/components/ui/card';
import { Badge } from '@/components/ui/badge';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { ChevronDown, ChevronRight, ExternalLink, Layout } from 'lucide-react';
import { Button } from '@/components/ui/button';
import Link from 'next/link';

// Helper function to format CLS scores
function formatClsScore(score) {
  if (score === null || score === undefined) return 'N/A';
  return score.toFixed(6);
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
            ←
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
            →
          </Button>
        </div>
      </div>
    </div>
  );
}

export default function ClsAnalysis({ results }) {
  const [expandedSnippets, setExpandedSnippets] = useState(new Set());
  const [currentPage, setCurrentPage] = useState(1);
  const [pageSize, setPageSize] = useState(10);

  // Process all CLS culprits data from the results
  const snippetAnalysis = useMemo(() => {
    const snippetMap = new Map();
    
    results.forEach(result => {
      if (!result.auditsJson) return;
      
      // Extract CLS culprits data
      const clsCulprits = result.auditsJson['cls-culprits-insight'];
      if (clsCulprits?.details?.items) {
        
        // Loop over top-level items
        clsCulprits.details.items.forEach((topLevelItem) => {
          if (topLevelItem.items && Array.isArray(topLevelItem.items)) {
            
            // Loop over nested items to find snippets
            topLevelItem.items.forEach((item) => {
              if (item.node && item.node.snippet) {
                const snippet = item.node.snippet;
                const score = item.score;
                
                if (!snippetMap.has(snippet)) {
                  snippetMap.set(snippet, {
                    snippet,
                    sites: [],
                    totalOccurrences: 0,
                    scores: []
                  });
                }
                
                const snippetData = snippetMap.get(snippet);
                snippetData.sites.push({
                  url: result.url,
                  resultId: result.id,
                  score: score
                });
                snippetData.totalOccurrences++;
                if (score !== null && score !== undefined) {
                  snippetData.scores.push(score);
                }
              }
            });
          }
        });
      }
    });
    
    // Convert to array and calculate statistics
    const snippetsArray = Array.from(snippetMap.values()).map(snippet => {
      const validScores = snippet.scores.filter(s => s !== null && s !== undefined);
      return {
        ...snippet,
        siteCount: snippet.sites.length,
        avgScore: validScores.length > 0 ? validScores.reduce((sum, score) => sum + score, 0) / validScores.length : 0,
        maxScore: validScores.length > 0 ? Math.max(...validScores) : 0,
        minScore: validScores.length > 0 ? Math.min(...validScores) : 0
      };
    });
    
    // Sort by average score first (highest first), then by site count (most common snippets first)
    snippetsArray.sort((a, b) => {
      // First sort by average score (descending)
      if (a.avgScore !== b.avgScore) {
        return b.avgScore - a.avgScore;
      }
      // If average scores are equal, sort by site count (descending)
      return b.siteCount - a.siteCount;
    });
    
    return snippetsArray;
  }, [results]);

  const toggleSnippetExpansion = (snippet) => {
    const newExpanded = new Set(expandedSnippets);
    if (newExpanded.has(snippet)) {
      newExpanded.delete(snippet);
    } else {
      newExpanded.add(snippet);
    }
    setExpandedSnippets(newExpanded);
  };

  // Pagination logic
  const totalPages = Math.ceil(snippetAnalysis.length / pageSize);
  const startIndex = (currentPage - 1) * pageSize;
  const endIndex = startIndex + pageSize;
  const paginatedSnippets = snippetAnalysis.slice(startIndex, endIndex);

  const handlePageChange = (page) => {
    setCurrentPage(page);
  };

  const handlePageSizeChange = (newPageSize) => {
    setPageSize(newPageSize);
    setCurrentPage(1); // Reset to first page
  };

  if (snippetAnalysis.length === 0) {
    return (
      <Card>
        <CardContent className="py-12 text-center">
          <Layout className="w-12 h-12 mx-auto mb-4 text-muted-foreground" />
          <h3 className="text-lg font-semibold mb-2">No CLS Culprits Found</h3>
          <p className="text-muted-foreground">
            No CLS culprits data was found in the analyzed results.
          </p>
        </CardContent>
      </Card>
    );
  }

  return (
    <div className="space-y-6">
      {/* Summary Card */}
      <Card>
        <CardHeader>
          <CardTitle className="flex items-center gap-2">
            <Layout className="w-5 h-5" />
            CLS Culprits Summary
          </CardTitle>
        </CardHeader>
        <CardContent>
          <div className="grid grid-cols-1 md:grid-cols-4 gap-4">
            <div className="text-center p-4 bg-blue-50 dark:bg-blue-950/20 rounded-lg">
              <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                {snippetAnalysis.length}
              </div>
              <div className="text-sm text-muted-foreground">Unique Snippets</div>
            </div>
            <div className="text-center p-4 bg-green-50 dark:bg-green-950/20 rounded-lg">
              <div className="text-2xl font-bold text-green-600 dark:text-green-400">
                {results.length}
              </div>
              <div className="text-sm text-muted-foreground">Sites Analyzed</div>
            </div>
            <div className="text-center p-4 bg-purple-50 dark:bg-purple-950/20 rounded-lg">
              <div className="text-2xl font-bold text-purple-600 dark:text-purple-400">
                {snippetAnalysis.reduce((sum, snippet) => sum + snippet.totalOccurrences, 0)}
              </div>
              <div className="text-sm text-muted-foreground">Total Occurrences</div>
            </div>
            <div className="text-center p-4 bg-orange-50 dark:bg-orange-950/20 rounded-lg">
              <div className="text-2xl font-bold text-orange-600 dark:text-orange-400">
                {snippetAnalysis.filter(s => s.siteCount > 1).length}
              </div>
              <div className="text-sm text-muted-foreground">Cross-Site Snippets</div>
            </div>
          </div>
        </CardContent>
      </Card>

      {/* Snippets Table */}
      <Card>
        <CardHeader>
          <CardTitle>CLS Culprits by Snippet</CardTitle>
        </CardHeader>
        <CardContent>
          <Table>
            <TableHeader>
              <TableRow>
                <TableHead className="w-8"></TableHead>
                <TableHead>Snippet</TableHead>
                <TableHead className="text-center">Sites</TableHead>
                <TableHead className="text-center">Avg Score</TableHead>
                <TableHead className="text-center">Max Score</TableHead>
                <TableHead className="text-center">Min Score</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {paginatedSnippets.map((snippetData, index) => (
                <React.Fragment key={`${snippetData.snippet}-${index}`}>
                  <TableRow className="hover:bg-muted/50">
                    <TableCell>
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => toggleSnippetExpansion(snippetData.snippet)}
                        className="p-1"
                      >
                        {expandedSnippets.has(snippetData.snippet) ? (
                          <ChevronDown className="w-4 h-4" />
                        ) : (
                          <ChevronRight className="w-4 h-4" />
                        )}
                      </Button>
                    </TableCell>
                    <TableCell className="font-mono text-sm max-w-md">
                      <div className="truncate" title={snippetData.snippet}>
                        {snippetData.snippet}
                      </div>
                    </TableCell>
                    <TableCell className="text-center">
                      <Badge variant="secondary">
                        {snippetData.siteCount}
                      </Badge>
                    </TableCell>
                    <TableCell className="text-center font-mono">
                      {formatClsScore(snippetData.avgScore)}
                    </TableCell>
                    <TableCell className="text-center font-mono">
                      {formatClsScore(snippetData.maxScore)}
                    </TableCell>
                    <TableCell className="text-center font-mono">
                      {formatClsScore(snippetData.minScore)}
                    </TableCell>
                  </TableRow>
                  
                  {expandedSnippets.has(snippetData.snippet) && (
                    <TableRow>
                      <TableCell colSpan={6} className="bg-muted/20 p-4">
                        <div className="space-y-4">
                          <h4 className="font-semibold text-sm">Full Snippet:</h4>
                          <div className="bg-muted/50 rounded p-3 font-mono text-sm whitespace-pre-wrap break-all">
                            {snippetData.snippet}
                          </div>
                          
                          <h4 className="font-semibold text-sm">Found on {snippetData.sites.length} site(s):</h4>
                          <div className="space-y-2">
                            {snippetData.sites.map((site, siteIndex) => (
                              <div key={siteIndex} className="flex items-center justify-between p-3 bg-background rounded border">
                                <Link 
                                  href={`/results/${site.resultId}`}
                                  className="flex items-center gap-2 text-blue-600 hover:text-blue-700 dark:text-blue-400 dark:hover:text-blue-300"
                                >
                                  <ExternalLink className="w-4 h-4" />
                                  <span className="truncate max-w-md">{site.url}</span>
                                </Link>
                                <div className="text-right">
                                  <span className="font-mono text-sm">
                                    Score: {formatClsScore(site.score)}
                                  </span>
                                </div>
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
          
          <PaginationControls
            currentPage={currentPage}
            totalPages={totalPages}
            pageSize={pageSize}
            totalItems={snippetAnalysis.length}
            onPageChange={handlePageChange}
            onPageSizeChange={handlePageSizeChange}
          />
        </CardContent>
      </Card>
    </div>
  );
} 