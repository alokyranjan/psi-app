'use client';

import React, { useState } from 'react';
import Link from 'next/link';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Badge } from './ui/badge';
import { Progress } from '@/components/ui/progress';
import { 
    ArrowLeft, 
    Globe, 
    Network, 
    Shield, 
    Cpu, 
    Clock, 
    BarChart3, 
    AlertTriangle, 
    Info, 
    CheckCircle, 
    XCircle,
    Server,
    Code,
    Timer,
    HardDrive,
    Layers,
    Eye,
    ChevronDown,
    Layout
} from 'lucide-react';

// Helper Functions
const formatBytes = (bytes) => {
    if (bytes == null || bytes === 0) return '0 B';
    const k = 1024;
    const sizes = ['B', 'KB', 'MB', 'GB', 'TB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
};

const formatTime = (ms) => {
    if (ms == null) return 'N/A';
    if (ms >= 1000) return `${(ms / 1000).toFixed(2)}s`;
    return `${Math.round(ms)}ms`;
};

const formatNumber = (num) => {
    if (num == null) return 'N/A';
    return typeof num === 'number' ? num.toLocaleString() : num;
};

const getAuditSeverity = (audit) => {
    if (!audit) return { variant: 'secondary', icon: Info, label: 'No Data' };
    
    if (audit.scoreDisplayMode === 'informative') {
        return { variant: 'secondary', icon: Info, label: 'Informative' };
    }
    
    if (audit.score === null) {
        return { variant: 'secondary', icon: Info, label: 'Manual' };
    }
    
    if (audit.score === 1) {
        return { variant: 'success', icon: CheckCircle, label: 'Pass' };
    }
    
    if (audit.score >= 0.9) {
        return { variant: 'success', icon: CheckCircle, label: 'Good' };
    }
    
    if (audit.score >= 0.5) {
        return { variant: 'warning', icon: AlertTriangle, label: 'Needs Improvement' };
    }
    
    return { variant: 'destructive', icon: XCircle, label: 'Poor' };
};

// URL Truncation Component
const TruncatedUrl = ({ url, maxLength = 60 }) => {
    if (!url) return '-';
    
    const truncated = url.length > maxLength ? `${url.substring(0, maxLength)}...` : url;
    
    return (
        <span 
            className="font-mono text-sm cursor-help hover:text-primary transition-colors"
            title={url}
        >
            {truncated}
        </span>
    );
};

// Tab Button Component
const TabButton = ({ isActive, onClick, children, icon: Icon }) => (
    <button
        onClick={onClick}
        className={`flex items-center gap-2 px-3 py-2 text-sm font-medium rounded-lg transition-all border ${
            isActive
                ? 'bg-primary text-primary-foreground border-primary shadow-sm'
                : 'bg-background text-muted-foreground border-border hover:bg-muted hover:text-foreground'
        }`}
    >
        <Icon className="w-4 h-4" />
        <span className="hidden sm:inline">{children}</span>
    </button>
);

// CLS Culprits Insight Component
const ClsCulpritsInsight = ({ details }) => {
    if (!details || !details.items || !Array.isArray(details.items) || details.items.length === 0) {
        return (
            <div className="text-center py-12 text-muted-foreground">
                <Layout className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p>No CLS culprits data available</p>
            </div>
        );
    }

    // Flatten all snippets from all top-level items
    const allSnippets = [];
    
    details.items.forEach((topLevelItem, topIndex) => {
        if (topLevelItem.items && Array.isArray(topLevelItem.items)) {
            topLevelItem.items.forEach((item, itemIndex) => {
                if (item.node && item.node.snippet) {
                    allSnippets.push({
                        snippet: item.node.snippet,
                        score: item.score,
                        index: `${topIndex}-${itemIndex}`
                    });
                }
            });
        }
    });

    if (allSnippets.length === 0) {
        return (
            <div className="text-center py-12 text-muted-foreground">
                <Layout className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p>No snippets found in CLS culprits data</p>
            </div>
        );
    }

    return (
        <div className="space-y-3">
            {allSnippets.map((item, index) => (
                <Card key={item.index} className="border-l-4 border-l-orange-500">
                    <CardContent className="p-4">
                        <div className="flex items-start justify-between gap-4">
                            <div className="flex-1">
                                <div className="font-mono text-sm bg-muted/50 rounded p-3 break-all">
                                    {item.snippet}
                                </div>
                            </div>
                            <div className="text-right flex-shrink-0">
                                <div className="text-sm text-muted-foreground mb-1">Score</div>
                                <div className="text-lg font-bold text-foreground">
                                    {item.score?.toFixed(6) || 'N/A'}
                                </div>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            ))}
        </div>
    );
};

// Data Table Component
const DataTable = ({ details, auditId }) => {
    const [expandedRows, setExpandedRows] = useState(new Set());
    if (!details || !details.items || !Array.isArray(details.items) || details.items.length === 0) {
        return (
            <div className="text-center py-12 text-muted-foreground">
                <Info className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p>No data items available</p>
            </div>
        );
    }

    const headings = details.headings || [];
    
    // Filter out specific columns based on audit type
    const filteredHeadings = headings.filter(heading => {
        if (auditId === 'network-requests') {
            // Remove endTime, protocol, and networkEndTime columns for network-requests
            if (heading.key === 'endTime' || heading.key === 'protocol' || heading.key === 'networkEndTime') {
                return false;
            }
        }
        if (auditId === 'unused-javascript' && heading.key === 'totalBytes') {
            return false; // Remove totalBytes to avoid duplication
        }
        return true;
    });

    const toggleRowExpansion = (index) => {
        const newExpandedRows = new Set(expandedRows);
        if (newExpandedRows.has(index)) {
            newExpandedRows.delete(index);
        } else {
            newExpandedRows.add(index);
        }
        setExpandedRows(newExpandedRows);
    };

    const hasExpandableData = (item, auditId) => {
        if (auditId === 'third-parties-insight') {
            // Check for subItems structure in third-parties-insight
            return item.subItems && item.subItems.items && Array.isArray(item.subItems.items) && item.subItems.items.length > 0;
        }
        if (auditId === 'third-party-summary') {
            // Check for subItems in third-party-summary (both have subItems structure)
            return item.subItems && item.subItems.items && Array.isArray(item.subItems.items) && item.subItems.items.length > 0;
        }
        if (auditId === 'cls-culprits-insight') {
            // Check for subItems structure in cls-culprits-insight
            return item.subItems && item.subItems.items && Array.isArray(item.subItems.items) && item.subItems.items.length > 0;
        }
        return false;
    };
    
    return (
        <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-sm">
                <thead>
                    <tr className="bg-muted/50 border-b border-border">
                        {filteredHeadings.map((heading, i) => (
                            <th key={i} className="text-left font-semibold p-4 whitespace-nowrap">
                                {heading.label || heading.text || `Column ${i + 1}`}
                            </th>
                        ))}
                        {/* Add custom columns for unused-javascript */}
                        {auditId === 'unused-javascript' && (
                            <>
                                <th className="text-left font-semibold p-4 whitespace-nowrap">Total Bytes</th>
                                <th className="text-left font-semibold p-4 whitespace-nowrap">Wasted Bytes</th>
                                <th className="text-left font-semibold p-4 whitespace-nowrap">Wasted %</th>
                            </>
                        )}
                        {/* Add expansion indicator column header */}
                        {details.items.some(item => hasExpandableData(item, auditId)) && (
                            <th className="text-center font-semibold p-4 w-8"></th>
                        )}
                    </tr>
                </thead>
                <tbody>
                    {details.items.map((item, i) => {
                        const isExpandable = hasExpandableData(item, auditId);
                        const isExpanded = expandedRows.has(i);
                        
                        return (
                            <React.Fragment key={i}>
                                <tr 
                                    className={`border-b border-border transition-colors ${
                                        isExpandable ? 'cursor-pointer hover:bg-primary/10' : 'hover:bg-muted/30'
                                    }`}
                                    onClick={() => isExpandable && toggleRowExpansion(i)}
                                >
                            {filteredHeadings.map((heading, j) => {
                                const value = item[heading.key];
                                let displayValue = value;

                                // Format based on value type or key patterns
                                if (heading.valueType === 'url' || (typeof value === 'string' && (value.startsWith('http') || value.includes('://')))) {
                                    displayValue = <TruncatedUrl url={value} />;
                                } else if (heading.valueType === 'timespan' || heading.valueType === 'ms' || (typeof value === 'number' && (heading.key.includes('time') || heading.key.includes('duration') || heading.key.includes('delay')))) {
                                    displayValue = <span className="font-mono">{formatTime(value)}</span>;
                                } else if (heading.valueType === 'bytes' || (typeof value === 'number' && (heading.key.includes('byte') || heading.key.includes('size') || heading.key.includes('Size')))) {
                                    displayValue = <span className="font-mono">{formatBytes(value)}</span>;
                                } else if (typeof value === 'number') {
                                    displayValue = <span className="font-mono">{formatNumber(value)}</span>;
                                } else if (typeof value === 'object' && value !== null) {
                                    if (value.text) {
                                        displayValue = value.text;
                                    } else {
                                        displayValue = (
                                            <details className="cursor-pointer">
                                                <summary className="text-xs text-muted-foreground">View Object</summary>
                                                <pre className="text-xs mt-2 p-2 bg-muted rounded max-w-xs overflow-auto">
                                                    {JSON.stringify(value, null, 2)}
                                                </pre>
                                            </details>
                                        );
                                    }
                                } else if (typeof value === 'boolean') {
                                    displayValue = (
                                        <Badge variant={value ? 'success' : 'secondary'}>
                                            {value ? 'Yes' : 'No'}
                                        </Badge>
                                    );
                                }

                                return (
                                    <td key={j} className="p-4 align-top max-w-xs">
                                        <div className="break-words">
                                            {displayValue || '-'}
                                        </div>
                                    </td>
                                );
                            })}
                            
                            {/* Add custom columns for unused-javascript */}
                            {auditId === 'unused-javascript' && (
                                <>
                                    <td className="p-4 align-top">
                                        <span className="font-mono">{formatBytes(item.totalBytes)}</span>
                                    </td>
                                    <td className="p-4 align-top">
                                        <span className="font-mono text-red-600 dark:text-red-400">
                                            {formatBytes(item.wastedBytes)}
                                        </span>
                                    </td>
                                    <td className="p-4 align-top">
                                        <Badge variant="destructive">
                                            {((item.wastedBytes / item.totalBytes) * 100).toFixed(1)}%
                                        </Badge>
                                    </td>
                                </>
                            )}
                            {/* Add expansion indicator */}
                            {isExpandable && (
                                <td className="p-4 align-top w-8">
                                    <ChevronDown className={`w-4 h-4 transition-transform ${isExpanded ? 'rotate-180' : ''}`} />
                                </td>
                            )}
                        </tr>
                        
                        {/* Expanded content row */}
                        {isExpanded && isExpandable && (
                            <tr className="bg-muted/20">
                                <td colSpan={filteredHeadings.length + (auditId === 'unused-javascript' ? 3 : 0) + (isExpandable ? 1 : 0)} className="p-0">
                                    <div className="p-4 border-t border-border/50">
                                        {auditId === 'third-parties-insight' && (
                                            <div>
                                                <h4 className="text-sm font-semibold mb-3 text-foreground">Sub-resources:</h4>
                                                {item.subItems && item.subItems.items && item.subItems.items.length > 0 ? (
                                                    <div className="overflow-x-auto">
                                                        <table className="w-full text-sm border rounded">
                                                            <thead>
                                                                <tr className="bg-muted/50">
                                                                    {details.headings?.map((heading, idx) => {
                                                                        if (heading.subItemsHeading) {
                                                                            return (
                                                                                <th key={idx} className="text-left p-3 font-medium border-b">
                                                                                    {heading.subItemsHeading.label || heading.label || 'URL'}
                                                                                </th>
                                                                            );
                                                                        }
                                                                        return null;
                                                                    }).filter(Boolean)}
                                                                </tr>
                                                            </thead>
                                                            <tbody>
                                                                {item.subItems.items.map((subItem, idx) => (
                                                                    <tr key={idx} className="hover:bg-muted/30">
                                                                        {details.headings?.map((heading, headingIdx) => {
                                                                            if (!heading.subItemsHeading) return null;
                                                                            const key = heading.subItemsHeading.key;
                                                                            const value = subItem[key];
                                                                            return (
                                                                                <td key={headingIdx} className="p-3 border-b border-border/30">
                                                                                    <div className="break-words max-w-xs">
                                                                                        {heading.subItemsHeading.valueType === 'url' || (typeof value === 'string' && value.includes('://')) ? (
                                                                                            <TruncatedUrl url={value} maxLength={50} />
                                                                                        ) : heading.subItemsHeading.valueType === 'bytes' ? (
                                                                                            <span className="font-mono">{formatBytes(value)}</span>
                                                                                        ) : heading.subItemsHeading.valueType === 'ms' || heading.valueType === 'timespan' ? (
                                                                                            <span className="font-mono">{formatTime(value)}</span>
                                                                                        ) : typeof value === 'number' ? (
                                                                                            <span className="font-mono">{formatNumber(value)}</span>
                                                                                        ) : (
                                                                                            value || '-'
                                                                                        )}
                                                                                    </div>
                                                                                </td>
                                                                            );
                                                                        }).filter(Boolean)}
                                                                    </tr>
                                                                ))}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                ) : (
                                                    <div className="text-center py-8 text-muted-foreground">
                                                        <div className="text-sm">No sub-resources available for this third party</div>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                        
                                        {auditId === 'third-party-summary' && (
                                            <div>
                                                <h4 className="text-sm font-semibold mb-3 text-foreground">Sub-resources:</h4>
                                                {item.subItems && item.subItems.items && Array.isArray(item.subItems.items) && item.subItems.items.length > 0 ? (
                                                    <div className="overflow-x-auto">
                                                        <table className="w-full text-sm border rounded">
                                                            <thead>
                                                                <tr className="bg-muted/50">
                                                                    {(() => {
                                                                        // Get all unique keys from all sub-items to show complete data
                                                                        const allKeys = new Set();
                                                                        item.subItems.items.forEach(subItem => {
                                                                            Object.keys(subItem).forEach(key => allKeys.add(key));
                                                                        });
                                                                        
                                                                        // Define preferred column order with URL first
                                                                        const orderedKeys = [
                                                                            'url',
                                                                            'transferSize',
                                                                            'mainThreadTime',
                                                                            'blockingTime',
                                                                            'tbtImpact'
                                                                        ];
                                                                        
                                                                        // Create final ordered list: preferred columns first, then any remaining
                                                                        const finalKeys = [
                                                                            ...orderedKeys.filter(key => allKeys.has(key)),
                                                                            ...Array.from(allKeys).filter(key => !orderedKeys.includes(key))
                                                                        ];
                                                                        
                                                                        return finalKeys.map(key => (
                                                                            <th key={key} className="text-left p-3 font-medium border-b">
                                                                                {key === 'url' ? 'URL' :
                                                                                 key === 'transferSize' ? 'Transfer Size' :
                                                                                 key === 'mainThreadTime' ? 'Main Thread Time' :
                                                                                 key === 'blockingTime' ? 'Blocking Time' :
                                                                                 key === 'tbtImpact' ? 'TBT Impact' :
                                                                                 key.replace(/([A-Z])/g, ' $1').replace(/^./, str => str.toUpperCase())}
                                                                            </th>
                                                                        ));
                                                                    })()}
                                                                </tr>
                                                            </thead>
                                                            <tbody>
                                                                {item.subItems.items.map((subItem, idx) => {
                                                                    // Get all unique keys and maintain consistent column order
                                                                    const allKeys = new Set();
                                                                    item.subItems.items.forEach(si => {
                                                                        Object.keys(si).forEach(key => allKeys.add(key));
                                                                    });
                                                                    
                                                                    // Use same ordering logic as headers
                                                                    const orderedKeys = [
                                                                        'url',
                                                                        'transferSize',
                                                                        'mainThreadTime',
                                                                        'blockingTime',
                                                                        'tbtImpact'
                                                                    ];
                                                                    
                                                                    const finalKeys = [
                                                                        ...orderedKeys.filter(key => allKeys.has(key)),
                                                                        ...Array.from(allKeys).filter(key => !orderedKeys.includes(key))
                                                                    ];
                                                                    
                                                                    return (
                                                                        <tr key={idx} className="hover:bg-muted/30">
                                                                            {finalKeys.map(key => {
                                                                                const value = subItem[key];
                                                                                return (
                                                                                    <td key={key} className="p-3 border-b border-border/30">
                                                                                        <div className="break-words max-w-xs">
                                                                                            {typeof value === 'string' && value.includes('://') ? (
                                                                                                <TruncatedUrl url={value} maxLength={50} />
                                                                                            ) : key.includes('Size') || key.includes('byte') ? (
                                                                                                <span className="font-mono">{formatBytes(value)}</span>
                                                                                            ) : key.includes('Time') || key.includes('time') || key.includes('Impact') ? (
                                                                                                <span className="font-mono">{formatTime(value)}</span>
                                                                                            ) : typeof value === 'number' ? (
                                                                                                <span className="font-mono">{formatNumber(value)}</span>
                                                                                            ) : typeof value === 'object' && value !== null ? (
                                                                                                value.text || value.url || String(value)
                                                                                            ) : (
                                                                                                value || '-'
                                                                                            )}
                                                                                        </div>
                                                                                    </td>
                                                                                );
                                                                            })}
                                                                        </tr>
                                                                    );
                                                                })}
                                                            </tbody>
                                                        </table>
                                                    </div>
                                                ) : (
                                                    <div className="text-center py-8 text-muted-foreground">
                                                        <div className="text-sm">No sub-resources available for this third party</div>
                                                    </div>
                                                )}
                                            </div>
                                        )}
                                    </div>
                                </td>
                            </tr>
                        )}
                    </React.Fragment>
                        );
                    })}
                </tbody>
            </table>
        </div>
    );
};

// Summary Stats Component
const SummaryStats = ({ details }) => {
    if (!details || !details.summary) return null;

    return (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6">
            {Object.entries(details.summary).map(([key, value]) => (
                <Card key={key} className="p-4">
                    <div className="text-sm text-muted-foreground capitalize">
                        {key.replace(/([A-Z])/g, ' $1').trim()}
                    </div>
                    <div className="text-2xl font-bold text-foreground">
                        {typeof value === 'number' ? formatNumber(value) : value}
                    </div>
                </Card>
            ))}
        </div>
    );
};

// Drill Down Modal Component
const DrillDownModal = ({ isOpen, onClose, title, data }) => {
    if (!isOpen) return null;

    const renderValue = (key, value) => {
        if (value === null || value === undefined) {
            return <span className="text-muted-foreground italic">N/A</span>;
        }

        // Handle arrays
        if (Array.isArray(value)) {
            if (value.length === 0) {
                return <span className="text-muted-foreground italic">Empty array</span>;
            }
            
            // If it's an array of URLs or simple items
            if (value.every(item => typeof item === 'string')) {
                return (
                    <div className="space-y-1">
                        {value.map((item, i) => (
                            <div key={i} className="text-sm">
                                {item.startsWith('http') || item.includes('://') ? (
                                    <TruncatedUrl url={item} maxLength={80} />
                                ) : (
                                    <span className="font-mono">{item}</span>
                                )}
                            </div>
                        ))}
                    </div>
                );
            }
            
            // Handle array of objects (like subItems)
            return (
                <div className="space-y-2">
                    <Badge variant="outline">{value.length} items</Badge>
                    <div className="space-y-2 max-h-40 overflow-y-auto">
                        {value.map((item, i) => (
                            <div key={i} className="border rounded p-2 bg-muted/20">
                                <div className="text-xs font-medium text-muted-foreground mb-1">
                                    Item {i + 1}
                                </div>
                                {typeof item === 'object' ? (
                                    <div className="space-y-1">
                                        {Object.entries(item).map(([subKey, subValue]) => (
                                            <div key={subKey} className="text-xs">
                                                <span className="font-medium">{subKey}:</span>{' '}
                                                {typeof subValue === 'string' && (subValue.startsWith('http') || subValue.includes('://')) ? (
                                                    <TruncatedUrl url={subValue} maxLength={60} />
                                                ) : typeof subValue === 'number' && subKey.includes('byte') ? (
                                                    <span className="font-mono">{formatBytes(subValue)}</span>
                                                ) : typeof subValue === 'number' && subKey.includes('time') ? (
                                                    <span className="font-mono">{formatTime(subValue)}</span>
                                                ) : (
                                                    <span className="font-mono">{String(subValue)}</span>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                ) : (
                                    <span className="font-mono text-xs">{String(item)}</span>
                                )}
                            </div>
                        ))}
                    </div>
                </div>
            );
        }

        // Handle objects
        if (typeof value === 'object' && value !== null) {
            // Handle special objects like entity
            if (value.text) {
                return <span className="font-medium">{value.text}</span>;
            }
            
            // Handle other objects by showing key-value pairs
            const entries = Object.entries(value);
            if (entries.length === 0) {
                return <span className="text-muted-foreground italic">Empty object</span>;
            }
            
            return (
                <div className="space-y-1">
                    {entries.map(([subKey, subValue]) => (
                        <div key={subKey} className="text-sm">
                            <span className="font-medium text-muted-foreground">{subKey}:</span>{' '}
                            {typeof subValue === 'string' && (subValue.startsWith('http') || subValue.includes('://')) ? (
                                <TruncatedUrl url={subValue} maxLength={60} />
                            ) : typeof subValue === 'number' && subKey.includes('byte') ? (
                                <span className="font-mono">{formatBytes(subValue)}</span>
                            ) : typeof subValue === 'number' && subKey.includes('time') ? (
                                <span className="font-mono">{formatTime(subValue)}</span>
                            ) : (
                                <span className="font-mono">{String(subValue)}</span>
                            )}
                        </div>
                    ))}
                </div>
            );
        }

        // Handle primitives
        if (typeof value === 'string' && (value.startsWith('http') || value.includes('://'))) {
            return <TruncatedUrl url={value} maxLength={100} />;
        }
        
        if (typeof value === 'number') {
            if (key.toLowerCase().includes('byte') || key.toLowerCase().includes('size')) {
                return <span className="font-mono">{formatBytes(value)}</span>;
            }
            if (key.toLowerCase().includes('time') || key.toLowerCase().includes('duration')) {
                return <span className="font-mono">{formatTime(value)}</span>;
            }
            return <span className="font-mono">{formatNumber(value)}</span>;
        }
        
        if (typeof value === 'boolean') {
            return (
                <Badge variant={value ? 'success' : 'secondary'}>
                    {value ? 'Yes' : 'No'}
                </Badge>
            );
        }
        
        return <span className="font-mono">{String(value)}</span>;
    };

    return (
        <div className="fixed inset-0 bg-black/50 flex items-center justify-center z-50 p-4">
            <div className="bg-background border rounded-lg shadow-lg max-w-5xl w-full max-h-[85vh] overflow-hidden">
                <div className="flex justify-between items-center p-4 border-b bg-muted/30">
                    <h3 className="text-lg font-semibold">{title}</h3>
                    <button 
                        onClick={onClose}
                        className="text-muted-foreground hover:text-foreground transition-colors"
                    >
                        <XCircle className="w-6 h-6" />
                    </button>
                </div>
                <div className="p-6 overflow-auto max-h-[70vh]">
                    {data && typeof data === 'object' ? (
                        <div className="grid gap-4">
                            {Object.entries(data).map(([key, value]) => (
                                <Card key={key} className="p-4">
                                    <div className="text-sm font-semibold text-foreground mb-3 flex items-center gap-2">
                                        <div className="w-2 h-2 bg-primary rounded-full"></div>
                                        {key.replace(/([A-Z])/g, ' $1').trim().replace(/^./, str => str.toUpperCase())}
                                    </div>
                                    <div className="ml-4">
                                        {renderValue(key, value)}
                                    </div>
                                </Card>
                            ))}
                        </div>
                    ) : (
                        <div className="text-center py-12 text-muted-foreground">
                            <Info className="w-8 h-8 mx-auto mb-2 opacity-50" />
                            <p>No detailed data available</p>
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

// Enhanced Audit Details Display Component
const AuditDetailsDisplay = ({ details, auditId }) => {
    if (!details) {
        return (
            <div className="text-center py-8 text-muted-foreground">
                <Info className="w-8 h-8 mx-auto mb-2 opacity-50" />
                <p>No detailed information available</p>
            </div>
        );
    }

    // Special handling for CLS Culprits Insight
    if (auditId === 'cls-culprits-insight') {
        return <ClsCulpritsInsight details={details} />;
    }

    const renderDetailContent = () => {
        // Handle table type
        if (details.type === 'table' && details.items && Array.isArray(details.items)) {
            return (
                <DataTable 
                    details={details} 
                    auditId={auditId}
                />
            );
        }

        // Handle opportunity type (common for performance audits)
        if (details.type === 'opportunity') {
            // Don't show est savings for unused-javascript
            const showSavings = auditId !== 'unused-javascript';
            
            return (
                <div className="space-y-4">
                    {showSavings && (details.overallSavingsMs || details.overallSavingsBytes) && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 mb-6">
                            {details.overallSavingsMs && (
                                <Card className="p-4 bg-blue-50 dark:bg-blue-950/20 border-blue-200 dark:border-blue-800">
                                    <div className="text-sm text-muted-foreground">Potential Time Savings</div>
                                    <div className="text-2xl font-bold text-blue-600 dark:text-blue-400">
                                        {formatTime(details.overallSavingsMs)}
                                    </div>
                                </Card>
                            )}
                            {details.overallSavingsBytes && (
                                <Card className="p-4 bg-green-50 dark:bg-green-950/20 border-green-200 dark:border-green-800">
                                    <div className="text-sm text-muted-foreground">Potential Size Savings</div>
                                    <div className="text-2xl font-bold text-green-600 dark:text-green-400">
                                        {formatBytes(details.overallSavingsBytes)}
                                    </div>
                                </Card>
                            )}
                        </div>
                    )}
                    {details.items && Array.isArray(details.items) && (
                        <DataTable 
                            details={details} 
                            auditId={auditId}
                        />
                    )}
                </div>
            );
        }

        // Handle list type
        if (details.type === 'list' && details.items && Array.isArray(details.items)) {
            return (
                <div className="space-y-2">
                    {details.items.map((item, i) => (
                        <div key={i} className="p-3 bg-muted/30 rounded-lg border">
                            {typeof item === 'string' ? item : (
                                <div className="font-mono text-sm">
                                    {JSON.stringify(item, null, 2)}
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            );
        }

        // Handle criticalrequestchain type
        if (details.type === 'criticalrequestchain' && details.chains) {
            return (
                <div className="space-y-4">
                    <h4 className="font-semibold text-lg">Critical Request Chains</h4>
                    {Object.entries(details.chains).map(([url, chain], i) => (
                        <div key={i} className="border rounded-lg p-4">
                            <div className="font-semibold mb-2">Chain {i + 1}</div>
                            <TruncatedUrl url={url} />
                            {chain.children && (
                                <div className="ml-4 mt-2 border-l-2 border-muted pl-4">
                                    <div className="text-sm text-muted-foreground">
                                        Children: {Object.keys(chain.children).length}
                                    </div>
                                </div>
                            )}
                        </div>
                    ))}
                </div>
            );
        }

        // Handle filmstrip type
        if (details.type === 'filmstrip' && details.items) {
            return (
                <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
                    {details.items.map((item, i) => (
                        <div key={i} className="text-center">
                            <div className="text-sm text-muted-foreground">
                                {formatTime(item.timing)}
                            </div>
                            {item.data && (
                                <img src={item.data} alt={`Screenshot at ${item.timing}ms`} className="w-full rounded" />
                            )}
                        </div>
                    ))}
                </div>
            );
        }

        // Handle debugdata type or any other structured data
        if (details.type === 'debugdata' || details.items) {
            if (details.items && Array.isArray(details.items)) {
                return <DataTable details={details} auditId={auditId} />;
            }
        }

        // Handle simple key-value pairs
        if (typeof details === 'object' && !details.type) {
            const meaningfulKeys = Object.keys(details).filter(key => 
                !['type'].includes(key) && details[key] != null
            );
            
            if (meaningfulKeys.length > 0) {
                return (
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                        {meaningfulKeys.map(key => (
                            <Card key={key} className="p-4">
                                <div className="text-sm text-muted-foreground capitalize mb-1">
                                    {key.replace(/([A-Z])/g, ' $1').trim()}
                                </div>
                                <div className="font-semibold">
                                    {typeof details[key] === 'number' ? formatNumber(details[key]) : String(details[key])}
                                </div>
                            </Card>
                        ))}
                    </div>
                );
            }
        }

        // Last resort: structured display of the data
        return (
            <div className="space-y-4">
                <div className="text-sm text-muted-foreground mb-2">
                    Data Type: <Badge variant="outline">{details.type || 'Unknown'}</Badge>
                </div>
                
                {/* Show meaningful fields in a structured way */}
                <div className="space-y-3">
                    {Object.entries(details).map(([key, value]) => {
                        if (key === 'type' || value == null) return null;
                        
                        return (
                            <div key={key} className="border rounded-lg p-3">
                                <div className="text-sm font-medium text-muted-foreground mb-1 capitalize">
                                    {key.replace(/([A-Z])/g, ' $1').trim()}
                                </div>
                                <div className="text-sm">
                                    {typeof value === 'object' ? (
                                        <details className="cursor-pointer">
                                            <summary className="text-primary hover:underline">View Details</summary>
                                            <pre className="mt-2 p-2 bg-muted rounded text-xs overflow-auto max-h-40">
                                                {JSON.stringify(value, null, 2)}
                                            </pre>
                                        </details>
                                    ) : (
                                        <span className="font-mono">{String(value)}</span>
                                    )}
                                </div>
                            </div>
                        );
                    })}
                </div>
            </div>
        );
    };

    return (
        <div className="space-y-4">
            {renderDetailContent()}
        </div>
    );
};

// Audit Display Component
const AuditDisplay = ({ audit, auditId }) => {
    if (!audit) {
        return (
            <Card className="border-dashed border-2 border-muted">
                <CardContent className="p-12 text-center">
                    <Eye className="w-12 h-12 mx-auto mb-4 text-muted-foreground opacity-50" />
                    <h3 className="text-lg font-semibold text-muted-foreground mb-2">
                        {auditId.split('-').map(word => word.charAt(0).toUpperCase() + word.slice(1)).join(' ')}
                    </h3>
                    <p className="text-muted-foreground">No data available for this audit</p>
                </CardContent>
            </Card>
        );
    }

    const severity = getAuditSeverity(audit);
    const Icon = severity.icon;

    return (
        <Card className="overflow-hidden">
            <CardHeader className="bg-muted/30 border-b">
                <div className="flex justify-between items-start gap-4">
                    <div className="flex-1">
                        <CardTitle className="text-xl mb-2 flex items-center gap-2">
                            <Icon className="w-5 h-5" />
                            {audit.title}
                        </CardTitle>
                        {audit.description && (
                            <CardDescription className="text-base leading-relaxed">
                                {audit.description}
                            </CardDescription>
                        )}
                    </div>
                    <div className="flex flex-col items-end gap-2">
                        <Badge variant={severity.variant} className="text-sm">
                            {severity.label}
                            {audit.score !== null && ` (${Math.round(audit.score * 100)})`}
                        </Badge>
                        {audit.displayValue && (
                            <div className="text-right">
                                <div className="text-2xl font-bold text-primary">
                                    {audit.displayValue}
                                </div>
                            </div>
                        )}
                        {audit.score !== null && (
                            <Progress value={audit.score * 100} className="w-24 h-2" />
                        )}
                    </div>
                </div>
            </CardHeader>
            <CardContent className="p-6">
                <SummaryStats details={audit.details} />
                
                {audit.details ? (
                    <AuditDetailsDisplay details={audit.details} auditId={auditId} />
                ) : (
                    <div className="text-center py-8 text-muted-foreground">
                        <Info className="w-8 h-8 mx-auto mb-2 opacity-50" />
                        <p>No detailed data available for this audit</p>
                    </div>
                )}
            </CardContent>
        </Card>
    );
};

// Main Component
export default function ResultDetails({ result }) {
    const [activeTab, setActiveTab] = useState('third-parties-insight');

    if (!result || !result.auditsJson) {
        return (
            <div className="container mx-auto p-6">
                <div className="text-center py-20">
                    <XCircle className="w-16 h-16 mx-auto mb-4 text-muted-foreground opacity-50" />
                    <h2 className="text-2xl font-bold mb-2">No Audit Data Available</h2>
                    <p className="text-muted-foreground mb-6">Unable to load audit information for this result.</p>
                    <Link href="/" className="text-primary hover:underline inline-flex items-center gap-2">
                        <ArrowLeft className="w-4 h-4" />
                        Return to Dashboard
                    </Link>
                </div>
            </div>
        );
    }

    const { auditsJson: audits, url, status, runId, performanceScore } = result;

    // Define all the audit tabs with their icons
    const AUDIT_TABS = [
        { id: 'third-parties-insight', label: 'Third Parties Insight', icon: Shield },
        { id: 'cls-culprits-insight', label: 'CLS Culprits Insight', icon: Layout },
        { id: 'network-server-latency', label: 'Server Latency', icon: Server },
        { id: 'unused-javascript', label: 'Unused JavaScript', icon: Code },
        { id: 'long-tasks', label: 'Long Tasks', icon: Timer },
        { id: 'network-requests', label: 'Network Requests', icon: Network },
        { id: 'bootup-time', label: 'Bootup Time', icon: Cpu },
        { id: 'render-blocking-insight', label: 'Render Blocking Insight', icon: Eye },
        { id: 'total-byte-weight', label: 'Total Byte Weight', icon: HardDrive },
        { id: 'resource-summary', label: 'Resource Summary', icon: BarChart3 },
        { id: 'third-party-summary', label: 'Third Party Summary', icon: Layers },
        { id: 'render-blocking-resources', label: 'Render Blocking Resources', icon: AlertTriangle },
        { id: 'network-rtt', label: 'Network RTT', icon: Clock }
    ];

    return (
        <div className="container mx-auto p-4 md:p-6 space-y-6">
            {/* Header */}
            <header className="space-y-4">
                <div className="flex items-center gap-4">
                    <Link 
                        href={`/runs/${runId}`} 
                        className="text-muted-foreground hover:text-foreground transition-colors"
                    >
                        <ArrowLeft className="w-6 h-6" />
                    </Link>
                    <div className="flex-1">
                        <h1 className="text-3xl font-bold text-foreground">Network & Performance Analysis</h1>
                        <p className="text-muted-foreground flex items-center gap-2 mt-1">
                            <Globe className="w-4 h-4" />
                            <TruncatedUrl url={url} maxLength={80} />
                        </p>
                    </div>
                </div>

                {/* Status Card */}
                <Card>
                    <CardContent className="p-4">
                        <div className="flex justify-between items-center">
                            <div className="flex items-center gap-3">
                                <div className="flex items-center gap-2">
                                    <span className="font-semibold">Status:</span>
                                    <Badge variant={status === 'COMPLETED' ? 'success' : 'destructive'}>
                                        {status}
                                    </Badge>
                                </div>
                            </div>
                            <div className="flex items-center gap-2">
                                <span className="font-semibold">Performance Score:</span>
                                <span className="text-3xl font-bold text-primary">
                                    {performanceScore || 'N/A'}
                                </span>
                            </div>
                        </div>
                    </CardContent>
                </Card>
            </header>

            {/* Tab Navigation */}
            <div className="space-y-4">
                <div className="flex flex-wrap gap-2 p-2 bg-muted/30 rounded-lg">
                    {AUDIT_TABS.map((tab) => (
                        <TabButton
                            key={tab.id}
                            isActive={activeTab === tab.id}
                            onClick={() => setActiveTab(tab.id)}
                            icon={tab.icon}
                        >
                            {tab.label}
                        </TabButton>
                    ))}
                </div>

                {/* Active Tab Content */}
                <div className="min-h-96">
                    <AuditDisplay 
                        audit={audits[activeTab]} 
                        auditId={activeTab}
                    />
                </div>
            </div>
        </div>
    );
} 