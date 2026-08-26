import { NextResponse } from 'next/server';
import { getLabels } from '@/lib/storage';

export async function GET() {
  try {
    const labels = await getLabels();
    return NextResponse.json({ success: true, labels });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
