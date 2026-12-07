// Scores for the in-car radio, in jianpu (numbered notation), and the licence facts for each.
//
// Notation: 1-7 scale degrees (0 = rest), ' = octave up, , = octave down, _ = half the length
// (eighth), __ = sixteenth, . = dotted, - = hold one more beat, ~ = sung on the previous syllable
// (melisma), / = end of a lyric line, | = bar line (ignored), # b = sharp / flat.
//
// Every melody here is either public domain (traditional folk tunes, a tune published in 1851)
// or composed for this game. Lyrics are public-domain texts (traditional, or Li Shutong 1915)
// or written for this game. See public/data/open/SOURCES.md for the per-track record.

export interface Licence {
  /** composer / origin of the melody */
  melody: string;
  /** author of the lyrics, if sung */
  lyrics?: string;
  /** why it is safe to ship */
  status: string;
  /** where the public-domain status was checked */
  ref?: string;
}

export interface Song {
  id: string;
  title: string;
  cn: string;
  /** MIDI note of jianpu 1 */
  key: number;
  bpm: number;
  /** beats per harmony change */
  seg: number;
  melody: string;
  /** lyric lines: hanzi (with punctuation), pinyin (one syllable per character), English */
  lines?: [string, string, string][];
  licence: Licence;
}

const TRAD = 'Public domain: a traditional folk melody with no known composer, centuries old. This arrangement and recording were made for ZǒuBa in code (tools/radio), so the game owns them.';
const ORIG = 'Original composition and recording made for ZǒuBa in code (tools/radio/songs.ts), owned by the game. No third-party material.';

export const JASMINE: Song = {
  id: 'jasmine',
  title: 'Jasmine Flower',
  cn: '茉莉花',
  key: 62,
  bpm: 72,
  seg: 2,
  melody: `
    3 3_ 5_ | 6_ 1'_~ 1'_ 6_~ | 5 5_~ 6_~ | 5~ - /
    3 3_ 5_ | 6_ 1'_~ 1'_ 6_~ | 5 5_~ 6_~ | 5~ - /
    5 5 | 5 3_ 5_~ | 6 6 | 5 - | 3 2_~ 3_~ | 5 3_~ 2_~ | 1 1_~ 2_~ | 1~ - /
    2 3_ 5_ | 2_ 3_ 1_ 6,_~ | 5, - /
    6,_ 1_ 2 | 3_ 1_ 2_ 3_ | 1_ 6,_~ 5,~ | - - /`,
  lines: [
    ['好一朵茉莉花，', 'hǎo yì duǒ mò lì huā', 'What a lovely jasmine flower,'],
    ['好一朵茉莉花，', 'hǎo yì duǒ mò lì huā', 'what a lovely jasmine flower.'],
    ['满园花开香也香不过它。', 'mǎn yuán huā kāi xiāng yě xiāng bú guò tā', 'The whole garden is in bloom, but none smells as sweet.'],
    ['我有心采一朵戴，', 'wǒ yǒu xīn cǎi yì duǒ dài', 'I would love to pick one to wear,'],
    ['又怕看花的人儿骂。', 'yòu pà kàn huā de rén ér mà', 'but I fear the gardener would scold me.'],
  ],
  licence: {
    melody: 'Traditional Jiangsu folk song 鲜花调 / 茉莉花 (18th century; printed in John Barrow, "Travels in China", 1804)',
    lyrics: 'Traditional folk text (the older 鲜花调 wording, not the 1957 何仿 version), lightly modernised (奴 → 我)',
    status: TRAD,
    ref: 'https://en.wikipedia.org/wiki/Mo_Li_Hua',
  },
};

export const SONGBIE: Song = {
  id: 'songbie',
  title: 'Farewell',
  cn: '送别',
  key: 60,
  bpm: 76,
  seg: 2,
  melody: `
    5 3_ 5_~ 1' - | 6 1' 5 - | 5 1_ 2_~ 3 2_ 1_~ | 2 - - - /
    5 3_ 5_~ 1'. 7_ | 6 1' 5 - | 5 2_ 3_~ 4. 7,_ | 1 - - - /
    6 1' 1' - | 7 6_ 7_~ 1' - | 6_ 7_~ 1'_ 6_~ 6_ 5_~ 3_ 1_~ | 2 - - - /
    5 3_ 5_~ 1'. 7_ | 6 1' 5 - | 5 2_ 3_~ 4. 7,_ | 1 - - - /`,
  lines: [
    ['长亭外，古道边，芳草碧连天。', 'cháng tíng wài gǔ dào biān fāng cǎo bì lián tiān', 'Beyond the pavilion, by the old road, green grass runs to the sky.'],
    ['晚风拂柳笛声残，夕阳山外山。', 'wǎn fēng fú liǔ dí shēng cán xī yáng shān wài shān', 'The evening wind strokes the willows, the flute fades; the sun sets beyond the hills.'],
    ['天之涯，地之角，知交半零落。', 'tiān zhī yá dì zhī jiǎo zhī jiāo bàn líng luò', 'To the ends of the earth, old friends are scattered.'],
    ['一壶浊酒尽余欢，今宵别梦寒。', 'yì hú zhuó jiǔ jìn yú huān jīn xiāo bié mèng hán', 'One jug of wine for the last of our joy; tonight, cold dreams of parting.'],
  ],
  licence: {
    melody: 'John Pond Ordway (1824–1880), "Dreaming of Home and Mother" (1851)',
    lyrics: 'Li Shutong 李叔同 (1880–1942), 送别 (1915)',
    status: 'Public domain: the melody was published in 1851 (composer died 1880); the lyrics were published 1915 and their author died in 1942 (public domain in China since 1993, under life+50, and in the US as a pre-1931 publication). This arrangement and recording were made for ZǒuBa in code, so the game owns them.',
    ref: 'https://en.wikipedia.org/wiki/Songbie',
  },
};

export const TIGERS: Song = {
  id: 'tigers',
  title: 'Two Tigers',
  cn: '两只老虎',
  key: 62,
  bpm: 112,
  seg: 2,
  melody: `
    1 2 3 1 | 1 2 3 1 /
    3 4 5 - | 3 4 5 - /
    5_ 6_ 5_ 4_ 3 1 | 5_ 6_ 5_ 4_ 3 1 /
    1 5, 1 - | 1 5, 1 - /`,
  lines: [
    ['两只老虎，两只老虎，', 'liǎng zhī lǎo hǔ liǎng zhī lǎo hǔ', 'Two tigers, two tigers,'],
    ['跑得快，跑得快。', 'pǎo de kuài pǎo de kuài', 'they run so fast, they run so fast.'],
    ['一只没有眼睛，一只没有尾巴，', 'yì zhī méi yǒu yǎn jing yì zhī méi yǒu wěi ba', 'One has no eyes, one has no tail,'],
    ['真奇怪！真奇怪！', 'zhēn qí guài zhēn qí guài', 'how strange! How strange!'],
  ],
  licence: {
    melody: 'Traditional French round "Frère Jacques" (18th century)',
    lyrics: 'Traditional anonymous Chinese children\'s rhyme',
    status: 'Public domain: an 18th-century melody, with an anonymous traditional children\'s text. This arrangement and recording were made for ZǒuBa in code, so the game owns them.',
    ref: 'https://en.wikipedia.org/wiki/Fr%C3%A8re_Jacques',
  },
};

export const ZOUBA: Song = {
  id: 'zouba',
  title: "Let's Go, Chinatown!",
  cn: '走吧，牛车水！',
  key: 62,
  bpm: 100,
  seg: 2,
  melody: `
    1 1 3 5 | 6 5 3 - /
    5 5 6 - | 3 3 2 - /
    2 2 3 5 | 6 1' 5 - /
    6 5 3 2 | 1 2 1 - /
    5 5 6 1' | 1'_ 1'_ 6 5 - /
    3 5 6 5 | 3_ 2_ 1 2 - /
    6 6 5 3 | 5 6 1' - /
    1' 6 5 3_ 2_~ | 1 - - - /`,
  lines: [
    ['早上好呀牛车水，', 'zǎo shang hǎo ya niú chē shuǐ', 'Good morning, Chinatown!'],
    ['红灯停，绿灯走，', 'hóng dēng tíng lǜ dēng zǒu', 'Red light, stop; green light, go.'],
    ['坐上巴士去吃饭，', 'zuò shàng bā shì qù chī fàn', 'Hop on the bus and go and eat,'],
    ['走吧走吧一起走！', 'zǒu ba zǒu ba yì qǐ zǒu', "let's go, let's go, let's go together!"],
    ['谢谢老板，一杯咖啡，', 'xiè xie lǎo bǎn yì bēi kā fēi', 'Thank you, boss: one coffee.'],
    ['你好朋友，再见朋友，', 'nǐ hǎo péng you zài jiàn péng you', 'Hello, friend; goodbye, friend.'],
    ['走吧走吧牛车水，', 'zǒu ba zǒu ba niú chē shuǐ', "Let's go, Chinatown,"],
    ['明天再来玩！', 'míng tiān zài lái wán', 'come back and play tomorrow!'],
  ],
  licence: { melody: 'Original (ZǒuBa)', lyrics: 'Original (ZǒuBa)', status: ORIG },
};

export const KRETA_MORNING: Song = {
  id: 'kreta-morning',
  title: 'Kreta Ayer Morning',
  cn: '牛车水晨曲',
  key: 67,
  bpm: 84,
  seg: 4,
  melody: `
    3 5_ 6_ 1' 6_ 5_ | 6 - 5 - | 3_ 5_ 6_ 5_ 3 2_ 1_ | 2 - - - |
    5 6_ 5_ 3 2_ 3_ | 5 - 6 1' | 6_ 5_ 3_ 2_ 1 2_ 3_ | 1 - - - |
    6 1'_ 2'_ 3' 2'_ 1'_ | 2' - 1' 6 | 5_ 6_ 1'_ 6_ 5 3 | 2 - 3 5 |
    6 1'_ 6_ 5 3_ 2_ | 1_ 2_ 3_ 5_ 2 - | 3_ 5_ 2_ 3_ 1 6,_ 1_ | 1 - - - |`,
  licence: { melody: 'Original (ZǒuBa)', status: ORIG },
};

export const PEARLS_MOON: Song = {
  id: 'pearls-moon',
  title: "Pearl's Hill Moon",
  cn: '珍珠山月',
  key: 62,
  bpm: 66,
  seg: 4,
  melody: `
    6, 1 2 3_ 5_ | 3 - 2 - | 1 2_ 3_ 6, 5,_ 6,_ | 6, - - - |
    3 5 6 1'_ 6_ | 5 - 3 - | 2_ 3_ 5_ 3_ 2 1_ 2_ | 3 - - - |
    6 1'_ 6_ 5 3 | 2 3_ 5_ 3 - | 6, 1_ 2_ 3 5_ 3_ | 2 - - - |
    1 2 3 5_ 6_ | 5 3_ 2_ 1 - | 6,_ 1_ 2_ 3_ 2 1_ 6,_ | 6, - - - |`,
  licence: { melody: 'Original (ZǒuBa)', status: ORIG },
};

export const GETAI_NIGHT: Song = {
  id: 'getai-night',
  title: 'Getai Night',
  cn: '歌台之夜',
  key: 65,
  bpm: 124,
  seg: 4,
  melody: `
    5 5_ 6_ 1' 6_ 5_ | 3 5 6 - | 1' 1'_ 2'_ 3' 2'_ 1'_ | 6 1' 5 - |
    3_ 5_ 6_ 5_ 3 2_ 1_ | 2 3 5 - | 6_ 5_ 3_ 2_ 1 6,_ 1_ | 2 - 1 - |
    6 6_ 1'_ 6 5 | 3_ 5_ 6_ 1'_ 5 - | 2' 1'_ 6_ 5 3_ 5_ | 6 - - - |
    1' 2'_ 1'_ 6 5_ 3_ | 5 6 1' - | 2'_ 3'_ 2'_ 1'_ 6 5_ 6_ | 1' - - - |`,
  licence: { melody: 'Original (ZǒuBa)', status: ORIG },
};

export const SEVENTH_MOON: Song = {
  id: 'seventh-moon',
  title: 'Seventh Moon',
  cn: '七月月光',
  key: 65,
  bpm: 112,
  seg: 4,
  melody: `
    6, 1_ 2_ 3 2_ 1_ | 6, - 3 5 | 6 5_ 3_ 2 1_ 2_ | 3 - - - |
    3 5_ 6_ 1' 6_ 5_ | 3 5 2 - | 1_ 2_ 3_ 5_ 2_ 1_ 6,_ 1_ | 6, - - - |
    3' 2'_ 1'_ 6 1' | 2' - 1' 6 | 5_ 6_ 1'_ 2'_ 3' 2' | 1' - 6 - |
    5 6_ 1'_ 2' 1'_ 6_ | 5 3 5 - | 3_ 5_ 6_ 1'_ 5_ 3_ 2_ 1_ | 6, - - - |`,
  licence: { melody: 'Original (ZǒuBa)', status: ORIG },
};

/** Lo-fi tracks: chord progressions (chord progressions are not copyrightable) + generated melody. */
export interface LofiSong {
  id: string;
  title: string;
  cn: string;
  key: number;
  bpm: number;
  seed: number;
  /** one chord per bar: [root MIDI, intervals] */
  a: [number, number[]][];
  b: [number, number[]][];
  licence: Licence;
}
const MAJ7 = [0, 4, 7, 11], M7 = [0, 3, 7, 10], DOM7 = [0, 4, 7, 10], M9 = [0, 3, 7, 10, 14], MAJ9 = [0, 4, 7, 11, 14], SUS = [0, 5, 7, 10];

export const FIVE_FOOT_WAY: LofiSong = {
  id: 'five-foot-way',
  title: 'Five-Foot Way',
  cn: '五脚基',
  key: 65,
  bpm: 78,
  seed: 11,
  a: [[53, MAJ7], [52, M7], [50, M9], [48, MAJ9], [46, MAJ7], [45, M7], [43, M9], [48, SUS]],
  b: [[50, M9], [55, DOM7], [48, MAJ7], [45, M7], [46, MAJ9], [48, DOM7], [53, MAJ7], [48, SUS]],
  licence: { melody: 'Original (ZǒuBa)', status: ORIG },
};

export const AFTER_RAIN: LofiSong = {
  id: 'after-rain',
  title: 'After the Rain',
  cn: '雨后',
  key: 62,
  bpm: 72,
  seed: 29,
  a: [[55, MAJ7], [54, M7], [52, M9], [57, DOM7], [50, MAJ9], [47, M7], [52, M9], [57, SUS]],
  b: [[47, M9], [52, M7], [55, MAJ9], [50, MAJ7], [47, M7], [54, M7], [52, M9], [57, DOM7]],
  licence: { melody: 'Original (ZǒuBa)', status: ORIG },
};
