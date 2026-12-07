import { NextRequest, NextResponse } from 'next/server';
import { getSupabaseServerClient } from '@/lib/supabase-server';
import { getSessionUserId, loadAuthUserProfile } from '@/lib/auth';
import { SHOP_ITEM_MAP, isValidItemKey } from '@/lib/items';
import { getTodayKstDate } from '@/lib/daily-session';

export async function POST(request: NextRequest) {
  try {
    const userId = await getSessionUserId();
    if (!userId) {
      return NextResponse.json({ error: '로그인이 필요합니다.' }, { status: 401 });
    }

    const body = (await request.json()) as Record<string, unknown>;
    if (!isValidItemKey(body.itemKey)) {
      return NextResponse.json({ error: '존재하지 않는 아이템입니다.' }, { status: 400 });
    }

    const itemDef = SHOP_ITEM_MAP[body.itemKey];
    const supabase = getSupabaseServerClient();

    const { data: userRow } = await supabase
      .from('users')
      .select('id, points')
      .eq('id', userId)
      .maybeSingle();

    if (!userRow) {
      return NextResponse.json({ error: '계정 정보를 찾을 수 없습니다.' }, { status: 404 });
    }

    const currentPoints = Number(userRow.points) || 0;
    if (currentPoints < itemDef.price) {
      return NextResponse.json(
        { error: `포인트가 부족합니다. (필요: ${itemDef.price}P, 보유: ${currentPoints}P)` },
        { status: 400 }
      );
    }

    const now = new Date().toISOString();
    const nextPoints = currentPoints - itemDef.price;

    // Optimistic guard on current points to prevent double-spend races
    const { data: updatedUser, error: pointError } = await supabase
      .from('users')
      .update({ points: nextPoints, updated_at: now })
      .eq('id', userId)
      .eq('points', currentPoints)
      .select('id')
      .maybeSingle();

    if (pointError || !updatedUser) {
      return NextResponse.json(
        { error: '포인트 처리 중 충돌이 발생했습니다. 다시 시도해 주세요.' },
        { status: 409 }
      );
    }

    const { data: existingItem } = await supabase
      .from('user_items')
      .select('quantity')
      .eq('user_id', userId)
      .eq('item_key', itemDef.key)
      .maybeSingle();

    const nextQty = (Number(existingItem?.quantity) || 0) + 1;

    await supabase.from('user_items').upsert({
      user_id: userId,
      item_key: itemDef.key,
      quantity: nextQty,
      updated_at: now,
    });

    await supabase.from('point_transactions').insert({
      user_id: userId,
      amount: -itemDef.price,
      type: 'SHOP_PURCHASE',
      description: `${itemDef.name} 구매`,
      played_at: getTodayKstDate(),
    });

    const user = await loadAuthUserProfile(userId, true);
    return NextResponse.json({ user, purchased: itemDef.key });
  } catch {
    return NextResponse.json({ error: '아이템 구매 중 오류가 발생했습니다.' }, { status: 500 });
  }
}
