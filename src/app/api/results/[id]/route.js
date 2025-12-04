import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';

export async function GET(request, { params }) {
  const { id } = await params;

  try {
    const result = await prisma.psiResult.findUnique({
      where: {
        id: parseInt(id, 10),
      },
    });

    if (!result) {
      return NextResponse.json({ error: 'Result not found' }, { status: 404 });
    }

    return NextResponse.json(result);
  } catch (error) {
    console.error(`Error fetching result ${id}:`, error);
    return NextResponse.json({ error: 'An error occurred while fetching the result.' }, { status: 500 });
  }
} 