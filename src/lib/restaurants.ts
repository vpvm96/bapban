import type { Restaurant } from '@/types/bapban';

export interface KakaoPlaceDocument {
  id: string;
  place_name: string;
  category_name: string;
  distance: string;
  x?: string;
  y?: string;
  road_address_name: string;
  address_name: string;
  phone: string;
  place_url: string;
}

const EXCLUDED_KEYWORDS = ['호프', '요리주점', '술집', '바(BAR)', '칵테일', '와인바', '포장마차', '이자카야'];

export function isLikelyLunchSpot(place: KakaoPlaceDocument): boolean {
  const category = place.category_name || '';
  return !EXCLUDED_KEYWORDS.some((kw) => category.includes(kw));
}

export function calculateDistanceMeters(
  lat1: number,
  lng1: number,
  lat2: number,
  lng2: number
): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return Math.round(2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

export const DEFAULT_FOOD_CATEGORIES = [
  '전체',
  '한식',
  '일식',
  '중식',
  '양식',
  '분식',
  '아시안',
  '패스트푸드',
  '치킨',
  '카페',
] as const;

export function normalizeCategoryName(rawCategory?: string): string {
  const trimmed = (rawCategory || '').trim();
  if (!trimmed) return '기타';
  if (trimmed === '아시아음식') return '아시안';
  return trimmed;
}

export function mapKakaoDocumentToRestaurant(
  doc: KakaoPlaceDocument,
  overrideDistance?: number
): Restaurant {
  const parts = (doc.category_name || '')
    .split(' > ')
    .map((p) => p.trim())
    .filter(Boolean);

  const category = normalizeCategoryName(parts[1] ?? parts[0]);
  const subCategory = parts[2] ?? category;
  const distance =
    typeof overrideDistance === 'number' && Number.isFinite(overrideDistance)
      ? overrideDistance
      : Number(doc.distance) || 200;
  const walkMinutes = Math.max(1, Math.ceil(distance / 65));

  const rawTags = new Set<string>([category]);
  if (subCategory && subCategory !== category) {
    subCategory.split(',').forEach((t) => {
      const trimmed = t.trim();
      if (trimmed) rawTags.add(trimmed);
    });
  }
  if (walkMinutes <= 5) {
    rawTags.add('도보5분');
  } else if (walkMinutes >= 10) {
    rawTags.add('조금멀음');
  }

  return {
    id: doc.id,
    name: doc.place_name,
    category,
    subCategory,
    tags: Array.from(rawTags).slice(0, 4),
    distance,
    walkMinutes,
    address: doc.road_address_name || doc.address_name || '',
    phone: doc.phone || undefined,
    mapUrl: doc.place_url,
  };
}

// Fallback demo dataset used when KAKAO_REST_API_KEY is not configured yet
export const DEMO_RESTAURANTS: Restaurant[] = [
  {
    id: 'demo-1',
    name: '역삼 가마솥 국밥',
    category: '한식',
    subCategory: '국밥',
    tags: ['한식', '국밥', '국물', '도보5분'],
    distance: 180,
    walkMinutes: 3,
    address: '서울 강남구 테헤란로 123',
    mapUrl: 'https://map.kakao.com/?q=국밥',
  },
  {
    id: 'demo-2',
    name: '카츠야 프리미엄 돈까스',
    category: '일식',
    subCategory: '돈까스',
    tags: ['일식', '돈까스', '바삭', '도보5분'],
    distance: 240,
    walkMinutes: 4,
    address: '서울 강남구 테헤란로 145',
    mapUrl: 'https://map.kakao.com/?q=돈까스',
  },
  {
    id: 'demo-3',
    name: '불향 직화 제육쌈밥',
    category: '한식',
    subCategory: '제육볶음',
    tags: ['한식', '제육', '매콤', '도보5분'],
    distance: 210,
    walkMinutes: 4,
    address: '서울 강남구 테헤란로 151',
    mapUrl: 'https://map.kakao.com/?q=제육쌈밥',
  },
  {
    id: 'demo-4',
    name: '하카타 멘야 라멘',
    category: '일식',
    subCategory: '라멘',
    tags: ['일식', '라멘', '면', '국물'],
    distance: 310,
    walkMinutes: 5,
    address: '서울 강남구 역삼로 22',
    mapUrl: 'https://map.kakao.com/?q=라멘',
  },
  {
    id: 'demo-5',
    name: '홍콩반점 중화요리',
    category: '중식',
    subCategory: '짜장·짬뽕',
    tags: ['중식', '면', '국물', '도보5분'],
    distance: 290,
    walkMinutes: 5,
    address: '서울 강남구 테헤란로 168',
    mapUrl: 'https://map.kakao.com/?q=중화요리',
  },
  {
    id: 'demo-6',
    name: '라화쿵부 마라탕',
    category: '중식',
    subCategory: '마라탕',
    tags: ['중식', '마라탕', '매콤', '국물'],
    distance: 360,
    walkMinutes: 6,
    address: '서울 강남구 테헤란로 172',
    mapUrl: 'https://map.kakao.com/?q=마라탕',
  },
  {
    id: 'demo-7',
    name: '그린볼 포케 & 샐러드',
    category: '양식',
    subCategory: '샐러드·포케',
    tags: ['양식', '샐러드', '가볍게', '도보5분'],
    distance: 140,
    walkMinutes: 3,
    address: '서울 강남구 테헤란로 110',
    mapUrl: 'https://map.kakao.com/?q=포케',
  },
  {
    id: 'demo-8',
    name: '스시로 오마카세 런치',
    category: '일식',
    subCategory: '초밥',
    tags: ['일식', '초밥', '깔끔'],
    distance: 420,
    walkMinutes: 7,
    address: '서울 강남구 강남대로 302',
    mapUrl: 'https://map.kakao.com/?q=초밥',
  },
  {
    id: 'demo-9',
    name: '할매 손칼국수 & 보쌈',
    category: '한식',
    subCategory: '칼국수',
    tags: ['한식', '칼국수', '면', '국물'],
    distance: 280,
    walkMinutes: 5,
    address: '서울 강남구 역삼로 41',
    mapUrl: 'https://map.kakao.com/?q=칼국수',
  },
  {
    id: 'demo-10',
    name: '다운타우너 수제버거',
    category: '패스트푸드',
    subCategory: '수제버거',
    tags: ['양식', '버거', '간편'],
    distance: 390,
    walkMinutes: 6,
    address: '서울 강남구 테헤란로 199',
    mapUrl: 'https://map.kakao.com/?q=수제버거',
  },
  {
    id: 'demo-11',
    name: '사이공 포 쌀국수',
    category: '아시안',
    subCategory: '쌀국수',
    tags: ['아시안', '면', '국물', '해장'],
    distance: 250,
    walkMinutes: 4,
    address: '서울 강남구 테헤란로 133',
    mapUrl: 'https://map.kakao.com/?q=쌀국수',
  },
  {
    id: 'demo-12',
    name: '의정부 원조 부대찌개',
    category: '한식',
    subCategory: '부대찌개',
    tags: ['한식', '찌개', '국물', '단체가능'],
    distance: 330,
    walkMinutes: 6,
    address: '서울 강남구 역삼로 58',
    mapUrl: 'https://map.kakao.com/?q=부대찌개',
  },
  {
    id: 'demo-13',
    name: '트러플 크림 파스타 하우스',
    category: '양식',
    subCategory: '파스타',
    tags: ['양식', '파스타', '면'],
    distance: 450,
    walkMinutes: 7,
    address: '서울 강남구 강남대로 350',
    mapUrl: 'https://map.kakao.com/?q=파스타',
  },
  {
    id: 'demo-14',
    name: '통돼지 김치찌개 전문점',
    category: '한식',
    subCategory: '김치찌개',
    tags: ['한식', '김치찌개', '국물', '도보5분'],
    distance: 190,
    walkMinutes: 3,
    address: '서울 강남구 테헤란로 118',
    mapUrl: 'https://map.kakao.com/?q=김치찌개',
  },
  {
    id: 'demo-15',
    name: '명동 즉석 떡볶이 & 김밥',
    category: '분식',
    subCategory: '분식',
    tags: ['분식', '매콤', '도보5분'],
    distance: 160,
    walkMinutes: 3,
    address: '서울 강남구 테헤란로 105',
    mapUrl: 'https://map.kakao.com/?q=분식',
  },
  {
    id: 'demo-16',
    name: '본격 숯불 닭갈비 덮밥',
    category: '한식',
    subCategory: '덮밥',
    tags: ['한식', '덮밥', '든든', '도보5분'],
    distance: 270,
    walkMinutes: 5,
    address: '서울 강남구 역삼로 19',
    mapUrl: 'https://map.kakao.com/?q=닭갈비덮밥',
  },
  {
    id: 'demo-17',
    name: '방콕 익스프레스 팟타이',
    category: '아시안',
    subCategory: '태국음식',
    tags: ['아시안', '면', '이색'],
    distance: 410,
    walkMinutes: 7,
    address: '서울 강남구 테헤란로 210',
    mapUrl: 'https://map.kakao.com/?q=팟타이',
  },
  {
    id: 'demo-18',
    name: '소바공방 냉모밀 & 텐동',
    category: '일식',
    subCategory: '소바·텐동',
    tags: ['일식', '면', '튀김'],
    distance: 340,
    walkMinutes: 6,
    address: '서울 강남구 역삼로 63',
    mapUrl: 'https://map.kakao.com/?q=텐동',
  },
];
