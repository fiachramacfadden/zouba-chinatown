# Business names: what was renamed and what was kept

9 December 2026. Branch `am-names`, made from `am-integrate2`. This page is for the owner to review and overrule.

The rule applied:

1. **Keep** real names of small local and heritage businesses that appear only as a sign on the street.
2. **Rename** global and national giants to invented names of the same kind of business.
3. **Featured** places (walk-in rooms, hawker stalls the player orders from or is spoken to by, anything a mission is built around) get an invented name that sounds close to the original.

The machine-readable copy of both tables is `tools/names/nameMap.json`. `node tools/names/names.mjs check` fails if an old name comes back; `node tools/names/names.mjs rename "<from>" "<to>"` changes a name everywhere in one go (then update the map and this page).

Not changed, as instructed: taxi and bus operator liveries and wordmarks; the story company "Megaswee"; the Tong Ah Building name and its 東亞 facade lettering (`src/game/keongSaikWedge.ts`); street names; landmark names.

Internal identifiers that players never see were left alone so saves, spot ids and the browser gates keep working: `yakun`, `tongah`, `limcheeguan`, `medhall`, `souvenir`, `seven`, `interior-yakun`, `stall-tiantian`, `tiantian`, `oh-tiantian`, file names such as `src/interiors/places/yakun.ts`, and function names such as `buildYaKun`.

## Rule 3: featured places

| Old name | New name | Rule | What it is | Files touched |
|---|---|---|---|---|
| Ya Kun Kaya Toast / 亚坤 (亞坤) | Ya Kuan Kaya Toast / 亚宽 (亞寬) | 3 | walk-in kaya toast coffee shop | `docs/learn/LEARN_UX.md`, `docs/prototype/CHINATOWN_CHECKLIST.md`, `src/game/cornerFeatures.ts`, `src/game/rbAttire.ts`, `src/game/shophouses.ts`, `src/interiors/menus.ts`, `src/interiors/missions.ts`, `src/interiors/places/yakun.ts`, `src/interiors/places/yakunShell.ts`, `src/interiors/props.ts`, `src/interiors/types.ts`, `src/learn/lexicon.ts`, `src/missions/content.ts` |
| Tong Ah Eating House / 東亞餐室 (东亚餐室) | Tong Ann Eating House / 東安餐室 (东安餐室) | 3 | walk-in eating house | `src/game/shopfrontData.ts`, `src/interiors/menus.ts`, `src/interiors/missions.ts`, `src/interiors/places/shops.ts`, `src/learn/lexicon.ts`, `src/missions/content.ts` |
| Lim Chee Guan / 林志源 | Lim Chye Guan / 林才源 | 3 | walk-in bak kwa shop | `docs/prototype/CHINATOWN_CHECKLIST.md`, `src/game/rbAttire.ts`, `src/game/shopfrontData.ts`, `src/interiors/menus.ts`, `src/interiors/missions.ts`, `src/interiors/places/shops.ts`, `src/missions/content.ts` |
| Thye Shan Medical Hall / 泰山藥行 (泰山药行) | Thye Shen Medical Hall / 泰生藥行 (泰生药行) | 3 | walk-in medical hall | `src/game/shopfrontData.ts`, `src/interiors/menus.ts`, `src/interiors/missions.ts`, `src/interiors/places/shops.ts` |
| Giftmaster / GIFTMASTER SOUVENIRS | Giftmaker / GIFTMAKER SOUVENIRS | 3 | walk-in souvenir shop | `src/game/shopfrontData.ts`, `src/interiors/menus.ts`, `src/interiors/missions.ts`, `src/interiors/places/shops.ts`, `src/missions/content.ts` |
| 7-Eleven / 7-ELEVEN / 7-ELEVEn | 8-Twelve / 8-TWELVE | 2 and 3 | convenience chain; one walk-in outlet and ten street signs | `src/game/rbAttire.ts`, `src/game/shopfrontData.ts`, `src/interiors/menus.ts`, `src/interiors/missions.ts`, `src/interiors/places/shops.ts`, `src/missions/content.ts` |
| Tian Tian Hainanese Chicken Rice / 天天海南鸡饭 | Tian Xian Hainanese Chicken Rice / 天鲜海南鸡饭 (tiān xiān) | 3 | hawker stall (orders, missions, lessons, voiced) | `DEMO_SCRIPT.md`, `docs/learning/DESIGN.md`, `docs/review/LEARNING_GAME_REVIEW.md`, `docs/story/HONGLE.md`, `src/App.tsx`, `src/components/learn/LearnLayer.tsx`, `src/food/stalls.ts`, `src/game/chinatownGps.ts`, `src/game/maxwellStalls.ts`, `src/learn/registry.ts`, `src/lessons/content.ts`, `src/lessons/curriculum.ts`, `src/lessons/errands.ts`, `src/lessons/listening.ts`, `src/lessons/review.ts`, `src/lessons/stories.ts`, `src/missions/content.ts`, `tools/gates/first10.mjs`, `tools/gates/open.mjs`, `tools/gates/order_check.mjs` |
| Zhen Zhen Cantonese Porridge / 真真广东粥品 | Zhen Zheng Cantonese Porridge / 真正广东粥品 | 3 | hawker stall (orders) | `src/food/stalls.ts`, `src/game/maxwellStalls.ts`, `src/learn/registry.ts` |
| Maxwell Fuzhou Oyster Cake / 麦士威福州蛎饼 | Ah Wei Fuzhou Oyster Cake / 阿威福州蛎饼 | 3 | hawker stall (orders) | `src/food/stalls.ts`, `src/game/maxwellStalls.ts`, `src/learn/registry.ts` |
| Fu Shun (Shao La) Roast Duck & Noodle / 福顺广式烧腊面 | Fu Sheng (Shao La) Roast Duck & Noodle / 福盛广式烧腊面 | 3 | hawker stall (orders) | `src/App.tsx`, `src/food/stalls.ts`, `src/game/chinatownGps.ts`, `src/game/maxwellStalls.ts`, `src/learn/registry.ts` |
| Marina South Hokkien Mee & Laksa / 滨海炒福建虾面·叻沙 | Marina Shore Hokkien Mee & Laksa / 海滨炒福建虾面·叻沙 | 3 | hawker stall (orders) | `src/food/stalls.ts`, `src/game/maxwellStalls.ts`, `src/learn/registry.ts` |
| China Street (Heritage) Fritters / 中国街传统五香虾饼 | Chin Chew Street (Heritage) Fritters / 珍珠街传统五香虾饼 | 3 | hawker stall (orders) | `src/food/stalls.ts`, `src/game/maxwellStalls.ts`, `src/learn/registry.ts` |
| Tai Hwa Style Bak Chor Mee / 大华肉脞面 | Dai Fatt Bak Chor Mee / 大发肉脞面 | 3 | hawker roster stall alluding to a well-known stall | `src/game/maxwellStalls.ts` |

Notes on these:

- **Ya Kuan Kaya Toast / 亚宽** is the owner's choice. The seal lightbox and the poster now read 亞寬 (traditional, as the signs were drawn).
- **Tian Xian / 天鲜** (tiān xiān, "fresh every day" in spirit: 天 day + 鲜 fresh). The one taught line that names the stall, in the graded story `st-chickenrice`, now reads 中午，我和朋友去天鲜。 / zhōng wǔ, wǒ hé péng you qù tiān xiān. 鲜 already has a character note (`src/learn/chars.ts`), and the lexicon, quiz-gate and word-budget checks pass.
- **Zhen Zheng / 真正** reads "genuine Cantonese porridge". **Fu Sheng / 福盛**, **Ah Wei / 阿威** and **珍珠街 Chin Chew Street** (an old street name in the area, no longer on the map) are ordinary stall-style names.
- **8-Twelve** covers both the walk-in shop on Club Street and the ten street signs of the same chain. Its sign records now use one plain blue on white (the green, orange and red of the real chain are gone, including the orange band on one record), the hanging welcome sign inside the shop lost its orange and green bands, and the generic "24hr MART" board in `src/game/shopfrontArt.ts` lost its three-stripe palette.
- The stall's model persona in `src/game/chinatownGps.ts` no longer says "World-famous".
- The two other named stalls, "Maxwell Nanyang Kopi & Kaya Toast" and "Heng Heng Sugarcane & Fresh Coconut", were not confirmed as real in the audit and are unchanged.

## Rule 2: global and national giants

All of these are sign records in `src/game/shopfrontData.ts` (or the Smith Street filler list in `src/game/shopfrontArt.ts`). Each kept its position, type and sign mount. Signs were already plain lettering; where the sign colours were the brand's own they were changed to a neutral pair (lumen coffee, Gelato Marina, 8-Twelve, BERGENSTEIN, Pizza Shack, Mibing, Sunriko, Hooray, DURALIS, Eu Wo Tong).

| Old name | New name | Rule | What it is | Files touched |
|---|---|---|---|---|
| luckin coffee | lumen coffee | 2 | coffee chain | `src/game/shopfrontData.ts` |
| STARBUCKS / 星巴克 | STARBEAN / 星豆咖啡 | 2 | coffee chain | `src/game/shopfrontData.ts` |
| Mixue / 蜜雪冰城 | Mibing / 蜜冰工坊 | 2 | ice cream and tea chain | `src/game/shopfrontData.ts` |
| Pizza Hut Delivery | Pizza Shack Delivery | 2 | fast-food chain | `src/game/shopfrontData.ts` |
| Gelato Messina | Gelato Marina | 2 | international gelato chain | `src/game/shopfrontData.ts` |
| Hawker Chan / 了凡香港油雞飯麵米其林一星 | Hawker Chow / 周記香港油雞飯麵 | 2 | international restaurant chain (sign also carried a guide's star claim) | `src/game/shopfrontData.ts` |
| Cheers | Hooray | 2 | national convenience chain | `src/game/shopfrontData.ts` |
| OVERSEA-CHINESE BANKING CORPORATION / 華僑銀行 | STRAITS UNION BANKING CORPORATION / 海峽聯合銀行 | 2 | bank | `src/game/shopfrontData.ts` |
| BIRKENSTOCK | BERGENSTEIN | 2 | fashion brand | `src/game/shopfrontData.ts` |
| COACH | CARRICK | 2 | luxury brand | `src/game/shopfrontData.ts` |
| Sanrio | Sunriko | 2 | character-goods retail chain | `src/game/shopfrontData.ts` |
| THE TINTIN SHOP / The Tintin Shop | THE TIN TOY SHOP / The Tin Toy Shop | 2 | licensed character shop | `src/game/shopfrontData.ts` |
| DURAVIT | DURALIS | 2 | international bathroom brand showroom | `src/game/shopfrontData.ts` |
| WeWork | WorkNest | 2 | coworking chain | `src/game/shopfrontData.ts` |
| Industrious | Diligent | 2 | coworking chain | `src/game/shopfrontData.ts` |
| Bee Cheng Hiang / 美珍香 | Bee Hiang Yuen / 美香园 | 2 | regional bak kwa retail chain | `src/game/shopfrontData.ts` |
| Fragrance | Aroma | 2 | national bak kwa retail chain (two signs, one awning) | `src/game/shopfrontData.ts` |
| Eu Yan Sang / 余仁生 | Eu Wo Tong / 余和堂 | 2 | international medicine retail chain | `src/game/shopfrontData.ts` |
| Beijing Tong Ren Tang / 北京同仁堂 | Beijing Tong Fu Tang / 北京同福堂 | 2 | international medicine retail chain | `src/game/shopfrontData.ts` |
| 五粮液 旗舰店 | 五谷醇 旗舰店 | 2 | national liquor brand flagship | `src/game/shopfrontData.ts` |
| 茅台酱香 | 赤水酱香 | 2 | national liquor brand shop | `src/game/shopfrontData.ts` |
| Ramboll | Rambeck | 2 | global engineering firm office | `src/game/shopfrontData.ts` |
| Louis Dreyfus Armateurs | Laurent Dufresne Armateurs | 2 | global shipping group office | `src/game/shopfrontData.ts` |
| Stagwell | Stagmoor | 2 | global marketing group office | `src/game/shopfrontData.ts` |
| Media Monks | Media Friars | 2 | global marketing firm office | `src/game/shopfrontData.ts` |
| X-Press Feeders | Z-Line Feeders | 2 | global shipping line office | `src/game/shopfrontData.ts` |
| OLD STREET BAK KUT TEH / 老街肉骨茶 | OLD LANE BAK KUT TEH / 老巷肉骨茶 | 2 | invented Smith St filler sign that matched a real chain | `src/game/shopfrontArt.ts` |
| AH KUN SATAY / 亚坤沙爹 | AH SENG SATAY / 亚成沙爹 | 2 | invented Smith St filler sign whose Chinese matched the kaya toast chain | `src/game/shopfrontArt.ts` |

## Rule 1: real names kept

Every name below is a sign on the street only: nobody inside speaks, sells or takes part in a mission. They are listed by the type recorded for the unit, with the reason for the group. Source: `REAL_SHOPFRONTS` in `src/game/shopfrontData.ts`.

**association** (6): clan, religious and trade associations: heritage bodies named on their own buildings.

CHING YOON WOOI KWOON; THE CHINESE BUDDHIST ASSOCIATION / 中華佛教會; THIAN HO ASSOCIATION / 天和同鄉會; Wui Chiu Fui Kun / 惠州会馆; Zi Jing Cultural Centre / 紫经文化中心; 李氏書室

**office** (15): professional bodies, societies and small local firms named on their own door.

ADDP Architects; Asia Industrial Development (Pte) Ltd; De Consultants (S) Pte Ltd; EES Freight Services Pte Ltd; Galerie 5; Imkov Shipping Agency; Pheim Asset Management; PMG Group; Singapore Computer Society; Singapore Indian Chamber; Singapore Institute of Architects; Singapore Shipping Association; Taiko; The Great Room; THE WORKING CAPITOL

**hotel** (28): independent boutique hotels, hostels and local serviced residences (none is an international hotel chain).

36 Club Street Residences; Ann Siang House; Backpacker's (Inn Chinatown 2); Backpackers Inn Chinatown; BASE; Beary Best! Hostel; Beat Arts Hostel; BEAT. 1932 Hostel @ Chinatown; Bliss; BUTTERNUT TREE; HERITAGE; Heritage Collection; Heritage Collection on Chinatown; HOTEL; Hotel 1888 Collection; HOTEL 1900; hotel 1929; Hotel Mono; Jyu Capsule Hotel; KESA HOUSE; KINN Studios; Pillows & Toast Heritage; Royal Lodge; St Signature; The Bohemian Chic Hostel; The Platinum; The Scarlet Hotel; Wink @ McCallum Street

**restaurant** (209): independent local restaurants (single outlets or small local groups), sign only.

1929; 2.RL; 6ixty 7even; Acoustic Coffee Bar; Acqua e Farina; Ahimsa Sanctuary; AJOOMMA; Ajoomma Korean Charcoal BBQ; alati; Ba Dao Guan; Baipule; Bao Ding BBQ / 爆鼎烧烤; Barrio Chino; BBQ Box; Big Brand Satay Boutique; Bistro Soori; BOCHINCHE; Bonifacio; Bonjour Ma Cuisine; BOON TONG KEE; Brasserie Gaurocke; Cake Spade; Capricci; Casa Lola; CENZO; Chengdu / 成都; CheongDamChae; CHEZ SUZETTE; Chicco Trattoria; Chickotel; Chico-loco; Chiew Kee Noodle House; CHILLI UP / 天天湘上; Chop Wah On; Chuan Garden Restaurant / 川苑酒家; Chuan Jiang Hao Zi Steamboat Restaurant; Cloudstreet; Coconut Chicken Hot Pot / 元气椰林椰子鸡火锅; Common Man; CTY Kitchen; CUDO at Stanley; CUMI BALI; Dakga; Dill; Don Dae Bak; Dong Bei Ren Jia / 东北人家; Dong Fang Cai Guan; Dumpling Darlings @ Amoy; Dutum Korean BBQ; Eighteen By Three; Esquina; Etna; Fat Cow Palace; Fat Prince; FIZ; Fleur De Sel; FLOWER PIG 360; Flower Pig 360 꽃돼지 360 Aged Meat; Fluffy Dessert; Fotia; FRENCH FOLD; Friends Kitchen HK / 朋友; FRY Bistro; GASTON; GattOpardo; Go! K - BBQ Korean Restaurant; GO! K-JJAJANG & BBQ; Grisliaa; GUCCIO RISTORANTE; Gunkee Claypot; GUO RICE NOODLE / 锅港式米线; GU·UM; HAI XIAN LAO; HANKANG POCHA 한강포차; Hansik Dining Collective; Hansing Pocha; Happy Fish / 鱼乐乐; Harmonious Restaurant / 和景軒; hayop; Hongdae Korean BBQ; HOTPOT & BBQ BUFFET; Huang He Lou; Hunan Cuisine Restaurant / 密斯湘菜馆; HYANG YEON; IndoChine Restaurant; Ingleside; Jia Xiang Xiao Chu; JIAJIA BEEF POT / 家家跷脚牛肉; Jiao Yu Nan Yang / 饺遇南洋; Jing Hua Xiao Chi; JOMARU; JUKYU; KAMAL Restaurant; KAOHAOLE / 烤好了; Kin Leaw Chill Bistro; KKO KKO NARA; KOREAN RESTAURANT; KULTO; L'Angélus; L'Entrecote the Steak & Fries Bistro; LA CABANE; Lai Huat; Latido; Leila; Les Bouchons; Lights Up; Lime House Caribbean; Long Phung / 龍鳳; lucha loco; Luka; LUKE'S; Maison Crown; Manbok; Manbok Chinatown Korean BBQ; Mazzo; MEAT SMITH; Merci Marcel; MERCI MARCEL CLUB STREET; Meta; MIZNON; Monzushi / 纹寿司; Mutton Soup Steamboat / 川羊记; Nanyang Kopitan / 丰益厨房; Napoleon Food and Wine Bar; Nixta; No Menu Osvaldo Forlino Family's Kitchen; Noodle Star; Noodle Star K; NOURI; NOX; O.BBa; OBBa BBQ Jjajang; Obba Jjajang; Old Chengdu Restaurant / 老成都; OLIVIA; Omma Korean Charcoal BBQ; ORUS; Oven & Fried Chicken; over; Palace of Thai Chicken; Panda BBQ / 熊猫撸串; Pasta Japanese n Italian; PASTARIA ABATE; PENG CHENG XIAO CHU / 彭城小厨; PICANHAS'; Red Holic; SAM KOK LAU / 三角楼; Santi's; Sawasdee Thai Food Pte Ltd; Sha Xian Delicacies; Shang Society; Shev Shev; Shuxiangfang / 蜀郷坊; Si Chuan Restaurant / 四川饭店; Sin Manbok; Singapore Pie & Seafood; SINGKOBA; Smash Street; Sodeng; Sot; Souperich; SPICE TABLE; Spice Table Indian & Mediterranean Grill; Spicy Moment; Spizza; SPRING COURT; Spring Court Resaurant; Super Star K BBQ; Supulae Korean BBQ; TAJ; TAMBA; Tanjong Alley; Taste of Korea; Teh Tarik Chinatown; Telok Ayer Coffee Shop; TERRA Cafe; THACHANG; The Bank; The GogiJip; THE OYSTER BANK; THE VAULT MASTER Fine Dining; The White Rocket; Tikka Junction; Tiong Bahru Boneless Hainanese Chicken Rice; Tiong Shian Seafood House; TODAMGOL; Wan Nian Stone Pot Fish; Wangdaebak; Warming Rice Noodle / 无名缘米粉; WU DA LANG OLD HOT POT / 武大郎老火锅; Xiang Man Lou Chinese Restaurant; Xiang Signature; Xiao Ya Tou; Xie Lao Song; Yanti Nasi Padang Restaurant; YeYak; Yoh Kee Hong; Yuet Sing Seafood / 日昇海鲜; 大胡子串烧; 思味冒菜; 思味小串串; 胡子串烧; 蜀乡坊; 豆花鱼庄; 陽太郎; 食叁妖; 꽃돼지360 FLOWER PIG 360; 명가 II BBQ / 名家; 생활맥주

**japanese** (18): independent local Japanese restaurants, sign only.

ABURIYA; Atelier Yomo; Ding Dong; Gosso; Hamamoto; Ki Su; Kinzo Izakaya; L'Operetta Corner Bar; Raku Raku; Rappu Handroll Bar; Robata Akari; Sakanahikaru; SHINRAI; Sushi & Aburi Iguchi; Sushi Katori; Tensei; Teppan Works; Yakiniku Don-Don / 大阪焼肉

**eatery** (4): small local eateries, sign only.

Ancient Therapy; Apiary; Freaky Cones; Gelato Garden

**eating house** (7): local coffee shops and eating houses, sign only.

NANYANG OLD COFFEE / 南洋老咖啡; Ocean Curry Fish Head; Ocean Curry Fish Head / 海洋咖喱鱼头; Seafood BBQ; Tiong Shian Food Court; Tiong Shian Porridge House; Yi Xin Vegeterian Food

**cafe** (47): independent local cafes and dessert shops, sign only.

161 TELOK AYER; 5 The Moments Cafe; All Hands Cafe; Bone Apple Tea Bistro; Breakfast Hola / 早餐好了; butter tgt; Cafe & Bar Gaurocre; Cafe Mary Grace; Caracara; CHAMPION BOLO BUN; CHOCOELF; Creamie Sippies; fieldnotes; Five Oars; Gong He Guan / 恭和馆; Good Morning Nanyang Cafe; GRANDPA DURIAN; Group therapy; Guo Yogurt & Dessert; Gyoen Matcha Bar; Hey!Durian / 榴莲说; Home Best Dessert / 甜品屋; ICE&TIME / 冰语时光; Jin Yu Man Tang / 金玉满堂; Kemuri Coffee Co.; Let’s Go Bago; Loulouca; Madame Ooze; Makkee; Maxi Coffee Bar; Merci Marcel; Monument Lifestyle; NESUTO; Oatsome; OnlyCreamery Gelato; Poke Theory; Root Health; ROUTINE; Rudy Sports Cafe; SARNIES; soolcafe; Tang Ren Jie Desserts / 糖人街甜品; The Coffee Code; The Social Space; Tofu G Gelato; WHISKDOM / 威敦; Yuen Yeung

**bar** (55): independent local bars, sign only.

111 Telok Ayer Street; Atlante; BAR CAFETERIA; Bar Naked; BAR•NKD; BEAU MONDE DE SINGAPORE; Bes Bar; Billboard; Birds of a Feather; Bonkers / 夜未央; BOOK BAR; Bungalow Club; Canette Wine Club; CHUNG HWA FREE CLINIC / 中華醫院; Club Famous; CLUBHOUSE; COMMA; Coolies' Union; Dorothy’s Bar; FU LIN; FURA; Going Places Bar; Goodbye, Alibi; HIDDEN SINGER; Hup San Social Club; Illuzion; Jeffo’s; JERMYN STREET; Kamoshita Sake & Wine; KNOB N KNOCKERS; KTV / 新起点; La Champañeria; Lluvia; Mami’s; Mitsu Sushi Bar; Moonstone; MR MOSHI; NANGLEN; Native; NHC; Puffy Bois; Restroom Bar; RPM Music Lounge; Sago house; salud; SaVanh Bistro & Lounge; SG Taps; TanPara Lounge; The Lions Den; The Other Roof; The Southbridge Hotel; Tuckshop; Xiao Hong Dian; Your Mother's House; ébar

**bakery** (9): local and heritage bakeries, sign only.

Boronas; Chop Tai Chong Kok; Dome Bakery; La Grigne Patisserie; nesuto; PLAIN VANILLA; Rise Bakehouse; The fat kid bakery; Tong Heng Confectionery / 東興

**bak kwa** (3): local family bak kwa shops, sign only.

Bee Hock Guan; Jin Wei Ji; Kim Joo Guan / 金裕源

**tea** (3): heritage tea merchants and tea houses, sign only.

Pek Sin Choon; Tea Chapter; Yixing Xuan Teahouse

**medical hall** (2): local family medical halls, sign only.

TAN CHOON MEDICAL STORE PTE LTD / 萬春藥行私人有限公司; TECK YIN SOON

**clinic** (8): local clinics and dentists, sign only.

AMOY STREET DENTAL; AMP A Family Clinic / 家庭诊所; DENTAL DESIGN; DENTAL DESIGNS; Edward TCM / 愛德中醫; Goh Chow Eng Clinic; LONG ZHONG / 隆中堂; OOGACHAGA

**retail** (63): small local shops, galleries and family traders, sign only.

Amacha / 阿嬷茶语; BAO YUAN TRADING / 寶源貿易有限公司; Barakkath Frame Maker; BEE'S BRAND; Bee's Brand Bird's Nest & Health Products; Binlin; Book Bar; Books Without Borders; Bottoms Pub; Cang-Ai Wedding; Casanova; Chapter B; Chinese Art Centre; Chinese Furniture; CULT; De Yee; Don-Don; East Inspirations; Elegance of Nanyang / 衣韵南洋; eyeka; Free The Robot; Galaxy Tattoo; Gotti; Han Kwang Antique & Porcelain Gallery; Happy Harry's Tailor; HAPPY HARRY'S TAILORS; Heng Fatt; Hook on Books / 童言童語; Hoya Flora and Hampers; JiaJing Art; Kiat Poh Yoh Trading; LAU CHOY SENG / 劉再成; Le Wine Shoppe; Littered with Books; Long Zhong; Luke's; Maison 21G; Mecha Store; Mileage; MONEY CHANGE; Nam Cheong; NANYANG OLD COFFEE / 南洋老咖啡; OD Wellness; Pasta Bar - The Original; Q-Menswear; Ralph & Remy; SG Gift Shop; SGFrames.com; Shi Zhong Bao / 石中宝; Shopin Di Apparels; Sia Huat; Sin Ma Bak Kut; SING GOLDSMITHS; Sol Luminaire; Sun Moon; Teck Soon Medical Hall Pte Ltd; The Belvedere; The Blacktree Botanica; The Daily Tumble; The Silk & Porcelain House; Tong Mern Sern Antiques Arts & Crafts; Yong Gallery; 五谷醇 旗舰店

**souvenir** (3): small local souvenir shops, sign only.

ASIAN HOME; SKP; THE GIFT SHOP

**jeweller** (2): local and heritage jewellers, sign only.

MADLY; On Cheong / 安昌

**tailor** (3): local tailors, sign only.

MARLO; Seamless Bespoke; The Suit Factory

**beauty** (16): local salons, spas and barbers, sign only.

Barber; Beauté Hub; Bioelements; Comel; FINDER Duxton; Flamingo; Gentleman's Cuts; Hair on Erskine; Homie Hair; Kenko; Lee Choon Siah; LYNA VIET; Mi Cara Spa; PALACE THERAPY; Sculptera; Wellaholic (Tanjong Pagar)

**provision** (1): local provision and dessert shops, sign only.

MEI HEONG YUEN DESSERT / 味香園甜品

**convenience** (2): small local minimarts (not a chain), sign only.

Hu Cheng Long / 胡振隆; Tanjong Hwaro

**fitness** (2): local studios, sign only.

Pilatique Pilates Studio; UFIT CBD Hub

**hardware** (1): local trader, sign only.

5M (SG) PTE LTD

**to let** (2): generic letting boards, not business names.

FOR RENT; RETAIL SPACE FOR RENT / 店面出租

**closed** (1): hoarding text, not a business name.

EXCITING NEW EXPERIENCE COMING IN 2026

510 distinct names kept.

Also kept under rule 1, outside the sign records:

- Clan, temple, mosque, market, hawker-centre, MRT and public-building names throughout (landmarks and public bodies).
- "THE WORKING CAPITOL" lettering on the Club Street corner (`src/game/cornerFeatures.ts`): the name of a local building, sign only.
- The LouLou and Kok Sen awnings in `src/game/plainBuildings.ts`: small local businesses, sign only.
- "Old Street Cantonese Porridge / 老街广东粥" in the generic hawker roster (`src/game/maxwellStalls.ts`): invented, and "old street" there is descriptive.
- 天天湘上 (CHILLI UP): a different, small local restaurant; only its sign.

## Borderline calls (please overrule freely)

Kept, but arguable as rule 2:

- **BOON TONG KEE**: a well-known local chicken-rice restaurant group with a handful of outlets. Treated as a local eatery.
- **Sha Xian Delicacies**, **HAI XIAN LAO**, **Xie Lao Song**, **생활맥주**, **Cafe Mary Grace**, **MIZNON**, **Oven & Fried Chicken**: outlets of chains that are large abroad but small here. Treated as local eateries.
- **The Great Room** (regional coworking brand), **Kenko**, **Wellaholic**, **St Signature**, **Heritage Collection**, **The Scarlet Hotel**, **KINN Studios**, **KESA HOUSE**: local or regional groups, not international hotel or retail giants.
- **Pheim Asset Management**, **Imkov Shipping Agency**, **Taiko**, **PMG Group**, **ADDP Architects**, **EES Freight Services**: offices of smaller firms.
- **Maison 21G**, **Luke's**, **GUCCIO RISTORANTE** (a local restaurant whose real name happens to resemble a fashion house), **Books Without Borders**.
- **Tiong Bahru Boneless Hainanese Chicken Rice**, **Nanyang Old Coffee**, **Tong Heng**, **Kim Joo Guan**, **Bee Hock Guan**, **Pek Sin Choon**, **Tea Chapter**, **On Cheong**, **Spring Court**: heritage names, kept as the rule asks.

Renamed, but arguable as rule 1:

- **Hawker Chan** (now franchised abroad; the sign also carried a restaurant guide's star claim, which was dropped).
- **Bee Cheng Hiang**, **Fragrance**, **Eu Yan Sang**: Singapore heritage brands, but large chains today.
- **Gelato Messina**, **The Tintin Shop**, **Duravit**, and the five office names (Ramboll, Louis Dreyfus Armateurs, Stagwell, Media Monks, X-Press Feeders): global firms, though not in the categories the rule lists by name.

## Things left for a decision

- **Founding years and history lines of the featured outlets are unchanged** and still match the real businesses: "Established Since 1944", "Telok Ayer Basin, 1944 / Far East Square, 1998" (`src/interiors/places/yakun.ts`), "SINCE 1939" (Tong Ann), "Since 1938" and "80th anniversary in 2018" (Lim Chye Guan), "Est. 1955" and 創于一九五五年 (Thye Shen), and the mission blurbs in `src/interiors/missions.ts`. With a look-alike name these dates point straight at the real firm. Changing them was outside the naming rule.
- **The kaya toast shop's dress is unchanged**: maroon scalloped sign, a square seal with two stacked characters, the set menu and prices. Only the name changed.
- **Street addresses and unit numbers are unchanged** ("297", "50 Club Street", "70 Pagoda Street", stall units such as #01-10).
- **"Milo / 美禄"** is still on drink boards and in the lexicon (`src/food/boards.ts`, `src/learn/lexicon.ts`, `src/interiors/menus.ts`). It is a product brand, not a shop, and 美禄 is a taught word, so it was left for a separate decision.
- **People's Park Complex emblem** (`src/game/peoplesParkComplex.ts`) is a drawn likeness of the building's own emblem. Treated as part of a landmark and left.
- **Docs that record real-world facts keep the real names**: `public/data/open/SOURCES.md` (what was studied and which published menus were checked; a note there now points here), `docs/accuracy/*`, `docs/realism/*`, `docs/playbook/DISTRICT_PLAYBOOK.md`. Docs that describe the game use the new names.
- **Awning text with real telephone numbers, an advert slogan and personal names** (audit item 22, `UNIT_LOOKS` in `src/game/shopfrontData.ts`, `src/game/plainBuildings.ts`) is unchanged: it is not a business-name question.
- **`public/data/pois.json`** (unused, publicly served OpenStreetMap extract, audit item 21) still contains real business names. Not part of this pass.

## Provenance fields and the shopfront source file

- `placeId`: no code read it. Removed from all 466 sign records and the `RealShopfront` type (`src/game/shopfrontData.ts`), from the six interior definitions (`src/interiors/places/yakun.ts`, `shops.ts`) and from `InteriorDef` (`src/interiors/types.ts`). The place ids in the header comments of those two files went too.
- `src: "osm" | "sv" | "photo"`: no code read it (`shopfrontArt.ts` copies named fields only and never `src`). Removed from all 679 records and the type.
- `signMount` **is read at run time** (`src/game/shopfrontArt.ts`, `src/game/shophouses.ts`: where the name board is hung) and was left in place. Its comment still says the positions came from street imagery.
- `public/data/shopfronts.json` was not read by anything in `src/` or `server/` (the only mention was a comment). Moved to `tools/shopfronts/shopfronts.json`, so it is no longer copied into the build or served. It is unchanged, so it still holds the real names, 466 place ids and the survey notes; delete it if the record is not wanted.
