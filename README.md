# 音の街

音の消えた街に、あなたの曲を入れる。灯りが戻ったら、キーを叩いて街ごと演奏する。そんな、短い物語つきの 3D 音ゲーです(Windows 用)。

曲を入れると、ドラム、ベース、ギター、ボーカルに分けて、譜面を自動で作ります。全部あなたの PC の中でやるので、曲を外に送りません。

![演奏の画面](docs/play.jpg)

https://github.com/user-attachments/assets/e61fe188-9dcd-429c-bd9d-7aa3f06b9a11

舞台では、4つの灯りが音に合わせて回ります。3D モデルを自分で用意すると、ここで女の子が踊ります(下の「おどる子を呼ぶ」)。

## できること
- **手持ちの曲で遊ぶ**: むずかしさは3段階。7キーでも4キーでも遊べます。
- **外すと、音が消える**: 叩けなかったパートは、音も街の灯りも消えます。灯りが尽きたら、そこでおしまい。
- **街の声を聞く**: 右のスマホに、街の人の応援が流れます。うまく叩くほど、にぎやかになります。
- **じっくり聴く**: コードを見る、パートごとに聴く、WAV で保存する。[楽曲分解](https://github.com/iromus/gakkyoku-bunkai)の画面が、そのまま入っています。

## 準備(最初の1回だけ)
Windows と [Python](https://www.python.org/downloads/) の **3.10〜3.13** が必要です。ディスクは約1.5GB使います。曲を分けるのに GPU は要りません。

1. このページの「Code」→「Download ZIP」で保存し、展開する
2. `setup.bat` を開き、「Done」と出るまで数分待つ

## 遊び方
1. `start.bat` を開く(ブラウザに街が出ます)
2. 曲のファイルを落とす。または、動画の URL を貼る
3. 4分の曲なら、3分ほど待つ
4. 「あそぶ」を押して、光が線に重なったらキーを押す

すぐに試したいときは、`sample` フォルダの `加速する夜の果て.mp3` を入れてみてください。この街のテーマ曲のサビ、約35秒です(Google の Gemini で作成)。終わるときは、一緒に開く黒い画面を閉じます。

| キー | 音 |
|---|---|
| S / E | スネア / ハイハット |
| F / J | ギター低め / 高め(キーボードなども) |
| I | ボーカル |
| L | ベース |
| スペース | キック |
| Esc | 一時停止 |

キーは、曲選びの画面で変えられます。「おそい」「はやい」が続くときは、「調整」のタイミングを動かしてください。

## おどる子を呼ぶ
3D モデルと踊りのデータは、配り直してよいか確かめきれなかったので、ここには入れていません。お手数ですが、配布元の条件を読んでから、自分で `model` フォルダに入れてください。

![おどる子を呼んだところ](docs/dancer.jpg)

1. **モデル**: pixiv の [ChatVRM](https://github.com/pixiv/ChatVRM/tree/main/public) にある `AvatarSample_B.vrm` を入れる([条件](https://vroid.pixiv.help/hc/ja/articles/4402394424089))
2. **踊り**: [Shapeweld の無料の動き](https://shapeweld.com/tools/vrm-animations)から、下の8つを入れる([条件](https://shapeweld.com/terms))
3. 画面を読み込み直す

| ページでの名前 | `model` に入れるときの名前 |
|---|---|
| Wave dance | `Male_WaveDance.vrma` |
| Samba | `samba_dancing.vrma` |
| Hip hop | `Dance_Hip_Hop.vrma` |
| Disco | `Dance_Disco.vrma` |
| Uprock | `Bboy_Uprock.vrma` |
| Happy | `Happy.vrma` |
| Bashful | `Bashful.vrma` |
| Clap | `Clap.vrma` |

`AvatarSample_A.vrm`、`AvatarSample_C.vrm`、`vita.vrm` を持っている人は、同じ名前で入れると選べます。自分の VRM も、`model` に入れて `cast.js` に1行足せば踊れます。

## 知っておいてほしいこと
- 譜面は機械が聞き取って作ります。たまに「そこ叩く?」という所があります。
- 曲は15分まで。1曲あたり約100MBを使います。入れた曲は `songs` フォルダに残ります。
- インターネットにつなぐのは、準備のとき、最初の1曲でモデル(約53MB)を取り込むとき、URL を貼ったときだけです。
- URL の取り込みは、自分に権利がある動画か、利用が許されている動画に使ってください。
- 光とゆれが強めです。苦手な人は、「調整」の「光とゆれを、ひかえめにする」を入れてください。

## ライセンス
- **プログラムと `story` の音**: MIT License です。
- **`sample` の曲「加速する夜の果て」**: **MIT License の対象外**です。Google の Gemini で作った曲のサビで、AI 製だと分かる透かし(SynthID)が入っています。使うときは、[Google の規約](https://policies.google.com/terms)と[生成 AI の使用禁止ポリシー](https://policies.google.com/terms/generative-ai/use-policy)に従ってください。人が作った曲として紹介したり、AI の学習に使ったりしないでください。
- **ほかの人の素材と部品**: それぞれの条件があります。一覧は [ASSETS.md](ASSETS.md) を見てください。
