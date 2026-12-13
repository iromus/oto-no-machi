// 叩く場所。順番は chart.py の KEYS と同じ。part: 0=ドラム 1=ベース 2=ギター 3=ボーカル / up: キーボードの上の段(黒鍵) / wide: 道いっぱいの横棒
export const PARTS = ['ドラム', 'ベース', 'ギター', 'ボーカル'], COLORS = ['#5b8cff', '#ffb02e', '#1fe6c4', '#ff4fa3'];
export const KEYS = [
  { code: 'KeyS', cap: 'S', name: 'スネア', part: 0, color: '#2f62ff' },
  { code: 'KeyE', cap: 'E', name: 'ハイハット', part: 0, color: '#3fb2ff', up: true },
  { code: 'KeyF', cap: 'F', name: 'ギター低', part: 2, color: '#0fbf9f' },
  { code: 'KeyJ', cap: 'J', name: 'ギター高', part: 2, color: '#6df07a' },
  { code: 'KeyI', cap: 'I', name: 'ボーカル', part: 3, color: '#ff4fa3', up: true },
  { code: 'KeyL', cap: 'L', name: 'ベース', part: 1, color: '#ffb02e' },
  { code: 'Space', cap: 'スペース', name: 'キック', part: 0, color: '#7a4dff', wide: true },
];
// まとめた並び: ドラム3つを D、ギター2つを F に。同じキーに、いくつ割り当ててもよい
export const FOUR = ['KeyD', 'KeyD', 'KeyF', 'KeyF', 'KeyJ', 'KeyK', 'KeyD'];
const NAMED = { Space: 'スペース', ArrowUp: '↑', ArrowDown: '↓', ArrowLeft: '←', ArrowRight: '→', Enter: 'Enter', Backspace: 'BS', ShiftLeft: '左Shift', ShiftRight: '右Shift', Convert: '変換', NonConvert: '無変換', KanaMode: 'かな', Semicolon: ';', Comma: ',', Period: '.', Slash: '/', Minus: '-', IntlRo: '＼', IntlYen: '¥' };
export const capOf = (code, key = '') => NAMED[code] || code.match(/^(?:Key|Digit)(.)$/)?.[1] || (code.startsWith('Numpad') ? 'テンキー' + (key.length === 1 ? key : '') : key.length === 1 ? key.toUpperCase() : code);
export const usable = code => !!code && !/^(Escape|Tab|CapsLock|F\d+|Control.*|Alt.*|Meta.*|ContextMenu|PrintScreen|Unidentified)$/.test(code);
export const HALF = 3.45, LANE_W = HALF * 2 / 6, laneX = i => KEYS[i].wide ? 0 : (i - 2.5) * LANE_W;                // HALF: 道の真ん中から端まで
