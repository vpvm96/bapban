import { NextRequest, NextResponse } from 'next/server';

interface LocationResult {
  name: string;
  address: string;
  x: number;
  y: number;
}

const PRESET_LOCATIONS: LocationResult[] = [
  { name: '강남역', address: '서울 강남구 강남대로 396', x: 127.027621, y: 37.497942 },
  { name: '역삼역', address: '서울 강남구 테헤란로 156', x: 127.036377, y: 37.500622 },
  { name: '선릉역', address: '서울 강남구 테헤란로 340', x: 127.048962, y: 37.504487 },
  { name: '삼성역', address: '서울 강남구 테헤란로 538', x: 127.06316, y: 37.508844 },
  { name: '판교역', address: '경기 성남시 분당구 판교역로 160', x: 127.111202, y: 37.394761 },
  { name: '성수역', address: '서울 성동구 아차산로 100', x: 127.055961, y: 37.544581 },
  { name: '여의도역', address: '서울 영등포구 의사당대로 101', x: 126.924191, y: 37.521624 },
  { name: '광화문역', address: '서울 종로구 세종대로 172', x: 126.976812, y: 37.571648 },
  { name: '을지로입구역', address: '서울 중구 을지로 42', x: 126.982618, y: 37.566014 },
  { name: '홍대입구역', address: '서울 마포구 양화로 160', x: 126.923778, y: 37.557527 },
  { name: '구로디지털단지역', address: '서울 구로구 도림천로 477', x: 126.901401, y: 37.485266 },
  { name: '가산디지털단지역', address: '서울 금천구 벚꽃로 309', x: 126.882343, y: 37.481072 },
];

export async function GET(request: NextRequest) {
  const { searchParams } = new URL(request.url);
  const query = (searchParams.get('query') ?? '').trim();

  if (!query) {
    return NextResponse.json({ mode: 'preset', locations: PRESET_LOCATIONS });
  }

  const kakaoKey = process.env.KAKAO_REST_API_KEY;
  if (!kakaoKey) {
    const matched = PRESET_LOCATIONS.filter(
      (loc) => loc.name.includes(query) || loc.address.includes(query)
    );
    return NextResponse.json({
      mode: 'preset',
      locations: matched.length > 0 ? matched : PRESET_LOCATIONS,
    });
  }

  try {
    const endpoint = new URL('https://dapi.kakao.com/v2/local/search/keyword.json');
    endpoint.searchParams.set('query', query);
    endpoint.searchParams.set('size', '8');

    const res = await fetch(endpoint.toString(), {
      headers: { Authorization: `KakaoAK ${kakaoKey}` },
    });

    if (!res.ok) {
      throw new Error(`Kakao geocode error: ${res.status}`);
    }

    const data = (await res.json()) as {
      documents: Array<{
        place_name: string;
        road_address_name: string;
        address_name: string;
        x: string;
        y: string;
      }>;
    };

    const locations: LocationResult[] = data.documents.map((doc) => ({
      name: doc.place_name,
      address: doc.road_address_name || doc.address_name,
      x: Number(doc.x),
      y: Number(doc.y),
    }));

    return NextResponse.json({ mode: 'kakao', locations });
  } catch {
    return NextResponse.json({ mode: 'preset', locations: PRESET_LOCATIONS });
  }
}
