import { NextRequest, NextResponse } from 'next/server';
import { toggleVote } from '@/lib/storage';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { issueId, userId } = body;

    if (!issueId || !userId) {
      return NextResponse.json(
        { success: false, error: 'issueId and userId are required' },
        { status: 400 }
      );
    }

    const result = await toggleVote(issueId, userId);
    return NextResponse.json({ success: true, ...result });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
