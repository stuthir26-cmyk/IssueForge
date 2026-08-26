import { NextRequest, NextResponse } from 'next/server';
import {
  confirmRelation,
  createRelation,
  deleteRelation,
  getAllRelations,
} from '@/lib/storage';

export async function GET() {
  try {
    const relations = await getAllRelations();
    return NextResponse.json({ success: true, relations });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function POST(request: NextRequest) {
  try {
    const body = await request.json();
    const { issueId, relatedIssueId, relationType, confidenceScore, reason, confirmedByHuman } = body;

    if (!issueId || !relatedIssueId || !relationType) {
      return NextResponse.json(
        { success: false, error: 'issueId, relatedIssueId, and relationType are required' },
        { status: 400 }
      );
    }

    const relation = await createRelation({
      issueId,
      relatedIssueId,
      relationType,
      confidenceScore,
      reason,
      confirmedByHuman: confirmedByHuman ?? true,
    });

    return NextResponse.json({ success: true, relation }, { status: 201 });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest) {
  try {
    const body = await request.json();
    const { relationId } = body;

    if (!relationId) {
      return NextResponse.json({ success: false, error: 'relationId is required' }, { status: 400 });
    }

    const confirmed = await confirmRelation(relationId);
    if (!confirmed) {
      return NextResponse.json({ success: false, error: 'Relation not found' }, { status: 404 });
    }

    return NextResponse.json({ success: true, relation: confirmed });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest) {
  try {
    const { searchParams } = new URL(request.url);
    const relationId = searchParams.get('id');

    if (!relationId) {
      return NextResponse.json({ success: false, error: 'Relation id required' }, { status: 400 });
    }

    const deleted = await deleteRelation(relationId);
    return NextResponse.json({ success: deleted });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
