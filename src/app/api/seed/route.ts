import { NextResponse } from 'next/server';
import { resetSeedData } from '@/lib/storage';

export async function POST() {
  try {
    const store = await resetSeedData();
    return NextResponse.json({
      success: true,
      message: 'Demo dataset successfully reset with 15 realistic engineering bugs and duplicate pairs.',
      counts: {
        issues: store.issues.length,
        relations: store.relations.length,
        users: store.users.length,
        labels: store.labels.length,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ success: false, error: error.message }, { status: 500 });
  }
}
