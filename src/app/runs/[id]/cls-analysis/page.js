import { notFound } from 'next/navigation';
import prisma from '@/lib/prisma';
import ClsAnalysis from '@/components/ClsAnalysis';

export default async function ClsAnalysisPage({ params }) {
  const resolvedParams = await params;
  const runId = parseInt(resolvedParams.id);

  if (isNaN(runId)) {
    notFound();
  }

  // Fetch the run and all its results
  const run = await prisma.run.findUnique({
    where: { id: runId },
    include: {
      results: {
        where: {
          status: 'COMPLETED',
          auditsJson: { not: null }
        }
      }
    }
  });

  if (!run) {
    notFound();
  }

  return (
    <div className="container mx-auto py-8 px-4">
      <div className="mb-8">
        <h1 className="text-3xl font-bold mb-2">CLS Culprits Analysis</h1>
        <p className="text-muted-foreground">
          Run #{run.id} • {new Date(run.createdAt).toLocaleDateString()} • {run.results.length} sites analyzed
        </p>
      </div>
      
      <ClsAnalysis runId={runId} results={run.results} />
    </div>
  );
} 