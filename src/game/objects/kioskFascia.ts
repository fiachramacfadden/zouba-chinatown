import * as THREE from 'three';
import { ObjectLod, type DetailObject } from './kit';
import { releaseAfterUpload } from '../gpuMemory';
import { addLit, KIOSK, KIOSK_SIGN, lit, signLit } from './kiosk';

/**
 * Fascia prints, one per kiosk: every kiosk on the street gets its own name, colours and trade (the
 * baked print in the `kiosk` atlas is always covered; repeated it was the first thing that read as a
 * game). Drawn once at run time into one 2048-wide canvas, two columns of rows; each is a quad 3 mm
 * in front of the kiosk's own sign.
 *
 * From the Pagoda St photographs of 2025-02-24 (01, 02): each kiosk's fascia is a printed panel in
 * one strong ground colour (red, maroon, orange-red, green, black) with a large white or yellow
 * name in a heavy sans, often italic, a line of goods below it ("Souvenir · Chocolate · Gift"),
 * sometimes a Chinese name in a box, a pale scroll or cloud motif in the corners, and the grime of
 * a few years outdoors: sun fade along the top, dark runs from the roof edge, scuffs. All names are
 * invented; no real shop, logo or mascot (the Merlion is a registered mark and is not drawn).
 */
export const FASCIAS = [
  { name: 'Lucky Pagoda Gifts', zh: '吉祥礼品', line: 'Souvenirs · Keychains · Magnets', bg: '#0e6a3c', bg2: '#0a4f2c', ink: '#ffffff', accent: '#f4c430', italic: true },
  { name: 'Red Lantern Souvenir', zh: '红灯笼纪念品', line: 'Gifts · Fans · Snacks', bg: '#7a1420', bg2: '#5a0d16', ink: '#ffffff', accent: '#e8b64a', italic: false },
  { name: 'Golden Fan Gift Shop', zh: '金扇礼品店', line: 'Souvenir · Chocolate · Gift', bg: '#cf4a1c', bg2: '#a8350f', ink: '#ffffff', accent: '#ffe08a', italic: true },
  { name: 'Chinatown Gift Corner', zh: '牛车水礼品店', line: 'Magnets · T-shirts · Bags', bg: '#1c1b1b', bg2: '#0e0d0d', ink: '#ffd21f', accent: '#e23a2a', italic: false },
  { name: 'Fortune Star Souvenirs', zh: '福星纪念品', line: 'Keychains · Fans · Lucky Charms', bg: '#c3121c', bg2: '#94080f', ink: '#ffffff', accent: '#ffd34a', italic: true },
  { name: 'Merdeka Souvenir House', zh: '独立纪念品', line: 'Souvenir · Chocolate · Gift', bg: '#b0101a', bg2: '#7e0a12', ink: '#ffffff', accent: '#ffffff', italic: false },
  { name: 'Jade Garden Gifts', zh: '翠园礼品', line: 'Fans · Silk · Keychains', bg: '#0b5c55', bg2: '#06403b', ink: '#ffffff', accent: '#f0d27a', italic: true },
  { name: 'Ah Seng Trading', zh: '亚成贸易', line: 'Souvenirs · Snacks · Magnets', bg: '#e0a91d', bg2: '#b9860f', ink: '#6b0d0d', accent: '#6b0d0d', italic: false },
  { name: 'Double Happiness Gifts', zh: '双喜礼品', line: 'Lucky Charms · Lanterns · Fans', bg: '#a10f24', bg2: '#730a19', ink: '#ffe9a8', accent: '#ffe9a8', italic: true },
  { name: 'Lion City Keepsakes', zh: '狮城纪念品', line: 'T-shirts · Bags · Keychains', bg: '#1e5aa8', bg2: '#123f7a', ink: '#ffffff', accent: '#ffd84a', italic: false },
  { name: 'Kreta Ayer Tees', zh: '潮流服饰', line: 'T-shirts · Caps · Batik Shirts', bg: '#2b2f6b', bg2: '#1c1f4a', ink: '#ffffff', accent: '#f7c948', italic: true },
  { name: 'Ah Huat Dried Fruits', zh: '发记果干', line: 'Dried Mango · Plum · Ginger Candy', bg: '#f0b323', bg2: '#c98f12', ink: '#5a1a0a', accent: '#5a1a0a', italic: false },
  { name: 'Kong Hee Tea House', zh: '恭喜茶庄', line: 'Oolong · Pu-erh · Chrysanthemum', bg: '#3b5a2a', bg2: '#28401c', ink: '#f3ead2', accent: '#d9b86a', italic: false },
  { name: 'Peranakan Corner', zh: '娘惹小铺', line: 'Batik · Beaded Slippers · Tiffins', bg: '#2a8c8c', bg2: '#1c6666', ink: '#ffffff', accent: '#f4a7b9', italic: true },
  { name: 'Lucky Cat Charms', zh: '招财猫铺', line: 'Lucky Cats · Red Strings · Coins', bg: '#e8e2d0', bg2: '#cfc6ae', ink: '#a3121d', accent: '#a3121d', italic: false },
  { name: 'Uncle Lim Umbrellas', zh: '林叔雨伞', line: 'Umbrellas · Ponchos · Hand Fans', bg: '#14365e', bg2: '#0c2442', ink: '#ffffff', accent: '#9fd3f0', italic: true },
  { name: 'Ho Chiak Snacks', zh: '好吃零食', line: 'Love Letters · Peanut Candy · Kueh Bangkit', bg: '#d94f14', bg2: '#ac3a0b', ink: '#ffffff', accent: '#ffe08a', italic: true },
  { name: 'Jade Moon Accessories', zh: '玉月饰品', line: 'Jade · Bracelets · Hairpins', bg: '#3d7a5c', bg2: '#2a5841', ink: '#f6f1e1', accent: '#e6c77a', italic: false },
  { name: 'Five Foot Phone Mart', zh: '手机配件', line: 'Cases · Cables · Power Banks', bg: '#161616', bg2: '#0a0a0a', ink: '#7fd3e6', accent: '#ffffff', italic: false },
  { name: 'Sago Lane Fans', zh: '硕莪扇庄', line: 'Silk Fans · Sandalwood Fans', bg: '#7b2d52', bg2: '#57203a', ink: '#ffffff', accent: '#f0c987', italic: true },
  { name: 'Golden Dragon Bags', zh: '金龙包包', line: 'Bags · Wallets · Pouches', bg: '#8a5a14', bg2: '#64400c', ink: '#ffffff', accent: '#ffd98a', italic: false },
  { name: 'Kopi Ah Boy Souvenirs', zh: '咖啡纪念品', line: 'Kopi Mugs · Coasters · Tea Towels', bg: '#4a2c1d', bg2: '#331e13', ink: '#f3e2c7', accent: '#e0a96d', italic: true },
  { name: 'Little Red Dot Gifts', zh: '红点礼品', line: 'Postcards · Magnets · Pins', bg: '#e03a3e', bg2: '#b5262a', ink: '#ffffff', accent: '#ffffff', italic: false },
  { name: 'Ming Hua Calligraphy', zh: '明华书画', line: 'Calligraphy · Name Scrolls · Brushes', bg: '#f1e9d6', bg2: '#ddd2b8', ink: '#1f1a14', accent: '#b3261e', italic: false },
  { name: 'Shiok Ice Cream', zh: '爽快冰淇淋', line: 'Potong · Sandwich · Durian', bg: '#f6d3dc', bg2: '#e7b6c3', ink: '#9c1f3d', accent: '#3b7d4a', italic: true },
  { name: 'Tan Brothers Trading', zh: '陈氏贸易', line: 'Souvenirs · Toys · Batteries', bg: '#305f9e', bg2: '#20446f', ink: '#ffffff', accent: '#ffd84a', italic: false },
  { name: 'Hup Seng Hats & Caps', zh: '合成帽子', line: 'Hats · Caps · Sunglasses', bg: '#5e6b2d', bg2: '#434c1e', ink: '#ffffff', accent: '#f2d36b', italic: true },
  { name: 'Prosperity Lanterns', zh: '兴旺灯笼', line: 'Lanterns · Paper Cuts · Couplets', bg: '#9e0f18', bg2: '#720a11', ink: '#ffd34a', accent: '#ffd34a', italic: false },
  { name: 'Orchid Silk House', zh: '兰花丝绸', line: 'Cheongsam · Silk Scarves · Purses', bg: '#5b2a6e', bg2: '#401c4e', ink: '#ffffff', accent: '#e7c3f0', italic: true },
  { name: 'Huat Ah! Charms', zh: '发啊吉祥物', line: 'Fortune Cats · Lucky Coins · Red Packets', bg: '#e8b923', bg2: '#c39412', ink: '#8c0b0b', accent: '#8c0b0b', italic: true },
  { name: 'Chop Chop Name Chops', zh: '刻章小铺', line: 'Name Chops · Seals · Ink Pads', bg: '#26201c', bg2: '#16120f', ink: '#e9d8b5', accent: '#c0392b', italic: false },
  { name: 'Nonya Kueh Corner', zh: '娘惹糕点', line: 'Kueh Lapis · Pineapple Tarts', bg: '#7cbf4a', bg2: '#5e9a33', ink: '#173d10', accent: '#ffffff', italic: false },
  { name: 'Dragon Boat Toys', zh: '龙舟玩具', line: 'Spinning Tops · Kites · Tin Toys', bg: '#1d7fb8', bg2: '#145d88', ink: '#ffffff', accent: '#ffe066', italic: true },
  { name: 'Hundred Herbs Hall', zh: '百草药材', line: 'Herbs · Ginseng · Dried Mushrooms', bg: '#6b4a2b', bg2: '#4c331d', ink: '#f5e6c8', accent: '#d9a55b', italic: false },
  { name: 'Pagoda Postcards', zh: '宝塔明信片', line: 'Postcards · Prints · Stamps', bg: '#f2efe6', bg2: '#dcd7c9', ink: '#2d3a4a', accent: '#c2410c', italic: false },
  { name: 'Lim Kee Batik', zh: '林记蜡染', line: 'Batik · Sarongs · Shirts', bg: '#9a3412', bg2: '#73260c', ink: '#ffffff', accent: '#fcd34d', italic: true },
  { name: 'Spice Route Gifts', zh: '香料礼品', line: 'Pepper · Spice Tins · Kaya Jars', bg: '#a16207', bg2: '#7a4a05', ink: '#ffffff', accent: '#fde68a', italic: false },
  { name: 'Wah Lau Tees', zh: '哇佬T恤', line: 'Singlish Tees · Caps · Stickers', bg: '#0f172a', bg2: '#070b16', ink: '#facc15', accent: '#ffffff', italic: true },
  { name: 'Ah Ma\'s Keepsakes', zh: '阿嬷纪念品', line: 'Tiffins · Enamel Mugs · Kopi Cups', bg: '#2f6f4f', bg2: '#1f4f37', ink: '#ffffff', accent: '#f6d37a', italic: false },
  { name: 'Eng Hin Watches', zh: '永兴钟表', line: 'Watches · Straps · Batteries', bg: '#334155', bg2: '#1e293b', ink: '#ffffff', accent: '#93c5fd', italic: false },
  { name: 'Teochew Street Snacks', zh: '潮州小吃', line: 'Peanut Brittle · Sesame Candy · Kueh', bg: '#b45309', bg2: '#8a3f06', ink: '#ffffff', accent: '#fde68a', italic: true },
  { name: 'Blue Willow Porcelain', zh: '青花瓷器', line: 'Bowls · Spoons · Tea Cups', bg: '#1e3a8a', bg2: '#14275e', ink: '#ffffff', accent: '#bfdbfe', italic: false },
  { name: 'Uncle Ho Keychains', zh: '何叔钥匙扣', line: 'Keychains · Name Tags · Charms', bg: '#be123c', bg2: '#8f0d2c', ink: '#ffffff', accent: '#fecdd3', italic: true },
  { name: 'Paper Kite Corner', zh: '纸鸢小铺', line: 'Kites · Paper Fans · Lanterns', bg: '#0e7490', bg2: '#0a5568', ink: '#ffffff', accent: '#a5f3fc', italic: false },
  { name: 'Kampong Spice House', zh: '甘榜香料', line: 'Curry Powder · Belacan · Chilli', bg: '#7c2d12', bg2: '#58200c', ink: '#fed7aa', accent: '#fed7aa', italic: false },
  { name: 'Lucky Seven Phone Cases', zh: '七号手机壳', line: 'Phone Cases · Screen Guards', bg: '#111827', bg2: '#030712', ink: '#f472b6', accent: '#ffffff', italic: true },
  { name: 'Golden Lotus Incense', zh: '金莲香烛', line: 'Joss Sticks · Candles · Paper Gold', bg: '#a16207', bg2: '#7c4a05', ink: '#fff7d6', accent: '#fff7d6', italic: false },
  { name: 'Old Street Bags', zh: '老街包包', line: 'Tote Bags · Pouches · Coin Purses', bg: '#3f6212', bg2: '#2b440c', ink: '#ffffff', accent: '#d9f99d', italic: true },
  { name: 'Rain or Shine Ponchos', zh: '雨天雨衣', line: 'Ponchos · Umbrellas · Caps', bg: '#0369a1', bg2: '#025078', ink: '#ffffff', accent: '#fde047', italic: true },
  { name: 'Siew Mai Magnets', zh: '烧卖磁贴', line: 'Fridge Magnets · Dim Sum Charms', bg: '#e11d48', bg2: '#b3133a', ink: '#ffffff', accent: '#fff1b8', italic: false },
  { name: 'Bamboo Grove Crafts', zh: '竹林工艺', line: 'Bamboo Baskets · Mats · Chopsticks', bg: '#4d7c0f', bg2: '#365a0a', ink: '#fefce8', accent: '#fde68a', italic: false },
  { name: 'Chap Chye Plastics', zh: '杂菜塑胶', line: 'Tiffins · Food Covers · Basins', bg: '#ea580c', bg2: '#c2410c', ink: '#ffffff', accent: '#1f2937', italic: true },
  { name: 'Red Packet Paradise', zh: '红包天地', line: 'Red Packets · Couplets · Paper Cuts', bg: '#b91c1c', bg2: '#8c1414', ink: '#fde047', accent: '#fde047', italic: false },
  { name: 'Kim Lian Batik', zh: '金莲蜡染', line: 'Batik Shirts · Sarongs · Scarves', bg: '#6d28d9', bg2: '#4c1d95', ink: '#ffffff', accent: '#fde68a', italic: true },
  { name: 'Ah Kong Antiques', zh: '阿公古玩', line: 'Old Coins · Tins · Posters', bg: '#57534e', bg2: '#3a3734', ink: '#f5f5f4', accent: '#fbbf24', italic: false },
  { name: 'Durian Dream Snacks', zh: '榴莲零食', line: 'Durian Puffs · Candy · Wafers', bg: '#ca8a04', bg2: '#9a6a03', ink: '#3f2a06', accent: '#3f2a06', italic: true },
  { name: 'Little India Silks', zh: '印度丝绸', line: 'Saris · Scarves · Bangles', bg: '#c026d3', bg2: '#9a1fab', ink: '#ffffff', accent: '#fde68a', italic: false },
  { name: 'Five Blessings Jade', zh: '五福玉器', line: 'Jade · Pendants · Bangles', bg: '#15803d', bg2: '#0f5f2d', ink: '#ffffff', accent: '#bbf7d0', italic: true },
  { name: 'Kopitiam Cups & Co', zh: '咖啡杯具', line: 'Enamel Cups · Saucers · Kopi Socks', bg: '#0f766e', bg2: '#0b5751', ink: '#ffffff', accent: '#fef3c7', italic: false },
  { name: 'Hawker Heroes Tees', zh: '小贩T恤', line: 'Chicken Rice Tees · Laksa Caps', bg: '#f59e0b', bg2: '#c77f07', ink: '#1c1917', accent: '#1c1917', italic: true },
  { name: 'Ah Boon Toys', zh: '阿文玩具', line: 'Yo-yos · Tin Robots · Marbles', bg: '#2563eb', bg2: '#1d4ed8', ink: '#ffffff', accent: '#fef08a', italic: true },
  { name: 'Sin Hock Seng Fans', zh: '新福成扇', line: 'Hand Fans · Folding Fans', bg: '#9f1239', bg2: '#771030', ink: '#ffffff', accent: '#fecdd3', italic: false },
  { name: 'Mama Shop Sweets', zh: '妈妈糖果', line: 'Haw Flakes · Milk Candy · Pop Rice', bg: '#db2777', bg2: '#b01f60', ink: '#ffffff', accent: '#fef9c3', italic: true },
  { name: 'Straits Heritage Prints', zh: '海峡印刷', line: 'Prints · Postcards · Maps', bg: '#334155', bg2: '#1e293b', ink: '#f8fafc', accent: '#fca5a5', italic: false },
  { name: 'Bao Bao Plushies', zh: '宝宝玩偶', line: 'Plush Toys · Keyrings', bg: '#fb7185', bg2: '#e11d48', ink: '#ffffff', accent: '#ffffff', italic: true },
  { name: 'Chop Suey Gifts', zh: '杂碎礼品', line: 'Odds · Ends · Everything $2', bg: '#a3e635', bg2: '#84cc16', ink: '#1a2e05', accent: '#1a2e05', italic: false },
  { name: 'Lim Brothers Watches', zh: '林兄钟表', line: 'Watches · Batteries · Straps', bg: '#1f2937', bg2: '#111827', ink: '#e5e7eb', accent: '#fbbf24', italic: false },
  { name: 'Ho Kee Medicated Oil', zh: '何记药油', line: 'Balms · Medicated Oil · Plasters', bg: '#b45309', bg2: '#8a3f06', ink: '#fff7ed', accent: '#fde047', italic: true },
  { name: 'Sunny Side Sunglasses', zh: '阳光眼镜', line: 'Sunglasses · Hats · Visors', bg: '#facc15', bg2: '#d4a90c', ink: '#1f2937', accent: '#dc2626', italic: true },
  { name: 'Moon Gate Tea', zh: '月门茶行', line: 'Tea Leaves · Teapots · Cups', bg: '#365314', bg2: '#243a0d', ink: '#f7fee7', accent: '#d9f99d', italic: false },
] as const;

// Each fascia is drawn in a 1024 x 196 design space and packed at scale S, three to a row of the 2048-wide
// canvas (680 px over the kiosk's 4.3 m sign: sharp at street distance).
const H = 196, COLS = 3, CW = 680, S = CW / 1024, ROW = Math.ceil(H * S) + 6;
/** canvas height: COLS columns of ROW-pixel rows, rounded up to a power of two */
const CH = 1 << Math.ceil(Math.log2(Math.ceil(FASCIAS.length / COLS) * ROW + 8));
/** cell of fascia i in the 2048 x CH canvas: [x, y, w, h] in pixels */
const cell = (i: number) => [(i % COLS) * (CW + 4), Math.floor(i / COLS) * ROW + 3, CW, Math.floor(H * S)] as const;

let tex: THREE.CanvasTexture | null = null;
export function kioskFasciaTexture(): THREE.Texture {
  if (tex) return tex;
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = CH;
  const g = c.getContext('2d')!;
  g.fillStyle = '#333';
  g.fillRect(0, 0, 2048, CH);
  let seed = 7;
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
  FASCIAS.forEach((f, i) => {
    const [x0, yp] = cell(i);
    const y0 = 0;
    g.save();
    g.translate(x0, yp);
    g.scale(S, S);
    g.beginPath();
    g.rect(0, y0, 1024, H);
    g.clip();
    // ground: printed vinyl, a little lighter at the middle where the floodlights fall
    const gr = g.createLinearGradient(0, y0, 0, y0 + H);
    gr.addColorStop(0, f.bg2);
    gr.addColorStop(0.45, f.bg);
    gr.addColorStop(1, f.bg2);
    g.fillStyle = gr;
    g.fillRect(0, y0, 1024, H);
    // pale scroll / cloud motif in the corners (printed, low contrast)
    g.globalAlpha = 0.13;
    g.strokeStyle = f.accent;
    g.lineWidth = 4;
    for (const [cx, dir] of [[40, 1], [984, -1]] as const)
      for (let k = 0; k < 3; k++) {
        g.beginPath();
        g.arc(cx + dir * k * 26, y0 + H - 30 - k * 18, 26 + k * 6, Math.PI * 0.9, Math.PI * 2.2);
        g.stroke();
      }
    g.globalAlpha = 1;
    // thin accent rule top and bottom
    g.fillStyle = f.accent;
    g.fillRect(0, y0 + 8, 1024, 4);
    g.fillRect(0, y0 + H - 12, 1024, 4);
    // Chinese name in a rounded box at the left
    const bx = 22, by = y0 + 34, bw = 150, bh = 112;
    g.fillStyle = f.accent;
    g.beginPath();
    g.roundRect(bx, by, bw, bh, 14);
    g.fill();
    g.fillStyle = f.bg2;
    g.textAlign = 'center';
    g.textBaseline = 'middle';
    const zh = f.zh;
    // two lines: 5 characters break 2 + 3 (纪念品 is one word), 6 as 3 + 3, 4 as 2 + 2
    const per = zh.length === 5 ? 2 : zh.length > 4 ? 3 : 2;
    const lines = [zh.slice(0, per), zh.slice(per)];
    g.font = `bold ${zh.length > 4 ? 40 : 46}px "Noto Sans SC","Noto Sans CJK SC","PingFang SC","Microsoft YaHei",sans-serif`;
    lines.forEach((l, k) => g.fillText(l, bx + bw / 2, by + bh / 2 + (k - 0.5) * 50));
    // the name: heavy sans, white with a dark offset shadow (the printed drop shadow on photo 01)
    g.textAlign = 'left';
    let size = 92;
    const font = (s: number) => `${f.italic ? 'italic ' : ''}900 ${s}px "Arial Black","Helvetica Neue",Arial,sans-serif`;
    g.font = font(size);
    while (g.measureText(f.name).width > 800 && size > 50) g.font = font((size -= 2));
    const tx = 196, ty = y0 + 86;
    g.fillStyle = 'rgba(0,0,0,0.45)';
    g.fillText(f.name, tx + 4, ty + 5);
    g.fillStyle = f.ink;
    g.fillText(f.name, tx, ty);
    // line of goods
    g.font = `600 32px "Helvetica Neue",Arial,sans-serif`;
    g.fillStyle = f.accent;
    g.fillText(f.line, tx + 4, y0 + 152);
    // weathering: sun fade along the top, runs from the roof edge, scuffs and dust
    const fade = g.createLinearGradient(0, y0, 0, y0 + 60);
    fade.addColorStop(0, 'rgba(255,250,235,0.16)');
    fade.addColorStop(1, 'rgba(255,250,235,0)');
    g.fillStyle = fade;
    g.fillRect(0, y0, 1024, 60);
    for (let k = 0; k < 26; k++) {
      const x = rnd() * 1024, len = 20 + rnd() * 90, w = 2 + rnd() * 6;
      const rg = g.createLinearGradient(0, y0, 0, y0 + len);
      rg.addColorStop(0, `rgba(30,26,20,${0.1 + rnd() * 0.18})`);
      rg.addColorStop(1, 'rgba(30,26,20,0)');
      g.fillStyle = rg;
      g.fillRect(x, y0, w, len);
    }
    for (let k = 0; k < 140; k++) {
      g.fillStyle = `rgba(${rnd() < 0.5 ? '255,255,255' : '20,16,12'},${0.04 + rnd() * 0.08})`;
      g.fillRect(rnd() * 1024, y0 + rnd() * H, 1 + rnd() * 3, 1 + rnd() * 2);
    }
    const dust = g.createLinearGradient(0, y0 + H - 40, 0, y0 + H);
    dust.addColorStop(0, 'rgba(60,55,45,0)');
    dust.addColorStop(1, 'rgba(60,55,45,0.22)');
    g.fillStyle = dust;
    g.fillRect(0, y0 + H - 40, 1024, 40);
    g.restore();
  });
  tex = new THREE.CanvasTexture(c);
  tex.generateMipmaps = true;
  releaseAfterUpload(tex);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.anisotropy = 8;
  return tex;
}

let mat: THREE.MeshStandardMaterial | null = null;
/**
 * Fascia i (0 .. FASCIAS.length - 1) as an object: one quad over the kiosk's sign plane, lit like
 * the baked print (signLit), so it brightens with the floodlights at night through the kiosk's
 * shared uniform. Three identical levels (the quad is all there is).
 */
export function buildKioskFascia(i: number): DetailObject {
  if (!mat) {
    mat = lit(new THREE.MeshStandardMaterial({ map: kioskFasciaTexture(), roughness: 0.42, metalness: 0, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    mat.name = 'obj:kioskFascia';
  }
  const [cx, cy, cw, ch] = cell(i % FASCIAS.length);
  const u0 = cx / 2048, u1 = (cx + cw) / 2048, v1 = 1 - cy / CH, v0 = 1 - (cy + ch) / CH;
  const w = (KIOSK.W + 0.1) / 2, h = 0.355, z = 0.003;
  const g = new THREE.BufferGeometry();
  const P = [[-w, -h], [w, -h], [w, h], [-w, h]].map(([x, y]) => new THREE.Vector3(x, y, z).applyMatrix4(KIOSK_SIGN));
  g.setAttribute('position', new THREE.Float32BufferAttribute(P.flatMap((p) => [p.x, p.y, p.z]), 3));
  const n = new THREE.Vector3(0, 0, 1).transformDirection(KIOSK_SIGN);
  g.setAttribute('normal', new THREE.Float32BufferAttribute([n, n, n, n].flatMap((p) => [p.x, p.y, p.z]), 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v1], 2));
  g.setIndex([0, 1, 2, 0, 2, 3]);
  g.computeBoundingSphere();
  signLit(addLit(g));
  const lod = new ObjectLod([{ name: 'kioskFascia', geometry: g, material: mat, castShadow: false }]);
  return { lods: [lod, lod, lod], lodDistances: [12, 45], setNight() {} };
}
