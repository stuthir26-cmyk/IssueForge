import { NextRequest, NextResponse } from 'next/server';
import { runAITriage } from '@/lib/ai-triage';

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { title, description, excludeIssueId, similarityThreshold } = body;

    if (!title && !description) {
      return NextResponse.json(
        { success: false, error: 'Title or description required for triage' },
        { status: 400 }
      );
    }

    const triageResult = await runAITriage({
      title: title || '',
      description: description || '',
      excludeIssueId,
      similarityThreshold: similarityThreshold ? parseFloat(similarityThreshold) : 0.70,
    });

    return NextResponse.json({ success: true, triage: triageResult });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
