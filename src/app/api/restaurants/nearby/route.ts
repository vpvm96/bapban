import { NextRequest, NextResponse } from 'next/server';
import {
  DEMO_RESTAURANTS,
  calculateDistanceMeters,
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

interface SearchPoint {
  x: number;
  y: number;
  radius: number;
  maxPages: number;
}

async function fetchKakaoPages(
  kakaoKey: string,
  point: SearchPoint,
  query: string
): Promise<KakaoPlaceDocument[]> {
  const docs: KakaoPlaceDocument[] = [];

  for (let page = 1; page <= point.maxPages; page += 1) {
    const endpoint = query
      ? new URL('https://dapi.kakao.com/v2/local/search/keyword.json')
      : new URL('https://dapi.kakao.com/v2/local/search/category.json');

    endpoint.searchParams.set('category_group_code', 'FD6');
    endpoint.searchParams.set('x', String(point.x));
    endpoint.searchParams.set('y', String(point.y));
    endpoint.searchParams.set('radius', String(point.radius));
    endpoint.searchParams.set('sort', query ? 'accuracy' : 'distance');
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
    docs.push(...data.documents);

    if (data.meta.is_end) break;
  }

  return docs;
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const centerX = Number(searchParams.get('x') ?? '127.027621');
  const centerY = Number(searchParams.get('y') ?? '37.497942');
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
    // 1. Keyword search: query directly within the full radius from the office center
    // 2. Default browse: Kakao limits each query to 45 items (3 pages x 15), so fan out
    //    across center + N/S/E/W points to cover dense commercial districts up to 1km.
    const points: SearchPoint[] = query
      ? [{ x: centerX, y: centerY, radius, maxPages: 2 }]
      : (() => {
          const offsetMeters = Math.round(radius * 0.48);
          const subRadius = Math.min(2000, Math.round(radius * 0.58));
          const latDelta = offsetMeters / 111320;
          const lngDelta = offsetMeters / (111320 * Math.cos((centerY * Math.PI) / 180));

          return [
            { x: centerX, y: centerY, radius, maxPages: 3 },
            { x: centerX, y: centerY + latDelta, radius: subRadius, maxPages: 2 },
            { x: centerX, y: centerY - latDelta, radius: subRadius, maxPages: 2 },
            { x: centerX + lngDelta, y: centerY, radius: subRadius, maxPages: 2 },
            { x: centerX - lngDelta, y: centerY, radius: subRadius, maxPages: 2 },
          ];
        })();

    const settled = await Promise.allSettled(
      points.map((point) => fetchKakaoPages(kakaoKey, point, query))
    );

    const results: Restaurant[] = [];
    const seenIds = new Set<string>();
    let successCount = 0;

    for (const outcome of settled) {
      if (outcome.status !== 'fulfilled') continue;
      successCount += 1;

      for (const doc of outcome.value) {
        if (seenIds.has(doc.id)) continue;
        if (!query && !isLikelyLunchSpot(doc)) continue;

        // Recompute accurate distance from the office center when coordinates exist
        const docX = Number(doc.x);
        const docY = Number(doc.y);
        const trueDistance =
          Number.isFinite(docX) && Number.isFinite(docY) && docX !== 0 && docY !== 0
            ? calculateDistanceMeters(centerY, centerX, docY, docX)
            : Number(doc.distance) || 200;

        if (trueDistance > radius + 50) continue;

        seenIds.add(doc.id);
        results.push(mapKakaoDocumentToRestaurant(doc, trueDistance));
      }
    }

    if (successCount === 0) {
      throw new Error('All Kakao API requests failed');
    }

    // Sort by actual distance from the office (keyword search keeps relevance order)
    if (!query) {
      results.sort((a, b) => a.distance - b.distance);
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
