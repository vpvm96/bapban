// Visual theme metadata per restaurant category for LoL Champion-Card styling

export interface CategoryVisual {
  code: string;
  gradient: string;
  accentHex: string;
  ringClass: string;
  badgeClass: string;
  sigil: 'flame' | 'blade' | 'dragon' | 'crown' | 'spark' | 'bolt' | 'lotus' | 'cup';
}

const DEFAULT_VISUAL: CategoryVisual = {
  code: 'FOOD',
  gradient: 'from-[#1a2942] via-[#0e1b30] to-[#08101e]',
  accentHex: '#C89B3C',
  ringClass: 'border-[#C89B3C]/40',
  badgeClass: 'border-[#C89B3C]/40 bg-[#C89B3C]/15 text-[#F0E6D2]',
  sigil: 'spark',
};

const CATEGORY_MAP: Record<string, CategoryVisual> = {
  한식: {
    code: 'KOREAN',
    gradient: 'from-[#3a161d] via-[#1c0f1b] to-[#091222]',
    accentHex: '#E85D4A',
    ringClass: 'border-[#E85D4A]/45',
    badgeClass: 'border-[#E85D4A]/40 bg-[#E85D4A]/15 text-[#FFD3CC]',
    sigil: 'flame',
  },
  일식: {
    code: 'JAPANESE',
    gradient: 'from-[#102d42] via-[#0b1b2e] to-[#07101d]',
    accentHex: '#38BDF8',
    ringClass: 'border-[#38BDF8]/45',
    badgeClass: 'border-[#38BDF8]/40 bg-[#38BDF8]/15 text-[#CFEFFF]',
    sigil: 'blade',
  },
  중식: {
    code: 'CHINESE',
    gradient: 'from-[#421f0e] via-[#221210] to-[#091220]',
    accentHex: '#F59E0B',
    ringClass: 'border-[#F59E0B]/45',
    badgeClass: 'border-[#F59E0B]/40 bg-[#F59E0B]/15 text-[#FDE68A]',
    sigil: 'dragon',
  },
  양식: {
    code: 'WESTERN',
    gradient: 'from-[#281b44] via-[#15122b] to-[#081020]',
    accentHex: '#C084FC',
    ringClass: 'border-[#C084FC]/45',
    badgeClass: 'border-[#C084FC]/40 bg-[#C084FC]/15 text-[#EEDBFF]',
    sigil: 'crown',
  },
  분식: {
    code: 'SNACK',
    gradient: 'from-[#3d172c] via-[#1e0f20] to-[#091120]',
    accentHex: '#FB7185',
    ringClass: 'border-[#FB7185]/45',
    badgeClass: 'border-[#FB7185]/40 bg-[#FB7185]/15 text-[#FFE0E6]',
    sigil: 'spark',
  },
  패스트푸드: {
    code: 'FAST',
    gradient: 'from-[#3a280d] via-[#1e170e] to-[#08111f]',
    accentHex: '#FBBF24',
    ringClass: 'border-[#FBBF24]/45',
    badgeClass: 'border-[#FBBF24]/40 bg-[#FBBF24]/15 text-[#FEF08A]',
    sigil: 'bolt',
  },
  아시안: {
    code: 'ASIAN',
    gradient: 'from-[#0d3533] via-[#0a1f26] to-[#07101d]',
    accentHex: '#0AC8B9',
    ringClass: 'border-[#0AC8B9]/45',
    badgeClass: 'border-[#0AC8B9]/40 bg-[#0AC8B9]/15 text-[#B5FAF3]',
    sigil: 'lotus',
  },
  아시아음식: {
    code: 'ASIAN',
    gradient: 'from-[#0d3533] via-[#0a1f26] to-[#07101d]',
    accentHex: '#0AC8B9',
    ringClass: 'border-[#0AC8B9]/45',
    badgeClass: 'border-[#0AC8B9]/40 bg-[#0AC8B9]/15 text-[#B5FAF3]',
    sigil: 'lotus',
  },
  치킨: {
    code: 'CHICKEN',
    gradient: 'from-[#422006] via-[#23140b] to-[#09111f]',
    accentHex: '#FB923C',
    ringClass: 'border-[#FB923C]/45',
    badgeClass: 'border-[#FB923C]/40 bg-[#FB923C]/15 text-[#FED7AA]',
    sigil: 'flame',
  },
  카페: {
    code: 'CAFE',
    gradient: 'from-[#2f2318] via-[#1a1616] to-[#09111f]',
    accentHex: '#D4A373',
    ringClass: 'border-[#D4A373]/45',
    badgeClass: 'border-[#D4A373]/40 bg-[#D4A373]/15 text-[#F5E1CE]',
    sigil: 'cup',
  },
};

export function getCategoryVisual(category: string): CategoryVisual {
  return CATEGORY_MAP[category] ?? DEFAULT_VISUAL;
}
