import { NextResponse } from 'next/server';
import { getSessionUserId, loadAuthUserProfile } from '@/lib/auth';

export async function GET() {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ user: null });
    }
    const user = await loadAuthUserProfile(userId, true);
    return NextResponse.json({ user });
  } catch {
    return NextResponse.json({ user: null });
  }
}
