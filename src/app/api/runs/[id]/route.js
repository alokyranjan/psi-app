import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET(request, { params }) {
  const { id } = await params;
  const url = new URL(request.url);
  const includeResults = url.searchParams.get('includeResults') !== 'false';
  const page = parseInt(url.searchParams.get('page') || '1');
  const pageSize = parseInt(url.searchParams.get('pageSize') || '1000'); // Default 1000 for large datasets

  try {
    const runId = parseInt(id, 10);
    
    // First get the run without results for faster initial load
    const run = await prisma.run.findUnique({
      where: {
        id: runId,
      },
      // Don't include results initially to avoid timeout
    });

    if (!run) {
      return NextResponse.json({ error: 'Run not found' }, { status: 404 });
    }

    let results = [];
    let totalResults = 0;
    
    if (includeResults) {
      // Get paginated results with timeout protection
      try {
        // First get all results without pagination to sort properly
        const allResults = await Promise.race([
          prisma.psiResult.findMany({
            where: {
              runId: runId,
            },
            orderBy: [
              { url: 'asc' }, // Only sort by URL, we'll handle status priority in code
            ],
            // Only select essential fields for performance
            select: {
              id: true,
              url: true,
              status: true,
              performanceScore: true,
              speedIndex: true,
              largestContentfulPaint: true,
              cumulativeLayoutShift: true,
              totalBlockingTime: true,
              runId: true,
              // Don't include auditsJson in list view for performance
            },
          }),
          // Timeout after 30 seconds
          new Promise((_, reject) => 
            setTimeout(() => reject(new Error('Query timeout')), 30000)
          ),
        ]);

        // Sort by status priority: PROCESSING -> PENDING -> FAILED -> COMPLETED
        const statusPriority = {
          'PROCESSING': 1,
          'PENDING': 2,
          'FAILED': 3,
          'COMPLETED': 4,
          'CANCELLED': 5
        };

        const sortedResults = allResults.sort((a, b) => {
          const priorityA = statusPriority[a.status] || 6;
          const priorityB = statusPriority[b.status] || 6;
          if (priorityA !== priorityB) {
            return priorityA - priorityB;
          }
          // If same status, sort by URL
          return a.url.localeCompare(b.url);
        });

        // Apply pagination to sorted results
        totalResults = sortedResults.length;
        results = sortedResults.slice(
          (page - 1) * pageSize,
          page * pageSize
        );
      } catch (queryError) {
        console.error(`Query timeout for run ${id}, falling back to basic data:`, queryError);
        // Return run without results if query times out
        results = [];
      }
    }

    const response = {
      ...run,
      results,
      pagination: includeResults ? {
        page,
        pageSize,
        totalResults,
        totalPages: Math.ceil(totalResults / pageSize),
        hasMore: page * pageSize < totalResults,
      } : null,
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error(`Error fetching run ${id}:`, error);
    
    // If it's a timeout error, try to return basic run info at least
    if (error.code === 'P1008' || error.message.includes('timeout')) {
      try {
        const basicRun = await prisma.run.findUnique({
          where: { id: parseInt(id, 10) },
        });
        
        if (basicRun) {
          return NextResponse.json({
            ...basicRun,
            results: [],
            error: 'Results temporarily unavailable due to large dataset. Please try the refresh button.',
            pagination: null,
          });
        }
      } catch (basicError) {
        console.error('Failed to get basic run info:', basicError);
      }
    }
    
    return NextResponse.json({ 
      error: 'Database timeout - please try refreshing or contact support for large datasets.' 
    }, { status: 500 });
  }
} 