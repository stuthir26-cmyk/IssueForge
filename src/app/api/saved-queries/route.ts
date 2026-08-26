import { NextRequest, NextResponse } from 'next/server';
import { getSavedQueries, saveSavedQuery } from '@/lib/storage';

export async function GET() {
  try {
    const queries = await getSavedQueries();
    return NextResponse.json({ success: true, queries });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { name, description, queryJson } = body;

    if (!name || !queryJson) {
      return NextResponse.json(
        { success: false, error: 'Name and queryJson are required' },
        { status: 400 }
      );
    }

    const saved = await saveSavedQuery({
      name,
      description,
      queryJson,
      isPreset: false,
    });

    return NextResponse.json({ success: true, query: saved }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
