import { NextRequest, NextResponse } from 'next/server';
import {
  DEMO_RESTAURANTS,
  isLikelyLunchSpot,
  mapKakaoDocumentToRestaurant,
  type KakaoPlaceDocument,
} from '@/lib/restaurants';
import type { Restaurant } from '@/types/bapban';

interface KakaoSearchResponse {
  documents: KakaoPlaceDocument[];
  meta: {
    total_count: number;
    pageable_count: number;
    is_end: boolean;
  };
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const x = searchParams.get('x') ?? '127.027621';
  const y = searchParams.get('y') ?? '37.497942';
  const radius = Math.min(2000, Math.max(100, Number(searchParams.get('radius') ?? '1000')));
  const query = (searchParams.get('query') ?? '').trim();

  const kakaoKey = process.env.KAKAO_REST_API_KEY;

  if (!kakaoKey) {
    const filtered = query
      ? DEMO_RESTAURANTS.filter(
          (r) =>
            r.name.toLowerCase().includes(query.toLowerCase()) ||
            r.category.toLowerCase().includes(query.toLowerCase()) ||
            r.tags.some((t) => t.toLowerCase().includes(query.toLowerCase()))
        )
      : DEMO_RESTAURANTS;

    return NextResponse.json({
      mode: 'demo',
      restaurants: filtered,
    });
  }

  try {
    const results: Restaurant[] = [];
    const seenIds = new Set<string>();
    const maxPages = query ? 2 : 3;

    for (let page = 1; page <= maxPages; page += 1) {
      const endpoint = query
        ? new URL('https://dapi.kakao.com/v2/local/search/keyword.json')
        : new URL('https://dapi.kakao.com/v2/local/search/category.json');

      endpoint.searchParams.set('category_group_code', 'FD6');
      endpoint.searchParams.set('x', x);
      endpoint.searchParams.set('y', y);
      endpoint.searchParams.set('radius', String(radius));
      endpoint.searchParams.set('sort', 'distance');
      endpoint.searchParams.set('size', '15');
      endpoint.searchParams.set('page', String(page));

      if (query) {
        endpoint.searchParams.set('query', query);
      }

      const res = await fetch(endpoint.toString(), {
        headers: {
          Authorization: `KakaoAK ${kakaoKey}`,
        },
        next: { revalidate: 3600 },
      });

      if (!res.ok) {
        throw new Error(`Kakao API error: ${res.status}`);
      }

      const data = (await res.json()) as KakaoSearchResponse;
      for (const doc of data.documents) {
        if (seenIds.has(doc.id)) continue;
        if (!query && !isLikelyLunchSpot(doc)) continue;
        seenIds.add(doc.id);
        results.push(mapKakaoDocumentToRestaurant(doc));
      }

      if (data.meta.is_end) break;
    }

    return NextResponse.json(
      {
        mode: 'kakao',
        restaurants: results,
      },
      {
        headers: {
          'Cache-Control': 'public, s-maxage=1800, stale-while-revalidate=3600',
        },
      }
    );
  } catch {
    return NextResponse.json(
      {
        mode: 'demo',
        error: '카카오 API 호출에 실패하여 기본 식당 목록을 표시합니다.',
        restaurants: DEMO_RESTAURANTS,
      },
      { status: 200 }
    );
  }
}
