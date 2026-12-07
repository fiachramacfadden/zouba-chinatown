// 牛车水散步: 黄老师's walking tour of Chinatown, the way Mandarin schools run a "language walk":
// at each stop a short story in simple Mandarin (with pinyin and English support), two or three
// words you can see right there, and one small task. Six stops, about 900 m: Pagoda Street, past
// a Hindu temple, a mosque and a Buddhist temple, to kopi at Maxwell where 黄老师 sits.
// History is kept to what is well documented; dates are given only where they are.
import type { TourDef } from './types';
import { L, opt } from './types';
import { mk } from './content';
import { TEACHER } from './teacher';

const T = TEACHER.cn;

export const TOUR: TourDef = {
  id: 'chinatown-walk',
  cn: '牛车水散步',
  py: 'niú chē shuǐ sàn bù',
  title: 'A walk through Chinatown',
  blurb: 'Six stops with 黄老师, from Pagoda Street past three places of worship to kopi at Maxwell: a short story, a few words you can see right there, and one small task at each.',
  after: ['greetings'],
  stops: [
    {
      id: 'pagoda-street',
      place: { spot: 'landmark-pagoda', caption: 'Pagoda Street', r: 14 },
      cn: '宝塔街',
      py: 'bǎo tǎ jiē',
      title: 'Pagoda Street',
      story: [
        L(T, '这是宝塔街。', 'zhè shì bǎo tǎ jiē.', 'This is Pagoda Street.'),
        L(T, '这些是店屋。下面是店，上面是家。', 'zhè xiē shì diàn wū. xià miàn shì diàn, shàng miàn shì jiā.', 'These are shophouses. The shop is downstairs, the home upstairs.'),
        L(T, '下雨的时候，走五脚基！', 'xià yǔ de shí hou, zǒu wǔ jiǎo jī!', 'When it rains, walk under the five-foot way!'),
      ],
      background: 'Shophouses had the business downstairs and the family upstairs. The covered walkway in front, the "five-foot way", was required by the 1822 town plan. In the 1800s many of these rooms were packed with newly arrived labourers; the Chinatown Heritage Centre on this street has restored some of them.',
      teach: ['jie', 'dianwu', 'wujiaoji', 'xiayu'],
      ask: () => mk('tour-1', '牛车水散步 · Pagoda Street', 'Street names put the type last. On this sign, 街 means:', opt('街', 'jiē', 'street'), [opt('店屋', 'diàn wū', 'shophouse'), opt('五脚基', 'wǔ jiǎo jī', 'five-foot way')], { tests: ['街'], hint: '宝塔 pagoda + 街 street.', optionLang: 'english', sign: { text: '宝塔街', focus: '街', bg: '#24527a', fg: '#ffffff', en: 'Pagoda Street' } }),
    },
    {
      id: 'sri-mariamman',
      place: { spot: 'landmark-mariamman', caption: 'Sri Mariamman Temple', r: 16 },
      cn: '马里安曼兴都庙',
      py: 'mǎ lǐ ān màn xīng dū miào',
      title: 'Sri Mariamman Temple',
      story: [
        L(T, '这是马里安曼兴都庙。', 'zhè shì mǎ lǐ ān màn xīng dū miào.', 'This is the Sri Mariamman Temple.'),
        L(T, '它是新加坡最老的兴都庙。', 'tā shì xīn jiā pō zuì lǎo de xīng dū miào.', "It is Singapore's oldest Hindu temple."),
        L(T, '宝塔街的"宝塔"，就是这个！', 'bǎo tǎ jiē de "bǎo tǎ", jiù shì zhè ge!', 'The "pagoda" in Pagoda Street is this!'),
      ],
      background: "Founded in 1827, Singapore's oldest Hindu temple stands in the middle of Chinatown. Its tall gateway tower (the gopuram) is the \"pagoda\" that gave Pagoda Street its name.",
      teach: ['miao', 'xinjiapo'],
      // Tone perception: one syllable, three tones. Only 庙 is a taught word; the options are tones.
      ask: () => mk('tour-2', '牛车水散步 · Listen for the tone', 'Listen to 庙 "temple". Which tone did you hear?', opt('miào', 'miào', 'miào · falls, like a firm "No!"'), [opt('miāo', 'miāo', 'miāo · high and level'), opt('miǎo', 'miǎo', 'miǎo · low and dipping')], { tests: ['庙'], hint: '庙 is miào, 4th tone: it falls from high to low.', audio: '庙', optionLang: 'english' }),
    },
    {
      id: 'jamae',
      place: { spot: 'landmark-jamae-mosque', caption: 'Jamae Mosque', r: 16 },
      cn: '詹美回教堂',
      py: 'zhān měi huí jiào táng',
      title: 'Jamae Mosque',
      story: [
        L(T, '这是詹美回教堂。', 'zhè shì zhān měi huí jiào táng.', 'This is the Jamae Mosque.'),
        L(T, '新加坡人说"回教堂"。', 'xīn jiā pō rén shuō "huí jiào táng".', 'Singaporeans say 回教堂 for a mosque.'),
        L(T, '一条路，有兴都庙，也有回教堂。', 'yì tiáo lù, yǒu xīng dū miào, yě yǒu huí jiào táng.', 'One road, with a Hindu temple and a mosque.'),
      ],
      background: "Built in the 1820s and 1830s by Chulia Muslims from South India's Coromandel coast, it is one of Singapore's oldest mosques. A Hindu temple, a mosque and, a few minutes on, a Buddhist temple: South Bridge Road in one walk.",
      teach: ['huijiaotang', 'qingzhensi'],
      ask: () => mk('tour-3', '牛车水散步 · Jamae Mosque', 'In Singapore, a mosque is usually called:', opt('回教堂', 'huí jiào táng', 'mosque (the usual Singapore word)'), [opt('庙', 'miào', 'temple'), opt('店屋', 'diàn wū', 'shophouse')], { tests: ['回教堂'], hint: '回教堂 in Singapore; you will also see 清真寺, the usual word in China.', optionLang: 'both' }),
    },
    {
      id: 'smith-street',
      place: { at: { x: -64, z: 106 }, caption: 'Smith Street', r: 14 },
      cn: '史密斯街',
      py: 'shǐ mì sī jiē',
      title: 'Smith Street',
      story: [
        L(T, '这是史密斯街。', 'zhè shì shǐ mì sī jiē.', 'This is Smith Street.'),
        L(T, '"史密斯"是英文名字：Smith。', '"shǐ mì sī" shì yīng wén míng zi: Smith.', '"Shimisi" is an English name: Smith.'),
        L(T, '晚上这里有很多吃的。', 'wǎn shang zhè lǐ yǒu hěn duō chī de.', 'In the evening there is lots to eat here.'),
      ],
      background: 'Many Chinatown streets carry sound-loan names: 史密斯 shǐmìsī is simply "Smith". It was once called "theatre street" after the Lai Chun Yuen Cantonese opera house (1887); since 2001 part of it has been Chinatown Food Street in the evenings. Street names end in 街 "street" or 路 "road".',
      teach: ['lu', 'wanshang'],
      ask: () => mk('tour-4', '牛车水散步 · Smith Street', 'Smith Street meets South Bridge Road. On this sign, the last character means:', opt('路', 'lù', 'road'), [opt('街', 'jiē', 'street'), opt('庙', 'miào', 'temple')], { tests: ['路'], hint: '街 jiē is a street, 路 lù a road.', optionLang: 'english', sign: { text: '桥南路', focus: '路', bg: '#24527a', fg: '#ffffff', en: 'South Bridge Road' } }),
    },
    {
      id: 'buddha-tooth',
      place: { spot: 'landmark-temple', caption: 'Buddha Tooth Relic Temple', r: 16 },
      cn: '佛牙寺',
      py: 'fó yá sì',
      title: 'Buddha Tooth Relic Temple',
      story: [
        L(T, '这是佛牙寺。', 'zhè shì fó yá sì.', 'This is the Buddha Tooth Relic Temple.'),
        L(T, '它很新，二零零七年开的。', 'tā hěn xīn, èr líng líng qī nián kāi de.', 'It is new: it opened in 2007.'),
        L(T, '里面请安静。', 'lǐ miàn qǐng ān jìng.', 'Inside, please be quiet.'),
      ],
      background: 'Built in a Tang-dynasty style and opened in 2007, it keeps a relic venerated as a tooth of the Buddha on an upper floor. 寺 sì is a Buddhist temple; 庙 miào is any temple.',
      teach: ['foyasi', 'si', 'fo'],
      ask: () => mk('tour-5', '牛车水散步 · Buddha Tooth', '寺 is the last character of 佛牙寺. 寺 means:', opt('寺', 'sì', 'a Buddhist temple'), [opt('街', 'jiē', 'a street'), opt('回教堂', 'huí jiào táng', 'a mosque')], { tests: ['寺'], hint: '寺 sì is a Buddhist temple.', optionLang: 'english' }),
    },
    {
      id: 'maxwell',
      place: { spot: TEACHER.spot, caption: 'Maxwell Food Centre', r: 10 },
      cn: '麦士威熟食中心',
      py: 'mài shì wēi shú shí zhōng xīn',
      title: 'Maxwell Food Centre',
      story: [
        L(T, '我们到了！这是麦士威熟食中心。', 'wǒ men dào le! zhè shì mài shì wēi shú shí zhōng xīn.', "We're here! This is Maxwell Food Centre."),
        L(T, '以前这里是巴刹。现在有很多摊位。', 'yǐ qián zhè lǐ shì bā shā. xiàn zài yǒu hěn duō tān wèi.', 'It used to be a market. Now there are lots of stalls.'),
        L(T, '走了很久，喝咖啡吧！', 'zǒu le hěn jiǔ, hē kā fēi ba!', "We've walked a long way. Let's have a coffee!"),
      ],
      background: 'Maxwell began as a market (巴刹, from Malay "pasar") and later became a hawker centre. Singapore\'s hawker culture was added to UNESCO\'s list of intangible cultural heritage in 2020.',
      teach: ['shushizhongxin', 'basha', 'tanwei'],
      ask: () => mk('tour-6', '牛车水散步 · Maxwell', '巴刹 bāshā is a Singapore word, from Malay. It means:', opt('巴刹', 'bā shā', 'a market'), [opt('摊位', 'tān wèi', 'a stall'), opt('熟食中心', 'shú shí zhōng xīn', 'a hawker centre')], { tests: ['巴刹'], hint: '巴刹 = pasar, a market.', optionLang: 'english' }),
    },
  ],
};

/** The closing card after the last stop: Chinatown's own name. */
export const TOUR_END = {
  line: L(T, '牛车水，就是"牛车的水"。', 'niú chē shuǐ, jiù shì "niú chē de shuǐ".', 'Niucheshui: "the bullock carts\' water".'),
  note: 'In the 1800s Chinatown had no piped water: carts pulled by bullocks brought it in from wells. The Malay name Kreta Ayer, "water cart", says the same thing, and the MRT station is 牛车水站. That is why Chinatown is 牛车水.',
};
