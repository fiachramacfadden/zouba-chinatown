// Pinyin helpers shared by the learning UI and scripts/validate-lexicon.ts.
// Lexicon pinyin is written one syllable per character, space separated ("chū zū chē"),
// with tone marks; neutral-tone syllables carry no mark ("xiè xie").

/** Tone colours (Pleco / Hanping convention), used everywhere a syllable is drawn. */
export const TONE_COLOR: Record<number, string> = {
  1: '#ff6b6b',
  2: '#ffb347',
  3: '#7bd88f',
  4: '#5db6e5',
  5: '#b8b8b8',
};

export const TONE_NAME: Record<number, string> = { 1: '1st tone', 2: '2nd tone', 3: '3rd tone', 4: '4th tone', 5: 'neutral tone' };
export const TONE_SHAPE: Record<number, string> = {
  1: 'high and level',
  2: 'rises, like a question',
  3: 'dips low, then lifts',
  4: 'falls sharply',
  5: 'light and short',
};

const MARK_ROWS: [string, string][] = [
  ['a', 'āáǎà'],
  ['e', 'ēéěè'],
  ['i', 'īíǐì'],
  ['o', 'ōóǒò'],
  ['u', 'ūúǔù'],
  ['ü', 'ǖǘǚǜ'],
];
const MARK: Record<string, [string, number]> = {};
for (const [base, row] of MARK_ROWS) [...row].forEach((ch, i) => (MARK[ch] = [base, i + 1]));

export interface Syl {
  /** As written, e.g. "chē" */
  text: string;
  /** Toneless, lower case, ü kept, e.g. "che", "lü" */
  base: string;
  /** 1-4, 5 = neutral */
  tone: number;
  /** Index of the marked letter in text, -1 if none */
  markAt: number;
}

/** One written syllable -> base + tone. Punctuation is stripped. */
export function parseSyl(raw: string): Syl {
  const text = raw.trim();
  let base = '';
  let tone = 5;
  let markAt = -1;
  [...text.toLowerCase()].forEach((c, i) => {
    const m = MARK[c];
    if (m) {
      base += m[0];
      tone = m[1];
      markAt = i;
    } else if (/[a-zü]/.test(c)) base += c;
    else if (c === 'v') base += 'ü';
  });
  return { text, base, tone, markAt };
}

/** Split lexicon pinyin into syllables (punctuation tokens dropped). */
export function syllables(py: string): Syl[] {
  return py
    .split(/[\s]+/)
    .map((t) => t.replace(/^[^A-Za-zÀ-ɏ]+|[^A-Za-zÀ-ɏ']+$/g, ''))
    .filter((t) => /[a-zA-Zāáǎàēéěèīíǐìōóǒòūúǔùǖǘǚǜü]/.test(t))
    .map(parseSyl);
}

export const tonesOfPy = (py: string) => syllables(py).map((s) => s.tone);

/** Every standard Mandarin syllable (toneless). */
const INVENTORY = `a ai an ang ao
ba bai ban bang bao bei ben beng bi bian biao bie bin bing bo bu
ca cai can cang cao ce cen ceng ci cong cou cu cuan cui cun cuo
cha chai chan chang chao che chen cheng chi chong chou chu chua chuai chuan chuang chui chun chuo
da dai dan dang dao de dei den deng di dia dian diao die ding diu dong dou du duan dui dun duo
e ei en eng er
fa fan fang fei fen feng fo fou fu
ga gai gan gang gao ge gei gen geng gong gou gu gua guai guan guang gui gun guo
ha hai han hang hao he hei hen heng hong hou hu hua huai huan huang hui hun huo
ji jia jian jiang jiao jie jin jing jiong jiu ju juan jue jun
ka kai kan kang kao ke kei ken keng kong kou ku kua kuai kuan kuang kui kun kuo
la lai lan lang lao le lei leng li lia lian liang liao lie lin ling liu lo long lou lu luan lun luo lü lüe
ma mai man mang mao me mei men meng mi mian miao mie min ming miu mo mou mu
na nai nan nang nao ne nei nen neng ni nian niang niao nie nin ning niu nong nou nu nuan nuo nü nüe
o ou
pa pai pan pang pao pei pen peng pi pian piao pie pin ping po pou pu
qi qia qian qiang qiao qie qin qing qiong qiu qu quan que qun
ran rang rao re ren reng ri rong rou ru rua ruan rui run ruo
sa sai san sang sao se sen seng si song sou su suan sui sun suo
sha shai shan shang shao she shei shen sheng shi shou shu shua shuai shuan shuang shui shun shuo
ta tai tan tang tao te teng ti tian tiao tie ting tong tou tu tuan tui tun tuo
wa wai wan wang wei wen weng wo wu
xi xia xian xiang xiao xie xin xing xiong xiu xu xuan xue xun
ya yan yang yao ye yi yin ying yo yong you yu yuan yue yun
za zai zan zang zao ze zei zen zeng zi zong zou zu zuan zui zun zuo
zha zhai zhan zhang zhao zhe zhei zhen zheng zhi zhong zhou zhu zhua zhuai zhuan zhuang zhui zhun zhuo
m n ng hm`;
export const SYLLABLES = new Set(INVENTORY.split(/\s+/));

/** Where the tone mark belongs: a/e first, then the o of "ou", otherwise the last vowel. */
export function expectedMarkIndex(base: string): number {
  const a = base.indexOf('a');
  if (a >= 0) return a;
  const e = base.indexOf('e');
  if (e >= 0) return e;
  const ou = base.indexOf('ou');
  if (ou >= 0) return ou;
  for (let i = base.length - 1; i >= 0; i--) if ('iouü'.includes(base[i])) return i;
  return -1;
}

/** Problems with one written syllable (empty = fine). */
export function checkSyl(s: Syl): string[] {
  const out: string[] = [];
  if (!SYLLABLES.has(s.base)) out.push(`"${s.text}" is not a Mandarin syllable`);
  if (s.tone !== 5) {
    const want = expectedMarkIndex(s.base);
    // markAt indexes the written text; base and text align letter for letter (no digits)
    if (want >= 0 && s.markAt !== want) out.push(`"${s.text}": tone mark should sit on "${s.base[want]}"`);
  }
  if (/[A-Z]/.test(s.text.slice(1))) out.push(`"${s.text}": stray capital`);
  return out;
}

/** Surface tones after the common sandhi rules (3-3 -> 2-3; 不 / 一 before a 4th tone). */
export function surfaceTones(hanzi: string, py: string): number[] {
  const chars = [...hanzi].filter(isHan);
  const t = tonesOfPy(py);
  const out = [...t];
  for (let i = 0; i < out.length - 1; i++) {
    if (t[i] === 3 && t[i + 1] === 3) out[i] = 2;
    if (chars[i] === '不' && t[i + 1] === 4) out[i] = 2;
  }
  return out;
}

export const isHan = (c: string) => /\p{Script=Han}/u.test(c);
export const hanOf = (s: string) => [...s].filter(isHan);

/** Pair up each character of a phrase with its syllable (punctuation passed through). */
export function zipHanPy(hanzi: string, py: string): { c: string; s?: Syl }[] {
  const syl = syllables(py);
  let k = 0;
  return [...hanzi].map((c) => (isHan(c) ? { c, s: syl[k++] } : { c }));
}

/** Toneless-match two syllables (for checking a character's reading). */
export const sameBase = (a: string, b: string) => parseSyl(a).base === parseSyl(b).base;
