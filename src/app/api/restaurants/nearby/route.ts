import { NextRequest, NextResponse } from 'next/server';
import {
  DEMO_RESTAURANTS,
  calculateDistanceMeters,
  isLikelyLunchSpot,
  mapKakaoDocumentToRestaurant,
  normalizeCategoryName,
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

interface KakaoPageResult {
  docs: KakaoPlaceDocument[];
  reachedEnd: boolean;
  totalCount: number;
}

const MAX_BROWSE_WAVE = 3;
const MAX_FILTERED_WAVE = 2;

const CATEGORY_SEARCH_CONFIG: Record<
  string,
  { keyword: string; groupCode: 'FD6' | 'CE7' }
> = {
  한식: { keyword: '한식', groupCode: 'FD6' },
  일식: { keyword: '일식', groupCode: 'FD6' },
  중식: { keyword: '중식', groupCode: 'FD6' },
  양식: { keyword: '양식', groupCode: 'FD6' },
  분식: { keyword: '분식', groupCode: 'FD6' },
  아시안: { keyword: '아시아음식', groupCode: 'FD6' },
  아시아음식: { keyword: '아시아음식', groupCode: 'FD6' },
  패스트푸드: { keyword: '패스트푸드', groupCode: 'FD6' },
  치킨: { keyword: '치킨', groupCode: 'FD6' },
  카페: { keyword: '카페', groupCode: 'CE7' },
};

function offsetCoordinate(
  centerX: number,
  centerY: number,
  northMeters: number,
  eastMeters: number
): { x: number; y: number } {
  const latDelta = northMeters / 111320;
  const lngDelta = eastMeters / (111320 * Math.cos((centerY * Math.PI) / 180));
  return {
    x: Number((centerX + lngDelta).toFixed(6)),
    y: Number((centerY + latDelta).toFixed(6)),
  };
}

function buildBrowsePoints(
  centerX: number,
  centerY: number,
  radius: number,
  wave: number
): SearchPoint[] {
  const subRadiusInner = Math.min(2000, Math.max(150, Math.round(radius * 0.48)));
  const subRadiusOuter = Math.min(2000, Math.max(150, Math.round(radius * 0.42)));

  if (wave === 0) {
    const d = Math.round(radius * 0.38);
    return [
      { x: centerX, y: centerY, radius, maxPages: 3 },
      { ...offsetCoordinate(centerX, centerY, d, 0), radius: subRadiusInner, maxPages: 2 },
      { ...offsetCoordinate(centerX, centerY, -d, 0), radius: subRadiusInner, maxPages: 2 },
      { ...offsetCoordinate(centerX, centerY, 0, d), radius: subRadiusInner, maxPages: 2 },
      { ...offsetCoordinate(centerX, centerY, 0, -d), radius: subRadiusInner, maxPages: 2 },
    ];
  }

  if (wave === 1) {
    const diag = Math.round(radius * 0.48 * Math.SQRT1_2);
    return [
      { ...offsetCoordinate(centerX, centerY, diag, diag), radius: subRadiusInner, maxPages: 3 },
      { ...offsetCoordinate(centerX, centerY, diag, -diag), radius: subRadiusInner, maxPages: 3 },
      { ...offsetCoordinate(centerX, centerY, -diag, diag), radius: subRadiusInner, maxPages: 3 },
      { ...offsetCoordinate(centerX, centerY, -diag, -diag), radius: subRadiusInner, maxPages: 3 },
    ];
  }

  if (wave === 2) {
    const outer = Math.round(radius * 0.74);
    return [
      { ...offsetCoordinate(centerX, centerY, outer, 0), radius: subRadiusOuter, maxPages: 3 },
      { ...offsetCoordinate(centerX, centerY, -outer, 0), radius: subRadiusOuter, maxPages: 3 },
      { ...offsetCoordinate(centerX, centerY, 0, outer), radius: subRadiusOuter, maxPages: 3 },
      { ...offsetCoordinate(centerX, centerY, 0, -outer), radius: subRadiusOuter, maxPages: 3 },
    ];
  }

  if (wave === 3) {
    const outerDiag = Math.round(radius * 0.76 * Math.SQRT1_2);
    return [
      { ...offsetCoordinate(centerX, centerY, outerDiag, outerDiag), radius: subRadiusOuter, maxPages: 3 },
      { ...offsetCoordinate(centerX, centerY, outerDiag, -outerDiag), radius: subRadiusOuter, maxPages: 3 },
      { ...offsetCoordinate(centerX, centerY, -outerDiag, outerDiag), radius: subRadiusOuter, maxPages: 3 },
      { ...offsetCoordinate(centerX, centerY, -outerDiag, -outerDiag), radius: subRadiusOuter, maxPages: 3 },
    ];
  }

  return [];
}

function buildFilteredPoints(
  centerX: number,
  centerY: number,
  radius: number,
  wave: number
): SearchPoint[] {
  const subRadius = Math.min(2000, Math.max(180, Math.round(radius * 0.55)));

  if (wave === 0) {
    return [{ x: centerX, y: centerY, radius, maxPages: 3 }];
  }

  if (wave === 1) {
    const d = Math.round(radius * 0.5);
    return [
      { ...offsetCoordinate(centerX, centerY, d, 0), radius: subRadius, maxPages: 2 },
      { ...offsetCoordinate(centerX, centerY, -d, 0), radius: subRadius, maxPages: 2 },
      { ...offsetCoordinate(centerX, centerY, 0, d), radius: subRadius, maxPages: 2 },
      { ...offsetCoordinate(centerX, centerY, 0, -d), radius: subRadius, maxPages: 2 },
    ];
  }

  if (wave === 2) {
    const diag = Math.round(radius * 0.62 * Math.SQRT1_2);
    return [
      { ...offsetCoordinate(centerX, centerY, diag, diag), radius: subRadius, maxPages: 2 },
      { ...offsetCoordinate(centerX, centerY, diag, -diag), radius: subRadius, maxPages: 2 },
      { ...offsetCoordinate(centerX, centerY, -diag, diag), radius: subRadius, maxPages: 2 },
      { ...offsetCoordinate(centerX, centerY, -diag, -diag), radius: subRadius, maxPages: 2 },
    ];
  }

  return [];
}

async function fetchKakaoPages(
  kakaoKey: string,
  point: SearchPoint,
  options: {
    keyword: string;
    groupCode: 'FD6' | 'CE7';
    sort: 'accuracy' | 'distance';
  }
): Promise<KakaoPageResult> {
  const docs: KakaoPlaceDocument[] = [];
  let reachedEnd = false;
  let totalCount = 0;

  for (let page = 1; page <= point.maxPages; page += 1) {
    const endpoint = options.keyword
      ? new URL('https://dapi.kakao.com/v2/local/search/keyword.json')
      : new URL('https://dapi.kakao.com/v2/local/search/category.json');

    endpoint.searchParams.set('category_group_code', options.groupCode);
    endpoint.searchParams.set('x', String(point.x));
    endpoint.searchParams.set('y', String(point.y));
    endpoint.searchParams.set('radius', String(point.radius));
    endpoint.searchParams.set('sort', options.sort);
    endpoint.searchParams.set('size', '15');
    endpoint.searchParams.set('page', String(page));

    if (options.keyword) {
      endpoint.searchParams.set('query', options.keyword);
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
    totalCount = data.meta.total_count;

    if (data.meta.is_end) {
      reachedEnd = true;
      break;
    }
  }

  return { docs, reachedEnd, totalCount };
}

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const centerX = Number(searchParams.get('x') ?? '127.027621');
  const centerY = Number(searchParams.get('y') ?? '37.497942');
  const radius = Math.min(2000, Math.max(100, Number(searchParams.get('radius') ?? '800')));
  const query = (searchParams.get('query') ?? '').trim();
  const rawCategory = (searchParams.get('category') ?? '').trim();
  const category = rawCategory && rawCategory !== '전체' ? normalizeCategoryName(rawCategory) : '';
  const wave = Math.max(0, Math.floor(Number(searchParams.get('wave') ?? '0') || 0));

  const kakaoKey = process.env.KAKAO_REST_API_KEY;

  if (!kakaoKey) {
    if (wave > 0) {
      return NextResponse.json({
        mode: 'demo',
        restaurants: [],
        wave,
        hasMore: false,
        nextWave: null,
      });
    }

    const filtered = DEMO_RESTAURANTS.filter((r) => {
      if (category && r.category !== category) return false;
      if (!query) return true;
      const q = query.toLowerCase();
      return (
        r.name.toLowerCase().includes(q) ||
        r.category.toLowerCase().includes(q) ||
        r.subCategory.toLowerCase().includes(q) ||
        r.tags.some((t) => t.toLowerCase().includes(q))
      );
    });

    return NextResponse.json({
      mode: 'demo',
      restaurants: filtered,
      wave: 0,
      hasMore: false,
      nextWave: null,
    });
  }

  try {
    const isFilteredMode = Boolean(query || category);
    const maxWave = isFilteredMode ? MAX_FILTERED_WAVE : MAX_BROWSE_WAVE;

    if (wave > maxWave) {
      return NextResponse.json({
        mode: 'kakao',
        restaurants: [],
        wave,
        hasMore: false,
        nextWave: null,
      });
    }

    const categoryConfig = category ? CATEGORY_SEARCH_CONFIG[category] : undefined;
    const groupCode: 'FD6' | 'CE7' = categoryConfig?.groupCode ?? 'FD6';

    // When both category and query are provided, combine them so Kakao searches within that category context.
    // When only category is selected (except CE7 cafe category API), query with the category keyword.
    const effectiveKeyword = query
      ? categoryConfig && !query.includes(categoryConfig.keyword)
        ? `${query}`
        : query
      : category
        ? groupCode === 'CE7'
          ? ''
          : (categoryConfig?.keyword ?? category)
        : '';

    const sort: 'accuracy' | 'distance' = query && wave === 0 ? 'accuracy' : 'distance';

    const points = isFilteredMode
      ? buildFilteredPoints(centerX, centerY, radius, wave)
      : buildBrowsePoints(centerX, centerY, radius, wave);

    const settled = await Promise.allSettled(
      points.map((point) =>
        fetchKakaoPages(kakaoKey, point, {
          keyword: effectiveKeyword,
          groupCode,
          sort,
        })
      )
    );

    const results: Restaurant[] = [];
    const seenIds = new Set<string>();
    let successCount = 0;

    for (const outcome of settled) {
      if (outcome.status !== 'fulfilled') continue;
      successCount += 1;

      for (const doc of outcome.value.docs) {
        if (seenIds.has(doc.id)) continue;
        if (!query && groupCode === 'FD6' && !isLikelyLunchSpot(doc)) continue;

        const docX = Number(doc.x);
        const docY = Number(doc.y);
        const trueDistance =
          Number.isFinite(docX) && Number.isFinite(docY) && docX !== 0 && docY !== 0
            ? calculateDistanceMeters(centerY, centerX, docY, docX)
            : Number(doc.distance) || 200;

        if (trueDistance > radius + 50) continue;

        const mapped = mapKakaoDocumentToRestaurant(doc, trueDistance);

        // When browsing by category (without free-text query), keep matching category or subCategory restaurants
        if (
          category &&
          !query &&
          groupCode === 'FD6' &&
          mapped.category !== category &&
          !mapped.subCategory.includes(category)
        ) {
          continue;
        }

        seenIds.add(doc.id);
        results.push(mapped);
      }
    }

    if (successCount === 0) {
      throw new Error('All Kakao API requests failed');
    }

    if (!query) {
      results.sort((a, b) => a.distance - b.distance);
    }

    // Determine whether additional waves can still yield new restaurants.
    // On wave 0, if the center query already returned all available places (< 45 & is_end),
    // no further spatial fan-out is needed.
    let hasMore = wave < maxWave;
    if (wave === 0 && settled[0]?.status === 'fulfilled') {
      const centerOutcome = settled[0].value;
      if (centerOutcome.reachedEnd && centerOutcome.docs.length < 45) {
        hasMore = false;
      }
    }

    return NextResponse.json(
      {
        mode: 'kakao',
        restaurants: results,
        wave,
        hasMore,
        nextWave: hasMore ? wave + 1 : null,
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
        restaurants: wave === 0 ? DEMO_RESTAURANTS : [],
        wave,
        hasMore: false,
        nextWave: null,
      },
      { status: 200 }
    );
  }
}
