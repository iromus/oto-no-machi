// おどる子の一覧。踊りのデータがそろうと、model/ にいる子が曲選びに出る(入れ方は README)。増やすときは、model/ に VRM を置いて、ここに1行足す(VRM 0 と 1.0 のどちらでもよい)
// light: 明るさ(1 でモデルのまま)。rim: ふちの光の色。名前は、材質の名前に含まれる言葉。id と同じ名前の絵 img/cast-<id>.jpg があれば、顔の絵に使う(無くてもよい)
export const CAST = [
  { id: 'vita', name: 'ヴィータ', note: 'サイバーな青い衣装', file: 'vita.vrm', light: { EYE: 0.46, SKIN: 0.56, FACE: 0.58, HAIR: 0.42, OTHER: 0.52 }, rim: { HAIR: '#7a6cff', SKIN: '#4a2a50', OTHER: '#2f7fb8' } },
  { id: 'neon', name: 'ネオン', note: 'ツインテールの派手髪', file: 'AvatarSample_B.vrm', light: { EYE: 0.46, SKIN: 0.74, FACE: 0.74, OTHER: 0.52 }, rim: { HAIR: '#8a5cff', SKIN: '#5a2a66', OTHER: '#2f7fb8' } },
  { id: 'cardigan', name: 'カーディガン', note: 'ふんわり普段着', file: 'AvatarSample_A.vrm', light: { EYE: 0.46, SKIN: 0.56, FACE: 0.58, CLOTH: 0.42, OTHER: 0.50 }, rim: { HAIR: '#7a6cff', SKIN: '#4a2a50', OTHER: '#2f7fb8' } },
  { id: 'jacket', name: 'ジャケット', note: '黒いストリート服', file: 'AvatarSample_C.vrm', light: { EYE: 0.46, SKIN: 0.60, FACE: 0.60, OTHER: 0.50 }, rim: { HAIR: '#7a6cff', SKIN: '#4a2a50', OTHER: '#2f7fb8' } },
];
