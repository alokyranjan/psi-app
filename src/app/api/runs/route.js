import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma';
import Papa from 'papaparse';

export async function GET() {
  try {
    const runs = await prisma.run.findMany({
      orderBy: {
        createdAt: 'desc',
      },
      include: {
        results: {
          select: {
            status: true,
          },
        },
      },
    });
    return NextResponse.json(runs);
  } catch (error) {
    console.error('Error fetching runs:', error);
    return NextResponse.json({ error: 'An error occurred while fetching runs.' }, { status: 500 });
  }
}

export async function POST(request) {
  try {
    const formData = await request.formData();
    const file = formData.get('file');

    if (!file) {
      return NextResponse.json({ error: 'No file uploaded.' }, { status: 400 });
    }

    const fileText = await file.text();

    // Use Papaparse to parse the CSV
    const parsed = Papa.parse(fileText, {
      header: true,
      skipEmptyLines: true,
    });
    
    const data = parsed.data;

    if (data.length === 0) {
      return NextResponse.json({ error: 'CSV file is empty or invalid.' }, { status: 400 });
    }

    // Find the header that contains 'url', case-insensitively. This is more robust.
    const headers = Object.keys(data[0]);
    const urlHeader = headers.find(h => h.toLowerCase().includes('url'));

    if (!urlHeader) {
      return NextResponse.json({ error: "Could not find a column containing 'URL' in the CSV." }, { status: 400 });
    }

    const urls = data.map(row => row[urlHeader]).filter(Boolean);

    if (urls.length === 0) {
      return NextResponse.json({ error: 'No URLs found in the specified URL column.' }, { status: 400 });
    }

    // Create a new Run in the database
    const run = await prisma.run.create({
      data: {
        results: {
          create: urls.map(url => ({
            url: url,
            status: 'PENDING',
          })),
        },
      },
      include: {
        results: true, // Include the created results in the response
      }
    });

    // TODO: In the next step, we will trigger the background processing for each URL.

    return NextResponse.json(run);

  } catch (error) {
    console.error('Error creating run:', error);
    return NextResponse.json({ error: 'An error occurred while processing the file.' }, { status: 500 });
  }
} 