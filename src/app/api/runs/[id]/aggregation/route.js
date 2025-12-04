import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET(request, { params }) {
  const { id } = await params;

  try {
    const runId = parseInt(id, 10);
    
    // Get basic run info
    const run = await prisma.run.findUnique({
      where: { id: runId },
    });

    if (!run) {
      return NextResponse.json({ error: 'Run not found' }, { status: 404 });
    }

    // Get total count of all results
    const totalResults = await prisma.psiResult.count({
      where: { runId: runId },
    });

    // Get all completed results for aggregation (without pagination)
    const completedResults = await Promise.race([
      prisma.psiResult.findMany({
        where: {
          runId: runId,
          status: 'COMPLETED',
          performanceScore: { not: null },
        },
        select: {
          performanceScore: true,
          speedIndex: true,
          largestContentfulPaint: true,
          cumulativeLayoutShift: true,
          totalBlockingTime: true,
        },
      }),
      // Timeout after 30 seconds
      new Promise((_, reject) => 
        setTimeout(() => reject(new Error('Aggregation query timeout')), 30000)
      ),
    ]);

    const response = {
      runId,
      totalResults,
      completedCount: completedResults.length,
      completedResults,
    };

    return NextResponse.json(response);
  } catch (error) {
    console.error(`Error fetching aggregation for run ${id}:`, error);
    
    // Return basic info even if aggregation fails
    try {
      const basicRun = await prisma.run.findUnique({
        where: { id: parseInt(id, 10) },
      });
      
      const totalResults = await prisma.psiResult.count({
        where: { runId: parseInt(id, 10) },
      });
      
      if (basicRun) {
        return NextResponse.json({
          runId: parseInt(id, 10),
          totalResults,
          completedCount: 0,
          completedResults: [],
          error: 'Aggregation data temporarily unavailable due to large dataset.',
        });
      }
    } catch (basicError) {
      console.error('Failed to get basic aggregation info:', basicError);
    }
    
    return NextResponse.json({ 
      error: 'Failed to fetch aggregation data' 
    }, { status: 500 });
  }
} 