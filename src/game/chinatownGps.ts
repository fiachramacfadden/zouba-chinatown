/**
 * Real-world GPS coordinates across Chinatown, Singapore!
 * Origin (1.28098, 103.84452) sits right at the iconic South Bridge Rd / Maxwell Rd / Neil Rd Y-junction
 * between Maxwell Food Centre (SE) and Buddha Tooth Relic Temple (NW).
 * Coordinate frame: +Z = North, -X = East, +Y = Up (matches 3d-tiles-renderer ReorientationPlugin!).
 */

export const CHINATOWN_ORIGIN = {
  lat: 1.28098,
  lng: 103.84452,
};

export const SOUTH_BRIDGE_YAW = -0.52;

// Exact surveyed transform of Maxwell Food Centre from real Singapore OSM polygon
export const MAXWELL_CENTER_X = -24.5;
export const MAXWELL_CENTER_Z = -69.4;
export const MAXWELL_ROT_Y = 0.721;

export function maxwellLocalToWorldXZ(lx: number, lz: number): { x: number; z: number } {
  const c = Math.cos(MAXWELL_ROT_Y);
  const s = Math.sin(MAXWELL_ROT_Y);
  return {
    x: MAXWELL_CENTER_X + lx * c + lz * s,
    z: MAXWELL_CENTER_Z - lx * s + lz * c,
  };
}

export function worldToMaxwellLocalXZ(x: number, z: number): { lx: number; lz: number } {
  const dx = x - MAXWELL_CENTER_X;
  const dz = z - MAXWELL_CENTER_Z;
  const c = Math.cos(MAXWELL_ROT_Y);
  const s = Math.sin(MAXWELL_ROT_Y);
  return {
    lx: dx * c - dz * s,
    lz: dx * s + dz * c,
  };
}

const METERS_PER_DEG_LAT = 110574;
const METERS_PER_DEG_LNG = 111320 * Math.cos((CHINATOWN_ORIGIN.lat * Math.PI) / 180);

export function gpsToLocalXZ(lat: number, lng: number): { x: number; z: number } {
  const x = -(lng - CHINATOWN_ORIGIN.lng) * METERS_PER_DEG_LNG;
  const z = (lat - CHINATOWN_ORIGIN.lat) * METERS_PER_DEG_LAT;
  return { x, z };
}

export function localXZToGps(x: number, z: number): { lat: number; lng: number } {
  const lat = CHINATOWN_ORIGIN.lat + z / METERS_PER_DEG_LAT;
  const lng = CHINATOWN_ORIGIN.lng - x / METERS_PER_DEG_LNG;
  return { lat, lng };
}

function maxwellLocalToGps(lx: number, lz: number): { lat: number; lng: number } {
  const { x, z } = maxwellLocalToWorldXZ(lx, lz);
  return localXZToGps(x, z);
}

export type SpotKind = 'npc' | 'stall' | 'vehicle' | 'seat' | 'landmark' | 'prop';

export interface ChinatownSpot {
  id: string;
  kind: SpotKind;
  name: string;
  cnName: string;
  lat: number;
  lng: number;
  heading?: number;
  radius: number;
  vocabIds: string[];
  menuVocabIds?: string[];
  persona?: string;
  colorVocabId?: string;
  vehicleColor?: string;
  isTaxi?: boolean;
  isSports?: boolean;
  /** Private car body (sedan.ts fleet style) for drivable non-taxi spots: what Singapore really parks. */
  carStyle?: 'sedan' | 'premium' | 'suv' | 'mpv' | 'hatch' | 'van';
  /** a story character's fixed design (peopleLook.ts hongleLook) */
  look?: 'hongle' | 'teacher';
  isFemaleNpc?: boolean;
  outfitIndex?: number;
  plate?: string;
  /** Ambient traffic car with someone at the wheel (F asks them to 下车). */
  occupied?: boolean;
  driverName?: string;
}

export const CHINATOWN_SPOTS: ChinatownSpot[] = [
  // =====================================================
  // 1. INSIDE WALKABLE MAXWELL FOOD CENTRE!
  // =====================================================
  {
    id: 'stall-tiantian',
    kind: 'stall',
    name: 'Tian Tian Hainanese Chicken Rice · #10',
    cnName: '天天海南鸡饭 · 麦士威10号档',
    ...maxwellLocalToGps(-10.3, 23.35),
    radius: 6.5,
    vocabIds: ['jifan', 'shui'],
    menuVocabIds: ['jifan', 'mian', 'kafei', 'cha', 'shui'],
    persona: 'World-famous Tian Tian Hainanese Chicken Rice chef chopping poached chicken inside Maxwell Food Centre.',
  },
  {
    id: 'stall-roast',
    kind: 'stall',
    name: 'Fu Shun Cantonese Roast Duck & Noodle · #12',
    cnName: '福顺烧腊云吞面 · 麦士威12号档',
    ...maxwellLocalToGps(10.3, 23.35),
    radius: 6.5,
    vocabIds: ['mian', 'jifan'],
    menuVocabIds: ['mian', 'jifan', 'cha', 'shui'],
    persona: 'Cantonese roast master glazing roast duck and char siu over sizzling noodles inside Maxwell Food Centre.',
  },
  {
    id: 'stall-kopi',
    kind: 'stall',
    name: 'Maxwell Nanyang Kopi & Teh · #18',
    cnName: '麦士威南洋传统咖啡茶室 · 18号档',
    ...maxwellLocalToGps(-10.3, 8.85),
    radius: 6.5,
    vocabIds: ['kafei', 'cha', 'shui'],
    menuVocabIds: ['kafei', 'cha', 'shui', 'jifan'],
    persona: 'Warm kopitiam auntie pulling thick Nanyang kopi and teh tarik inside Maxwell Food Centre.',
  },
  {
    id: 'seat-maxwell',
    kind: 'seat',
    name: 'Maxwell Hawker Table & Stool',
    cnName: '麦士威熟食中心圆桌座位 (坐)',
    ...maxwellLocalToGps(-4.55, 25.1),
    radius: 5.5,
    vocabIds: ['zuo', 'zhan'],
  },

  // =====================================================
  // 2. DRIVABLE CLEARCOAT CARS ALONG REAL SOUTH BRIDGE RD!
  // =====================================================
  {
    id: 'car-blue-taxi',
    kind: 'vehicle',
    name: 'ComfortDelGro Blue Taxi',
    cnName: '康福德高蓝色出租车 (车)',
    ...localXZToGps(-13.8, 12.5),
    heading: 2.56,
    radius: 7,
    vocabIds: ['che', 'kaiche'],
    colorVocabId: 'lan',
    vehicleColor: '#0284c7',
    isTaxi: true,
    plate: 'SHC 8821A',
  },
  {
    id: 'car-red-gt',
    kind: 'vehicle',
    name: 'Red Saloon (Sago & Smith St)',
    cnName: '红色轿车 · 硕莪街 (车)',
    ...localXZToGps(-44.5, 68.0),
    heading: 2.60,
    radius: 7.5,
    vocabIds: ['che', 'kaiche'],
    colorVocabId: 'hong',
    vehicleColor: '#8e1b1b',
    carStyle: 'sedan',
    plate: 'SGP 4000Z',
  },
  {
    id: 'car-yellow-taxi',
    kind: 'vehicle',
    name: 'CityCab Yellow Taxi (Sri Mariamman)',
    cnName: '黄色出租车 · 马里安曼 (车)',
    ...localXZToGps(-96.0, 158.0),
    heading: 2.60,
    radius: 7.5,
    vocabIds: ['che', 'kaiche'],
    colorVocabId: 'huang',
    vehicleColor: '#eab308',
    isTaxi: true,
    plate: 'SHB 4018G',
  },
  {
    id: 'car-black-boatquay',
    kind: 'vehicle',
    name: 'Black MPV (Pagoda St)',
    cnName: '黑色商务车 · 宝塔街 (车)',
    ...localXZToGps(-124.0, 206.0),
    heading: 2.60,
    radius: 7.5,
    vocabIds: ['che', 'kaiche'],
    vehicleColor: '#17181b',
    carStyle: 'mpv',
    plate: 'SGR 8888X',
  },
  {
    id: 'car-white-civic',
    kind: 'vehicle',
    name: 'White SUV (Jamae Mosque)',
    cnName: '白色SUV · 詹美回教堂 (车)',
    ...localXZToGps(-156.0, 262.0),
    heading: 2.60,
    radius: 7.5,
    vocabIds: ['che', 'kaiche'],
    vehicleColor: '#f2f3f4',
    carStyle: 'suv',
    plate: 'SGV 1965A',
  },

  // =====================================================
  // 3. REAL SINGAPORE LANDMARKS (GOOGLE MAPS 3D TILES!)
  // =====================================================
  {
    id: 'landmark-temple',
    kind: 'landmark',
    name: 'Buddha Tooth Relic Temple',
    cnName: '新加坡佛牙寺龙华院 (庙)',
    ...localXZToGps(-6.5, 42.0),
    radius: 18,
    vocabIds: ['miao', 'hong', 'huang'],
    colorVocabId: 'hong',
    persona: 'Monumental 5-story Tang-dynasty Buddhist temple on South Bridge Rd & Sago St.',
  },
  {
    id: 'landmark-mariamman',
    kind: 'landmark',
    name: 'Sri Mariamman Temple',
    cnName: '马里安曼兴都庙 (庙)',
    ...localXZToGps(-105.0, 182.0),
    radius: 18,
    vocabIds: ['miao', 'caise'],
    persona: "Singapore's oldest Hindu temple (1827) with sacred Nandi bulls & sculpted Gopuram on South Bridge Rd.",
  },
  {
    id: 'landmark-jamae-mosque',
    kind: 'landmark',
    name: 'Jamae Mosque (Chulia)',
    cnName: '詹美回教堂 (清真寺)',
    ...localXZToGps(-138.0, 238.0),
    radius: 18,
    vocabIds: ['qingzhensi', 'lu'],
    colorVocabId: 'lu',
    persona: 'Historic 1826 emerald-green mosque with twin octagonal minarets on South Bridge Rd.',
  },
  {
    id: 'landmark-pagoda',
    kind: 'landmark',
    name: 'Pagoda Street · Chinatown Market',
    cnName: '宝塔街 · 牛车水 (灯笼)',
    ...localXZToGps(-108.0, 196.0),
    radius: 16,
    vocabIds: ['denglong', 'hong', 'liulian'],
    colorVocabId: 'hong',
    persona: 'Pedestrianized red-brick Chinatown heritage street with shophouses and five-foot-ways.',
  },
  {
    id: 'landmark-peoples-park',
    kind: 'landmark',
    name: "People's Park Complex",
    cnName: '珍珠坊 (大楼)',
    ...localXZToGps(155.0, 340.0),
    radius: 26,
    vocabIds: ['dalou', 'jifan', 'liulian'],
    menuVocabIds: ['jifan', 'mian', 'liulian', 'cha'],
    persona: 'Iconic ochre-and-green Brutalist Chinatown landmark & bustling hawker center.',
  },

  // =====================================================
  // 4. LIVING SINGAPORE LOCALS ON REAL SIDEWALKS
  // =====================================================
  {
    id: 'npc-uncle-tan',
    kind: 'npc',
    name: 'Uncle Tan (Maxwell MRT Bus Stop)',
    cnName: '陈师傅',
    ...localXZToGps(-16.5, 5.5),
    heading: 0.9,
    outfitIndex: 1,
    radius: 5.5,
    vocabIds: ['nihao', 'woshou', 'che'],
    persona: 'Veteran Singapore taxi driver outside Maxwell MRT & Maxwell Food Centre on South Bridge Rd.',
  },
  {
    id: 'npc-master-wu',
    kind: 'npc',
    name: 'Master Wu (Buddha Tooth Temple)',
    cnName: '吴师傅',
    ...localXZToGps(-12.5, 36.5),
    heading: -2.1,
    outfitIndex: 2,
    radius: 6,
    vocabIds: ['nihao', 'woshou', 'miao'],
    persona: 'Welcoming volunteer outside Buddha Tooth Relic Temple on South Bridge Rd.',
  },
  {
    // Chinatown's bak kwa row: South Bridge Rd between Sago St and Smith St.
    id: 'npc-bakkwa',
    kind: 'npc',
    name: 'Uncle Lim (Bak Kwa Shop)',
    cnName: '林叔 · 肉干店',
    ...localXZToGps(-52.5, 93.0),
    heading: 2.2,
    outfitIndex: 6,
    radius: 6,
    vocabIds: ['duoshaoqian', 'xiexie'],
    persona: 'Cheerful bak kwa seller grilling sweet barbecued pork slices on South Bridge Rd near Smith Street, Chinatown.',
  },
  {
    id: 'npc-auntie-ling',
    kind: 'npc',
    name: 'Auntie Ling (Pagoda Street)',
    cnName: '玲姐',
    ...localXZToGps(-106.0, 194.5),
    heading: 1.1,
    isFemaleNpc: true,
    outfitIndex: 3,
    radius: 6,
    vocabIds: ['nihao', 'woshou', 'cha'],
    persona: 'Heritage Chinatown tea shop owner at Pagoda Street & Sri Mariamman Temple.',
  },
  {
    id: 'npc-river-guide',
    kind: 'npc',
    name: 'Mei Ling (Smith St Shophouses)',
    cnName: '美玲 · 史密斯街',
    ...localXZToGps(-66.0, 112.0),
    heading: 2.2,
    isFemaleNpc: true,
    outfitIndex: 4,
    radius: 6,
    vocabIds: ['nihao', 'woshou', 'denglong'],
    persona: 'Chinatown heritage guide along Smith Street & South Bridge Road.',
  },
  {
    id: 'npc-photographer',
    kind: 'npc',
    name: 'Kai (Jamae Mosque Corner)',
    cnName: '阿凯 · 摄影师',
    // on the east footpath of South Bridge Rd at the corner across from the mosque, looking over
    // at it (the old point was mid-carriageway, and the step to the nearest kerb put him under the
    // shophouse arcade)
    ...localXZToGps(-157.5, 246.5),
    heading: 1.8,
    outfitIndex: 5,
    radius: 6,
    vocabIds: ['nihao', 'woshou', 'caise', 'chuanghu'],
    persona: 'Street photographer capturing Jamae Mosque, shophouses, and People’s Park Complex.',
  },

  // =====================================================
  // 5. SIDE-MISSION LOCALS (src/missions): ordinary locals until their mission unlocks
  // =====================================================
  {
    // LTA stop 05069 Opp Sri Mariamman Tp, South Bridge Rd (services 61, 80, 145, 166, 197, 961)
    id: 'npc-bus-auntie',
    kind: 'npc',
    name: 'Auntie Koh (Bus Stop 05069)',
    cnName: '许阿姨 · 巴士站',
    ...localXZToGps(-85.2, 125.2),
    heading: 2.6,
    isFemaleNpc: true,
    outfitIndex: 5,
    radius: 5,
    vocabIds: ['nihao', 'zuo', 'xiexie'],
    persona: 'Elderly Chinatown auntie waiting at the South Bridge Road bus stop opposite Sri Mariamman Temple; her eyesight is not what it was.',
  },
  {
    id: 'npc-souvenir-auntie',
    kind: 'npc',
    name: 'Auntie Siew (Pagoda St Souvenirs)',
    cnName: '秀姐 · 纪念品摊',
    ...localXZToGps(-98.8, 204.5),
    heading: -2.6,
    isFemaleNpc: true,
    outfitIndex: 2,
    radius: 5,
    vocabIds: ['nihao', 'duoshaoqian'],
    persona: 'Sharp, funny souvenir stall auntie on Pagoda Street selling fridge magnets, fans and T-shirts; loves a haggle.',
  },
  {
    id: 'npc-lost-tourist',
    kind: 'npc',
    name: 'Mr Wang (Lost Tourist, Smith St)',
    cnName: '王先生 · 游客',
    ...localXZToGps(-60.0, 100.0),
    heading: 2.4,
    outfitIndex: 0,
    radius: 5,
    vocabIds: ['nihao', 'zainali'],
    persona: 'A friendly tourist with a paper map who has got turned around near Smith Street and wants the Buddha Tooth Relic Temple.',
  },
  {
    // The player's Mandarin teacher (src/lessons): Mdm Ng, 黄老师, at a Maxwell table by the kopi stall.
    id: 'npc-teacher-ng',
    kind: 'npc',
    name: 'Mdm Ng (Mandarin teacher)',
    cnName: '黄老师',
    ...maxwellLocalToGps(-3.2, 12.4),
    heading: -2.4,
    isFemaleNpc: true,
    outfitIndex: 1,
    look: 'teacher',
    radius: 4,
    vocabIds: ['nihao', 'laoshi'],
    persona: 'Retired primary-school Chinese teacher, early sixties, kopi-o kosong at Maxwell most mornings; warm, unhurried, dry humour; tutors anyone who asks.',
  },

  // =====================================================
  // 5. THE 红乐 STORYLINE (src/story): fictional characters on real streets
  // =====================================================
  {
    // Megaswee's founder, at Amoy Street Food Centre (her "office canteen"). An original character.
    id: 'npc-hongle',
    kind: 'npc',
    name: 'Hong Le (Megaswee)',
    cnName: '红乐 · 红姐',
    ...localXZToGps(-242.5, -131.0),
    heading: 0.2,
    isFemaleNpc: true,
    look: 'hongle',
    radius: 5,
    vocabIds: ['nihao'],
    persona: 'Founder and CEO of the fictional Megaswee Pte Ltd: a sharp, unhurried woman in a simple red dress, with a thermos of chrysanthemum tea.',
  },
  {
    // Satay street: Boon Tat St between Telok Ayer St and the CBD (the real one is a block east, by Lau Pa Sat).
    id: 'npc-satay-uncle',
    kind: 'npc',
    name: 'Satay Uncle (Boon Tat St)',
    cnName: '沙爹叔叔 · 文达街',
    ...localXZToGps(-402.4, 39.5),
    heading: -0.52,
    outfitIndex: 7,
    radius: 5,
    vocabIds: ['nihao'],
    persona: 'Satay man fanning charcoal on Boon Tat Street, convinced his satay is the cheapest in Singapore.',
  },
  {
    id: 'npc-satay-2',
    kind: 'npc',
    name: 'Satay Auntie (Boon Tat St)',
    cnName: '沙爹安娣',
    ...localXZToGps(-412.4, 34.0),
    heading: -0.52,
    isFemaleNpc: true,
    outfitIndex: 8,
    radius: 4,
    vocabIds: ['nihao'],
    persona: 'Satay auntie on Boon Tat Street.',
  },
  {
    id: 'npc-satay-3',
    kind: 'npc',
    name: 'Satay Man (Boon Tat St)',
    cnName: '沙爹摊',
    ...localXZToGps(-423.4, 27.5),
    heading: -0.52,
    outfitIndex: 9,
    radius: 4,
    vocabIds: ['nihao'],
    persona: 'The third satay stall on Boon Tat Street, quietly keeping a tin for someone.',
  },
  {
    // The "server" van, parked outside Swee Tower on Cecil Street. A security man dozes at the wheel.
    id: 'car-swee-van',
    kind: 'vehicle',
    name: 'White Van (Cecil St)',
    cnName: '白色面包车 · 丝丝街',
    ...localXZToGps(-419.0, -148.3),
    heading: 2.59,
    radius: 6.5,
    vocabIds: ['mianbaoche'],
    vehicleColor: '#f2f2ef',
    carStyle: 'van',
    plate: 'GBE 8866K',
    occupied: true,
    driverName: '保安 Security guard',
  },
];

export interface FastTravelDestination {
  name: string;
  cn: string;
  lat: number;
  lng: number;
  yaw: number;
}

export const FAST_TRAVEL_DESTINATIONS: FastTravelDestination[] = [
  { name: 'South Bridge Rd & Buddha Tooth', cn: '桥南路 · 新加坡佛牙寺', ...localXZToGps(-9.5, 4.5), yaw: -0.52 },
  { name: 'Inside Maxwell Food Centre', cn: '麦士威熟食中心内 · 档口', ...maxwellLocalToGps(-7.5, 34.8), yaw: MAXWELL_ROT_Y - Math.PI },
  { name: 'Maxwell Front Steps & Terrace', cn: '麦士威熟食中心正门台阶', ...maxwellLocalToGps(0.0, 53.0), yaw: MAXWELL_ROT_Y - Math.PI },
  { name: 'Sago St & Buddha Tooth Plaza', cn: '硕莪街 · 佛牙寺广场', ...localXZToGps(-24.0, 48.0), yaw: 1.05 },
  { name: 'Smith & Temple St Shophouses', cn: '史密斯街 · 登婆街骑楼', ...localXZToGps(-64.0, 106.0), yaw: -0.54 },
  { name: 'Sri Mariamman & Pagoda Arch', cn: '马里安曼兴都庙 · 宝塔街', ...localXZToGps(-105.0, 174.0), yaw: -0.54 },
  { name: 'Jamae Mosque & Mosque St', cn: '詹美回教堂 · 摩士街', ...localXZToGps(-138.0, 232.0), yaw: -0.54 },
  { name: 'Boat Quay & Singapore River', cn: '驳船码头 · 新加坡河', lat: 1.2862, lng: 103.8495, yaw: -1.1 },
];

/**
 * Chinese names of the real streets in the OSM road set: OSM name:zh as in public/data/open/street_names_zh.json
 * (Kreta Ayer Rd 水车路 also per Savage & Yeoh, Singapore Street Names; 史密斯街 and 宝塔街 match the street
 * signs). Singapore names an "Upper" road with 上段 after the name (克罗士街上段).
 */
const STREET_CN: Record<string, string> = {
  'South Bridge Road': '桥南路', 'New Bridge Road': '新桥路', 'Smith Street': '史密斯街', 'Pagoda Street': '宝塔街',
  'Temple Street': '登婆街', 'Trengganu Street': '丁加奴街', 'Sago Street': '硕莪街', 'Sago Lane': '硕莪巷',
  'Mosque Street': '摩士街', 'Neil Road': '尼路', 'Maxwell Road': '麦士威路', 'Upper Cross Street': '克罗士街上段',
  'Cross Street': '克罗士街', 'Club Street': '客纳街', 'Ann Siang Road': '安祥路', 'Ann Siang Hill': '安祥山',
  'Telok Ayer Street': '直落亚逸街', 'Kreta Ayer Road': '水车路', 'Kreta Ayer Square': '牛车水广场',
  'Eu Tong Sen Street': '余东旋街', 'Keong Saik Road': '恭锡路', 'Tanjong Pagar Road': '丹戎巴葛路', 'Amoy Street': '厦门街',
  'China Street': '中国街', 'Duxton Hill': '达士敦山', 'Duxton Road': '达士敦路', 'Erskine Road': '厄士金路',
  'Boon Tat Street': '文达街', 'Banda Street': '万达街', 'Hokien Street': '福建街', 'Upper Hokien Street': '福建街上段',
  'Chin Chew Street': '珍珠街', 'Pickering Street': '必麒麟街', 'Upper Pickering Street': '必麒麟街上段', 'Cecil Street': '丝丝街',
  'Peck Seah Street': '柏城街', 'Craig Road': '克力路', 'Teck Lim Road': '德霖路', 'Jiak Chuan Road': '若铨路',
  'Park Crescent': '柏龄弯', 'Canton Street': '广东街', 'Cantonment Road': '广东民路', 'Bukit Pasoh Road': '武吉巴梳路', 'Teo Hong Road': '赵芳路', "Pearl's Hill Terrace": '珍珠山台', 'Outram Road': '欧南路', 'Shenton Way': '珊顿大道', 'Hongkong Street': '香港街', 'McCallum Street': '麦卡南街', 'Stanley Street': '史坦利街', 'Mohamed Ali Lane': '莫罕默阿里巷',
  'Gemmill Lane': '仁美巷', 'Cook Street': '库街', 'Spring Street': '春天街', 'Tras Street': '道拉实街',
  'Pekin Street': '北京街', 'Nankin Street': '南京街', 'George Street': '乔治街', 'Kadayanallur Street': '卡达耶那鲁街',
};

type Street = { n: string; p: [number, number][]; w: number };
let streets: Street[] | null = null;
let streetsLoading = false;
function loadStreets() {
  if (streetsLoading) return;
  streetsLoading = true;
  fetch('/data/chinatown_real.json')
    .then((r) => r.json())
    .then((d: { roads?: { n?: string; p: [number, number][]; w?: number }[] }) => {
      streets = (d.roads || []).filter((r) => r.n && r.p?.length > 1).map((r) => ({ n: r.n!, p: r.p, w: r.w || 8 }));
    })
    .catch(() => {
      streetsLoading = false;
    });
}

/** The named real street whose edge is nearest (x, z), within `max` metres; null until the road data loads. */
export function nearestStreet(x: number, z: number, max = 22): string | null {
  if (!streets) {
    loadStreets();
    return null;
  }
  let best: string | null = null;
  let bestD = max;
  for (const s of streets) {
    for (let i = 1; i < s.p.length; i++) {
      const [ax, az] = s.p[i - 1];
      const [bx, bz] = s.p[i];
      const vx = bx - ax;
      const vz = bz - az;
      const L = vx * vx + vz * vz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L));
      const d = Math.hypot(x - (ax + vx * t), z - (az + vz * t)) - s.w / 2;
      if (d < bestD) {
        bestD = d;
        best = s.n;
      }
    }
  }
  return best;
}

/** The nearest point on a real street's centreline (and the street's heading there), within `max` metres. */
export function nearestRoadPoint(x: number, z: number, max = 40): { x: number; z: number; heading: number } | null {
  if (!streets) {
    loadStreets();
    return null;
  }
  let best: { x: number; z: number; heading: number } | null = null;
  let bestD = max;
  for (const s of streets) {
    for (let i = 1; i < s.p.length; i++) {
      const [ax, az] = s.p[i - 1];
      const [bx, bz] = s.p[i];
      const vx = bx - ax;
      const vz = bz - az;
      const L = vx * vx + vz * vz || 1;
      const t = Math.max(0, Math.min(1, ((x - ax) * vx + (z - az) * vz) / L));
      const px = ax + vx * t, pz = az + vz * t;
      const d = Math.hypot(x - px, z - pz);
      if (d < bestD) {
        bestD = d;
        best = { x: px, z: pz, heading: Math.atan2(vx, vz) };
      }
    }
  }
  return best;
}

export function getChinatownZone(lat: number, lng: number): { en: string; cn: string } {
  const { x, z } = gpsToLocalXZ(lat, lng);
  const m = worldToMaxwellLocalXZ(x, z);
  if (Math.abs(m.lx) < 23 && Math.abs(m.lz) < 46) return { en: 'Maxwell Food Centre', cn: '麦士威熟食中心' };
  if (Math.hypot(x - 15, z - 52) < 30) return { en: 'Buddha Tooth Relic Temple', cn: '新加坡佛牙寺 · 桥南路' };
  if (Math.hypot(x - -92, z - 188) < 22) return { en: 'Sri Mariamman Temple', cn: '马里安曼兴都庙' };
  if (Math.hypot(x - -122, z - 242) < 22) return { en: 'Jamae Mosque', cn: '詹美回教堂' };
  const st = nearestStreet(x, z);
  if (st) return { en: st, cn: STREET_CN[st] ? `牛车水 · ${STREET_CN[st]}` : '新加坡 · 牛车水' };
  if (z > 480) return { en: 'Boat Quay · Singapore River', cn: '驳船码头 · 新加坡河' };
  if (z < -15) return { en: 'Neil Rd · Maxwell Rd', cn: '尼路 · 麦士威路' };
  return { en: 'South Bridge Road', cn: '新加坡 · 牛车水桥南路' };
}
