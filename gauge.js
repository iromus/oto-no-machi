// 街の灯り(ゲージ)の増え方と減り方。音の数で割るので、短い曲でも長い曲でも同じくらいの厳しさになる
const HARD = 1.2, REGAIN = 0.5, GRADE = [0, 1, 1.15];                                        // HARD: 減る量の倍率。REGAIN: 戻る量。GRADE: 並・良・極で戻る割合(並は戻らない)
export const START = 0.8;
const unit = count => Math.min(0.05, Math.max(0.022, 14 / count));
export const costOf = count => unit(count) * HARD;                                           // ミス1回で減る量
export const hitGain = (count, grade) => unit(count) * REGAIN * GRADE[grade];                // grade: 0=並 1=良 2=極
