// 读一读: short graded stories in the teacher's phone app (the extensive-reading idea behind Du
// Chinese and graded readers). Each one unlocks after a lesson and is built almost entirely from
// words the course has taught by then, so it is easy, meaningful input: a second and third
// encounter with the same chunks in a new situation. Read along, tap a line to hear it, choose how
// much support you see (汉字 + pinyin + English → 汉字 only). No questions.
import type { Line } from './types';
import { L } from './types';

export interface Story {
  id: string;
  cn: string;
  py: string;
  title: string;
  /** unlocks after this lesson ('tour' = after finishing the walking tour) */
  after: string;
  /** taught words it recycles (checked: all taught by `after` and what it builds on) */
  uses: string[];
  lines: Line[];
}

const N = 'Narrator';

export const STORIES: Story[] = [
  {
    id: 'st-kopi',
    cn: '一杯咖啡乌',
    py: 'yì bēi kā fēi wū',
    title: 'One kopi-o',
    after: 'kopi',
    uses: ['ayi', 'woyao', 'yibei', 'kafeiwu', 'shaotian', 'dabao', 'xiexie', 'kuai', 'tingbudong', 'zaishuoyici', 'manyidian'],
    lines: [
      L(N, '早上，我去麦士威。', 'zǎo shang, wǒ qù mài shì wēi.', 'In the morning I go to Maxwell.'),
      L('我', '阿姨，我要一杯咖啡乌，少甜。', 'ā yí, wǒ yào yì bēi kā fēi wū, shǎo tián.', 'Auntie, one kopi-o, less sweet.'),
      L('阿姨', '在这里喝还是打包？', 'zài zhè lǐ hē hái shi dǎ bāo?', 'Drink here or takeaway?'),
      L('我', '听不懂。请慢一点，再说一次。', 'tīng bu dǒng. qǐng màn yì diǎn, zài shuō yí cì.', "I don't understand. Slower please, say it again."),
      L('阿姨', '在这里喝……还是……打包？', 'zài zhè lǐ hē … hái shi … dǎ bāo?', 'Drink here… or… takeaway?'),
      L('我', '打包，谢谢！', 'dǎ bāo, xiè xie!', 'Takeaway, thanks!'),
      L('阿姨', '一块八。', 'yí kuài bā.', '$1.80.'),
    ],
  },
  {
    id: 'st-chickenrice',
    cn: '两份鸡饭',
    py: 'liǎng fèn jī fàn',
    title: 'Two plates of chicken rice',
    after: 'chickenrice',
    uses: ['woyao', 'liang2', 'fen', 'jifan', 'zaizhelichi', 'dabao', 'haochi', 'kuai', 'zheshishenme', 'hainanjifan'],
    lines: [
      L(N, '中午，我和朋友去天天。', 'zhōng wǔ, wǒ hé péng you qù tiān tiān.', 'At noon my friend and I go to Tian Tian.'),
      L('朋友', '这是什么？', 'zhè shì shén me?', 'What is this?'),
      L('我', '这是海南鸡饭。很好吃！', 'zhè shì hǎi nán jī fàn. hěn hǎo chī!', "It's Hainanese chicken rice. Delicious!"),
      L('我', '阿姨，我要两份鸡饭。', 'ā yí, wǒ yào liǎng fèn jī fàn.', 'Auntie, two plates of chicken rice please.'),
      L('阿姨', '在这里吃还是打包？', 'zài zhè lǐ chī hái shi dǎ bāo?', 'Eat here or takeaway?'),
      L('我', '在这里吃。', 'zài zhè lǐ chī.', 'Eat here.'),
      L('阿姨', '十块。', 'shí kuài.', 'Ten dollars.'),
      L('朋友', '好吃！', 'hǎo chī!', 'Delicious!'),
    ],
  },
  {
    id: 'st-lost',
    cn: '佛牙寺在哪里？',
    py: 'fó yá sì zài nǎ lǐ?',
    title: 'Where is the temple?',
    after: 'directions',
    uses: ['qingwen', 'foyasi', 'zainali', 'zhizou', 'zuozhuan', 'youzhuan', 'qianmian', 'buhaoyisi', 'tingbudong', 'manyidian', 'xiexie', 'bukeqi'],
    lines: [
      L('游客', '不好意思，请问，佛牙寺在哪里？', 'bù hǎo yì si, qǐng wèn, fó yá sì zài nǎ lǐ?', 'Excuse me, where is the Buddha Tooth temple?'),
      L('我', '佛牙寺？直走，然后右转。', 'fó yá sì? zhí zǒu, rán hòu yòu zhuǎn.', 'The temple? Straight on, then turn right.'),
      L('游客', '听不懂。请慢一点。', 'tīng bu dǒng. qǐng màn yì diǎn.', "I don't understand. Slower, please."),
      L('我', '直走……右转……在前面。', 'zhí zǒu … yòu zhuǎn … zài qián mian.', 'Straight on… turn right… it is ahead.'),
      L('游客', '右转，不是左转？', 'yòu zhuǎn, bú shì zuǒ zhuǎn?', 'Right, not left?'),
      L('我', '对，右转。', 'duì, yòu zhuǎn.', 'Yes, right.'),
      L('游客', '谢谢你！', 'xiè xie nǐ!', 'Thank you!'),
      L('我', '不客气！', 'bú kè qi!', "You're welcome!"),
    ],
  },
  {
    id: 'st-bus',
    cn: '坐巴士',
    py: 'zuò bā shì',
    title: 'Taking the bus',
    after: 'bus',
    uses: ['bashi', 'zuo-sit', 'jihao', 'bus80', 'gangwan', 'qu', 'qingwen', 'daole', 'xiexie', 'bashizhan'],
    lines: [
      L(N, '我在巴士站。我要去港湾。', 'wǒ zài bā shì zhàn. wǒ yào qù gǎng wān.', "I'm at the bus stop. I want to go to HarbourFront."),
      L('我', '阿姨，请问，去港湾坐几号？', 'ā yí, qǐng wèn, qù gǎng wān zuò jǐ hào?', 'Auntie, excuse me, which number goes to HarbourFront?'),
      L('阿姨', '八十号。', 'bā shí hào.', 'The 80.'),
      L('我', '十八号？', 'shí bā hào?', 'The 18?'),
      L('阿姨', '不是，八十号！', 'bú shì, bā shí hào!', 'No, the 80!'),
      L(N, '八十号来了。我坐巴士。', 'bā shí hào lái le. wǒ zuò bā shì.', 'The 80 comes. I get on.'),
      L('司机', '港湾，到了！', 'gǎng wān, dào le!', "HarbourFront, we're here!"),
    ],
  },
  {
    id: 'st-temple',
    cn: '可以拍照吗？',
    py: 'kě yǐ pāi zhào ma?',
    title: 'May I take a photo?',
    after: 'temple',
    uses: ['keyi', 'bukeyi', 'paizhao', 'ma', 'anjing', 'zheli', 'foyasi', 'haode', 'xiexie'],
    lines: [
      L(N, '今天我去佛牙寺。', 'jīn tiān wǒ qù fó yá sì.', 'Today I go to the Buddha Tooth temple.'),
      L('我', '你好！这里可以拍照吗？', 'nǐ hǎo! zhè lǐ kě yǐ pāi zhào ma?', 'Hello! May I take photos here?'),
      L('义工', '外面可以。里面不可以。', 'wài miàn kě yǐ. lǐ miàn bù kě yǐ.', 'Outside, yes. Inside, no.'),
      L('我', '好的，谢谢。', 'hǎo de, xiè xie.', 'OK, thank you.'),
      L('义工', '里面请安静。', 'lǐ miàn qǐng ān jìng.', 'Inside, please be quiet.'),
      L(N, '里面很安静。', 'lǐ miàn hěn ān jìng.', 'Inside it is very quiet.'),
    ],
  },
  {
    id: 'st-hot',
    cn: '今天很热',
    py: 'jīn tiān hěn rè',
    title: "It's hot today",
    after: 'smalltalk',
    uses: ['chifanlema', 'chileo', 'jintianhenre', 'dui', 'xihuan', 'hen', 'yibei', 'bingde', 'he'],
    lines: [
      L('叔叔', '吃饭了吗？', 'chī fàn le ma?', 'Eaten yet?'),
      L('我', '吃了！今天很热。', 'chī le! jīn tiān hěn rè.', "Yes! It's hot today."),
      L('叔叔', '对，很热！你喜欢新加坡吗？', 'duì, hěn rè! nǐ xǐ huan xīn jiā pō ma?', 'Yes, very! Do you like Singapore?'),
      L('我', '很喜欢！', 'hěn xǐ huan!', 'Very much!'),
      L('叔叔', '喝一杯冰的吧！', 'hē yì bēi bīng de ba!', 'Have something iced!'),
    ],
  },
  {
    id: 'st-plans',
    cn: '明天见',
    py: 'míng tiān jiàn',
    title: 'See you tomorrow',
    after: 'plans',
    uses: ['mingtian', 'shangwu', 'xiawu', 'jidian', 'dian-oclock', 'xianzai', 'mingtianjian', 'women', 'foyasi', 'haode'],
    lines: [
      L('朋友', '现在几点？', 'xiàn zài jǐ diǎn?', 'What time is it?'),
      L('我', '下午两点。', 'xià wǔ liǎng diǎn.', 'Two in the afternoon.'),
      L('朋友', '我要走了。我们明天去佛牙寺吧！', 'wǒ yào zǒu le. wǒ men míng tiān qù fó yá sì ba!', "I've got to go. Let's go to the temple tomorrow!"),
      L('我', '好的！几点？', 'hǎo de! jǐ diǎn?', 'OK! What time?'),
      L('朋友', '上午十点。', 'shàng wǔ shí diǎn.', '10 a.m.'),
      L('我', '好，明天见！', 'hǎo, míng tiān jiàn!', 'Great, see you tomorrow!'),
    ],
  },
  {
    id: 'st-tour',
    cn: '牛车水散步',
    py: 'niú chē shuǐ sàn bù',
    title: 'A walk through Chinatown',
    after: 'tour',
    uses: ['jie', 'dianwu', 'wujiaoji', 'miao', 'huijiaotang', 'foyasi', 'basha', 'tanwei', 'shushizhongxin', 'xiayu'],
    lines: [
      L(N, '今天我和黄老师去散步。', 'jīn tiān wǒ hé huáng lǎo shī qù sàn bù.', 'Today I went for a walk with Mdm Ng.'),
      L(N, '宝塔街有很多店屋。', 'bǎo tǎ jiē yǒu hěn duō diàn wū.', 'Pagoda Street has lots of shophouses.'),
      L(N, '下雨了！我们走五脚基。', 'xià yǔ le! wǒ men zǒu wǔ jiǎo jī.', 'It rained! We walked under the five-foot way.'),
      L(N, '一条路上，有兴都庙，有回教堂，也有佛牙寺。', 'yì tiáo lù shang, yǒu xīng dū miào, yǒu huí jiào táng, yě yǒu fó yá sì.', 'On one road: a Hindu temple, a mosque and the Buddha Tooth temple.'),
      L(N, '麦士威熟食中心以前是巴刹。', 'mài shì wēi shú shí zhōng xīn yǐ qián shì bā shā.', 'Maxwell Food Centre used to be a market.'),
      L(N, '现在有很多摊位。我们喝咖啡！', 'xiàn zài yǒu hěn duō tān wèi. wǒ men hē kā fēi!', 'Now it has lots of stalls. We had coffee!'),
    ],
  },
  {
    id: 'st-police',
    cn: '对不起',
    py: 'duì bu qǐ',
    title: 'Sorry, officer',
    after: 'police',
    uses: ['jingcha', 'tingche', 'xiache', 'duibuqi', 'buzhidao', 'buhaoyisi'],
    lines: [
      L('警察', '停车！', 'tíng chē!', 'Stop the car!'),
      L(N, '我停车。', 'wǒ tíng chē.', 'I stop.'),
      L('警察', '下车！你开车太快了。', 'xià chē! nǐ kāi chē tài kuài le.', 'Out of the car! You were driving too fast.'),
      L('我', '对不起！我不知道。', 'duì bu qǐ! wǒ bù zhī dào.', "I'm sorry! I didn't know."),
      L('警察', '你会说华语吗？', 'nǐ huì shuō huá yǔ ma?', 'Do you speak Mandarin?'),
      L('我', '不好意思，我的华语不好。', 'bù hǎo yì si, wǒ de huá yǔ bù hǎo.', "Sorry, my Mandarin isn't good."),
      L('警察', '好，慢一点开车！', 'hǎo, màn yì diǎn kāi chē!', 'OK. Drive slower!'),
    ],
  },
];
