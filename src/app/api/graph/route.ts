import { NextResponse } from 'next/server';
import { getGraphData } from '@/lib/storage';

export async function GET() {
  try {
    const graphData = await getGraphData();
    return NextResponse.json({ success: true, ...graphData });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
