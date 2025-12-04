import ResultDetails from '@/components/ResultDetails';
import { notFound } from 'next/navigation';

async function getResult(id) {
  // This fetch call happens on the server, so we need the full URL.
  // Using localhost for development. In production, this would be the public domain.
  const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL || 'http://localhost:3000'}/api/results/${id}`, { cache: 'no-store' });

  if (!res.ok) {
    if (res.status === 404) {
      notFound();
    }
    throw new Error('Failed to fetch result');
  }
  return res.json();
}


export default async function ResultPage({ params }) {
  const { id } = await params;
  const result = await getResult(id);

  return (
    <div className="container mx-auto p-8">
      <ResultDetails result={result} />
    </div>
  );
} 