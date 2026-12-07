// The course map: ten units of survival Mandarin, from 走 to talking your way out of a traffic stop.
// Each unit: what you can do at the end (CEFR-style can-do), its grammar point, its tone goal, the
// characters worth reading, and where in Chinatown you practise it. Lessons live in content.ts.
import type { UnitId } from './types';

export interface Unit {
  id: UnitId;
  cn: string;
  py: string;
  title: string;
  /** CEFR-style can-do statement */
  cando: string;
  grammar: string;
  tones: string;
  /** characters to read by the end of the unit */
  chars: string;
  /** where you practise it */
  where: string;
  lessons: string[];
}

export const UNITS: Unit[] = [
  { id: 'U0', cn: '走吧', py: 'zǒu ba', title: 'First steps', cando: 'Follow a simple instruction to go somewhere.', grammar: '吧 for suggestions', tones: 'The 3rd tone (low dip)', chars: '走', where: 'South Bridge Rd → Maxwell', lessons: ['first-steps'] },
  { id: 'U1', cn: '你好', py: 'nǐ hǎo', title: 'Greetings and names', cando: 'Greet people, give your name, ask theirs, thank them and say goodbye.', grammar: '叫 + name; 什么 stays where the answer goes', tones: '3rd-tone sandhi (你好 → ní hǎo); light syllables (谢谢)', chars: '你 好 我 叫', where: 'The kopi stall, Maxwell', lessons: ['greetings'] },
  { id: 'U2', cn: '听不懂', py: 'tīng bu dǒng', title: 'Survival phrases', cando: 'Say you do not understand, ask for slower speech or a repeat, and ask what something is.', grammar: '不 negation; 这是什么', tones: '不 sandhi (bú before 4th tone)', chars: '不 是 这', where: 'Tian Tian, Maxwell', lessons: ['survival'] },
  { id: 'U3', cn: '多少钱', py: 'duō shao qián', title: 'Numbers, money and bargaining', cando: 'Count to 99, ask and understand prices, and bargain politely.', grammar: 'Number + measure word (两个, 两块); 太…了', tones: '一 sandhi (yì / yí)', chars: '一 二 三 十 块 钱', where: 'Bak kwa shop, Pagoda St souvenirs', lessons: ['numbers', 'haggle'] },
  { id: 'U4', cn: '我要', py: 'wǒ yào', title: 'Ordering food and drink', cando: 'Order a drink or a dish your way, choose here or takeaway, and pay.', grammar: '我要 + number + measure + thing; A 还是 B', tones: 'Tone pairs in dishes (鸡饭 jī fàn, 咖啡 kā fēi)', chars: '吃 喝 饭 杯 甜', where: 'Kopi stall and Tian Tian, Maxwell', lessons: ['kopi', 'chickenrice'] },
  { id: 'U5', cn: '在哪里', py: 'zài nǎ lǐ', title: 'Directions and signs', cando: 'Ask the way, follow left / right / straight on, and read exit and station signs.', grammar: 'Thing + 在 + place; 哪 vs 那', tones: '哪 nǎ (3rd) vs 那 nà (4th)', chars: '出 入 口 左 右 站', where: 'Smith St, Maxwell MRT', lessons: ['directions', 'mrt'] },
  { id: 'U6', cn: '去', py: 'qù', title: 'Getting around', cando: 'Tell a driver where to go, ask which bus to take, and say bus numbers.', grammar: '去 + place; 坐 + vehicle; 号 for numbers', tones: 'Hundreds and tens in long numbers', chars: '去 车 巴 士 号', where: 'Taxis on South Bridge Rd, bus stop 05069', lessons: ['taxi', 'bus'] },
  { id: 'U7', cn: '可以吗', py: 'kě yǐ ma', title: 'Temples and permission', cando: 'Ask permission, understand yes and no, and behave respectfully in a place of worship.', grammar: '吗 questions; 可以 / 不可以', tones: '可以 (two 3rd tones)', chars: '寺 庙 佛', where: 'Buddha Tooth Relic Temple', lessons: ['temple'] },
  { id: 'U8', cn: '吃饭了吗', py: 'chī fàn le ma', title: 'Small talk', cando: 'Greet like a local, talk about the weather, say what you like, tell the time and make a plan.', grammar: '很 + describing word; 喜欢 + thing; time before the verb (我们明天去)', tones: '很 hěn before 3rd tones (很好 → hén hǎo)', chars: '今 天 热 喜', where: 'Pagoda St, the Maxwell tables', lessons: ['smalltalk', 'plans'] },
  { id: 'U9', cn: '对不起', py: 'duì bu qǐ', title: 'Trouble', cando: 'Understand stop / get out, apologise, and say you do not know.', grammar: '对不起 vs 不好意思', tones: 'Commands said short and falling (停车！)', chars: '停 下 警', where: 'Anywhere the police find you', lessons: ['police'] },
];
export const UNIT_BY_ID = Object.fromEntries(UNITS.map((u) => [u.id, u])) as Record<UnitId, Unit>;
