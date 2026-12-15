// scenes-data.js — declarative scene + difference tables for Twin Town Spotter.
// Every difference is one row: where it is (logical 600x560 panel space),
// how wide its gold ring is, and what changed. The renderer paints both
// panels from the same code and branches on `variant` at exactly these spots,
// so the two pictures can only differ where a row below says they do.

export const PANEL_W = 600;
export const PANEL_H = 560;

export const SCENES = [
  {
    id: 'harbour',
    name: '清晨港湾',
    en: 'Harbour Dawn',
    timeLimit: 90,
    diffs: [
      { id: 'lamp',    x: 110, y: 150, r: 46, kind: '变色', label: '灯塔灯室由暖黄变青绿' },
      { id: 'gull',    x: 490, y: 120, r: 44, kind: '消失', label: '一只海鸥不见了' },
      { id: 'buoy',    x: 335, y: 385, r: 46, kind: '多出', label: '海面多了一只救生圈' },
      { id: 'barrels', x: 228, y: 452, r: 46, kind: '数量', label: '码头木桶少了一只' },
      { id: 'roof',    x: 465, y: 278, r: 50, kind: '变色', label: '中间小屋屋顶变紫色' },
      { id: 'flag',    x: 535, y: 425, r: 44, kind: '移动', label: '船旗滑到了桅杆中间' },
      { id: 'pine',    x: 330, y: 222, r: 42, kind: '多出', label: '山脊峰顶多了一棵松树' },
    ],
  },
  {
    id: 'market',
    name: '黄昏夜市',
    en: 'Dusk Market',
    timeLimit: 100,
    diffs: [
      { id: 'bulb',    x: 140, y: 105, r: 44, kind: '变色', label: '一颗串灯变品红' },
      { id: 'moon',    x: 548, y: 78,  r: 44, kind: '消失', label: '月牙不见了' },
      { id: 'awning',  x: 125, y: 232, r: 52, kind: '变色', label: '左摊棚布红白变蓝白' },
      { id: 'fish',    x: 478, y: 215, r: 48, kind: '消失', label: '招牌上的鱼不见了' },
      { id: 'steamer', x: 330, y: 330, r: 48, kind: '数量', label: '蒸笼少了一层' },
      { id: 'hat',     x: 95,  y: 425, r: 44, kind: '变色', label: '小人的帽子变橙色' },
      { id: 'lantern', x: 410, y: 475, r: 46, kind: '移动', label: '纸灯笼挪了位置' },
      { id: 'cat',     x: 525, y: 488, r: 46, kind: '多出', label: '多了一只橘猫' },
    ],
  },
  {
    id: 'snow',
    name: '雪夜小屋',
    en: 'Snow Cabin',
    timeLimit: 110,
    diffs: [
      { id: 'star',     x: 472, y: 72,  r: 44, kind: '消失', label: '满月旁的大星不见了' },
      { id: 'smoke',    x: 415, y: 150, r: 46, kind: '数量', label: '炊烟少了一圈' },
      { id: 'ornament', x: 80,  y: 275, r: 44, kind: '多出', label: '松树上多了一颗红球' },
      { id: 'roofsnow', x: 352, y: 268, r: 48, kind: '变色', label: '屋顶积雪一角变灰蓝' },
      { id: 'window',   x: 258, y: 355, r: 46, kind: '变色', label: '左窗灯光变冰蓝' },
      { id: 'scarf',    x: 125, y: 442, r: 46, kind: '消失', label: '雪人的围巾不见了' },
      { id: 'fence',    x: 510, y: 470, r: 48, kind: '数量', label: '栅栏少了一根竖桩' },
      { id: 'prints',   x: 285, y: 512, r: 46, kind: '移动', label: '脚印整体右移了' },
    ],
  },
  {
    id: 'moon',
    name: '月球温室',
    en: 'Moon Greenhouse',
    timeLimit: 120,
    diffs: [
      { id: 'earth',   x: 105, y: 105, r: 52, kind: '变色', label: '地球一块大陆变沙黄' },
      { id: 'star',    x: 480, y: 90,  r: 44, kind: '消失', label: '最亮的星不见了' },
      { id: 'flag',    x: 318, y: 232, r: 44, kind: '变色', label: '穹顶小旗变青绿' },
      { id: 'tower',   x: 545, y: 240, r: 44, kind: '移动', label: '信号灯下移了一格' },
      { id: 'crack',   x: 405, y: 315, r: 46, kind: '多出', label: '穹顶玻璃多了一道裂纹' },
      { id: 'tomato',  x: 300, y: 390, r: 48, kind: '数量', label: '红番茄少了一颗' },
      { id: 'badge',   x: 120, y: 455, r: 46, kind: '变色', label: '宇航服徽章变蓝色' },
      { id: 'antenna', x: 470, y: 425, r: 44, kind: '消失', label: '月球车天线不见了' },
      { id: 'crater',  x: 255, y: 515, r: 46, kind: '数量', label: '多了一个小环形山' },
    ],
  },
];

// Deterministic mid-game states for the maker's screenshots (?shot=...).
// Timer frozen at a comfortable value, several found, several still hiding.
export const SHOT_STATES = {
  cover:  { scene: 0, found: ['lamp', 'gull', 'roof', 'barrels'],        timeLeft: 72, score: 650,  combo: 2,   hintsLeft: 3 },
  market: { scene: 1, found: ['bulb', 'fish', 'hat'],                     timeLeft: 78, score: 1450, combo: 1.5, hintsLeft: 2, hintOn: 'cat' },
  snow:   { scene: 2, found: ['star', 'window', 'scarf', 'ornament'],     timeLeft: 85, score: 2300, combo: 2,   hintsLeft: 2 },
  moon:   { scene: 3, found: ['earth', 'star', 'tomato', 'badge', 'crack'], timeLeft: 92, score: 3400, combo: 2.5, hintsLeft: 1 },
};
