// 牛车水散步: 黄老师's walking tour of Chinatown, the way Mandarin schools run a "language walk":
// at each stop a short story in simple Mandarin (with pinyin and English support), two or three
// words you can see right there, and one small task. Six stops, about 600 m, Maxwell to Jamae.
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
  blurb: 'Six stops from Maxwell to Jamae Mosque with 黄老师: a story, a few words you can see, a small task at each.',
  after: ['greetings'],
  stops: [
    {
      id: 'maxwell',
      place: { spot: TEACHER.spot, caption: 'Maxwell Food Centre', r: 10 },
      cn: '麦士威熟食中心',
      py: 'mài shì wēi shú shí zhōng xīn',
      title: 'Maxwell Food Centre',
      story: [
        L(T, '这是麦士威熟食中心。', 'zhè shì mài shì wēi shú shí zhōng xīn.', 'This is Maxwell Food Centre.'),
        L(T, '以前这里是巴刹。', 'yǐ qián zhè lǐ shì bā shā.', 'It used to be a market.'),
        L(T, '现在有很多摊位，很好吃！', 'xiàn zài yǒu hěn duō tān wèi, hěn hǎo chī!', 'Now there are lots of stalls. Delicious!'),
      ],
      background: 'Maxwell began as a market (巴刹, from Malay "pasar") and became a hawker centre when Singapore moved its street hawkers into purpose-built centres. Singapore\'s hawker culture is on UNESCO\'s intangible heritage list (2020).',
      teach: ['shushizhongxin', 'basha', 'tanwei'],
      ask: () => mk('tour-1', '牛车水散步 · Maxwell', '巴刹 bāshā is a Singapore word, from Malay. It means:', opt('巴刹', 'bā shā', 'a market'), [opt('摊位', 'tān wèi', 'a stall'), opt('熟食中心', 'shú shí zhōng xīn', 'a hawker centre')], { tests: ['巴刹'], hint: '巴刹 = pasar, a market.', optionLang: 'english' }),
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
      background: 'Built in the style of a Tang-dynasty temple and opened in 2007, it houses a relic venerated as a tooth of the Buddha on its upper floor.',
      teach: ['foyasi', 'si', 'fo'],
      ask: () => mk('tour-2', '牛车水散步 · Buddha Tooth', '寺 is in the name. 寺 means:', opt('寺', 'sì', 'a Buddhist temple'), [opt('街', 'jiē', 'a street'), opt('店', 'diàn', 'a shop')], { tests: ['寺'], hint: '寺 sì is a Buddhist temple; 庙 miào is any temple.', optionLang: 'english' }),
    },
    {
      id: 'smith-street',
      place: { at: { x: -64, z: 106 }, caption: 'Smith Street', r: 14 },
      cn: '史密斯街',
      py: 'shǐ mì sī jiē',
      title: 'Smith Street',
      story: [
        L(T, '这是史密斯街。', 'zhè shì shǐ mì sī jiē.', 'This is Smith Street.'),
        L(T, '晚上这里有很多吃的。', 'wǎn shang zhè lǐ yǒu hěn duō chī de.', 'In the evening there is lots to eat here.'),
        L(T, '史密斯是英文名字。', 'shǐ mì sī shì yīng wén míng zi.', '"Smith" is an English name.'),
      ],
      background: 'Most Chinatown streets have sound-loan Chinese names: 史密斯 shǐ mì sī is just "Smith". Smith Street is now Chinatown Food Street in the evenings.',
      teach: ['jie', 'lu', 'wanshang'],
      ask: () => mk('tour-3', '牛车水散步 · Smith Street', 'On the street sign, the last character 街 means:', opt('街', 'jiē', 'street'), [opt('路', 'lù', 'road'), opt('寺', 'sì', 'temple')], { tests: ['街'], hint: 'Street names put the type last: 街 street, 路 road.', optionLang: 'english', sign: { text: '史密斯街', focus: '街', bg: '#24527a', fg: '#ffffff', en: 'Smith Street' } }),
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
        L(T, '在牛车水，有很多不同的庙。', 'zài niú chē shuǐ, yǒu hěn duō bù tóng de miào.', 'In Chinatown there are many different temples.'),
      ],
      background: 'Founded in 1827, Singapore\'s oldest Hindu temple sits in the middle of Chinatown. Its tall gateway tower (gopuram) gave Pagoda Street its name.',
      teach: ['miao', 'xinjiapo'],
      ask: () => mk('tour-4', '牛车水散步 · Sri Mariamman', 'Listen. Which word did 黄老师 say?', opt('庙', 'miào', 'temple'), [opt('猫', 'māo', 'cat'), opt('秒', 'miǎo', 'second (of time)')], { tests: ['庙'], hint: 'miào falls (4th tone). māo is level, miǎo dips.', audio: '庙', optionLang: 'both' }),
    },
    {
      id: 'pagoda-street',
      place: { spot: 'landmark-pagoda', caption: 'Pagoda Street', r: 14 },
      cn: '宝塔街',
      py: 'bǎo tǎ jiē',
      title: 'Pagoda Street',
      story: [
        L(T, '这是宝塔街。', 'zhè shì bǎo tǎ jiē.', 'This is Pagoda Street.'),
        L(T, '这些是店屋。下面是五脚基。', 'zhè xiē shì diàn wū. xià miàn shì wǔ jiǎo jī.', 'These are shophouses. Underneath is the five-foot way.'),
        L(T, '下雨的时候，走五脚基！', 'xià yǔ de shí hou, zǒu wǔ jiǎo jī!', 'When it rains, walk under the five-foot way!'),
      ],
      background: 'Shophouses had the shop downstairs and the family upstairs. The covered walkway in front, the five-foot way, was required by Singapore\'s 1822 town plan.',
      teach: ['dianwu', 'wujiaoji', 'xiayu'],
      ask: () => mk('tour-5', '牛车水散步 · Pagoda Street', 'A shophouse is:', opt('店屋', 'diàn wū', 'a shophouse'), [opt('五脚基', 'wǔ jiǎo jī', 'the five-foot way'), opt('宝塔', 'bǎo tǎ', 'a pagoda')], { tests: ['店屋'], hint: '店 shop + 屋 house.', optionLang: 'both' }),
    },
    {
      id: 'jamae',
      place: { spot: 'landmark-jamae-mosque', caption: 'Jamae Mosque', r: 16 },
      cn: '詹美回教堂',
      py: 'zhān měi huí jiào táng',
      title: 'Jamae Mosque',
      story: [
        L(T, '这是詹美回教堂。', 'zhè shì zhān měi huí jiào táng.', 'This is the Jamae Mosque.'),
        L(T, '新加坡人说回教堂。', 'xīn jiā pō rén shuō huí jiào táng.', 'Singaporeans say 回教堂 for a mosque.'),
        L(T, '我们到了！谢谢你跟我走。', 'wǒ men dào le! xiè xie nǐ gēn wǒ zǒu.', "We're here! Thank you for walking with me."),
      ],
      background: 'Built in the 1820s and 1830s by Chulia Muslims from South India, it is one of Singapore\'s oldest mosques: a Hindu temple, a mosque and a Buddhist temple within a few hundred metres.',
      teach: ['huijiaotang', 'qingzhensi', 'niucheshui'],
      ask: () => mk('tour-6', '牛车水散步 · Jamae Mosque', 'In Singapore Mandarin, a mosque is usually:', opt('回教堂', 'huí jiào táng', 'mosque (Singapore word)'), [opt('佛牙寺', 'fó yá sì', 'Buddha Tooth temple'), opt('店屋', 'diàn wū', 'shophouse')], { tests: ['回教堂'], hint: '回教堂 in Singapore; the mainland word is 清真寺.', optionLang: 'both' }),
    },
  ],
};

/** The closing card after the last stop: Chinatown's own name. */
export const TOUR_END = {
  line: L(T, '牛车水，就是"牛车的水"。', 'niú chē shuǐ, jiù shì "niú chē de shuǐ".', 'Niucheshui: "the bullock carts\' water".'),
  note: 'In the 1800s Chinatown had no piped water: it was brought in on bullock carts. The Malay name Kreta Ayer means the same thing. That is why Chinatown is 牛车水.',
};
