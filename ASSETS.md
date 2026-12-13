# 素材と部品の一覧

2026-12-13 に確かめた内容です。

## このリポジトリに入っているもの

| 場所 | 中身 | 条件 |
|---|---|---|
| `*.js`、`*.py`、`index.html`、`band-tab/` | 自作。`band-tab/` は[楽曲分解](https://github.com/iromus/gakkyoku-bunkai)の一部 | MIT([LICENSE](LICENSE)) |
| `story/` | オープニングとタイトルの音楽。プログラムで音を組み立てた自作の曲(生成 AI の音は使っていない) | MIT([LICENSE](LICENSE)) |
| `sample/加速する夜の果て.mp3` | お試し用の曲。「加速する夜の果て」のサビ。Google の Gemini で作成(SynthID の透かし入り) | **MIT の対象外**。[Google の規約](https://policies.google.com/terms)と[生成 AI の使用禁止ポリシー](https://policies.google.com/terms/generative-ai/use-policy)に従ってください。人が作った曲として紹介したり、AI の学習に使ったりしないでください |
| `city/` | 窓明かりと路面の絵。[ambientCG](https://ambientcg.com) の素材を加工 | [CC0](https://docs.ambientcg.com/license/) |
| `vendor/three*.js`、`vendor/addons/` | [three.js](https://github.com/mrdoob/three.js) 0.187.0 | MIT([全文](vendor/LICENSE)) |
| `vendor/skyscraper.js` | three.js の見本 `SkyscraperGenerator.js` から、形を作る部分を抜き出したもの | MIT([全文](vendor/LICENSE)) |
| `vendor/three-vrm*.js` | [three-vrm](https://github.com/pixiv/three-vrm) 3.6.1(pixiv) | MIT([全文](vendor/LICENSE-three-vrm)) |
| `img/`、`docs/` | ゲームの画面を撮った絵。写っている3Dモデルの権利は、それぞれの権利者のもの(AvatarSample_A・B・C は pixiv) | **MIT の対象外**。モデルの条件に従ってください |

## 入っていないもの(自分で用意するもの)

| もの | 入れていない理由 |
|---|---|
| AvatarSample_A・B・C、ヴィータ(`.vrm`) | 作品に使うことは、ファイルの中の条件で許されています。ファイルそのものを配り直す条件は、公式の説明を確かめきれませんでした。A・B・C は CC0 ではありません |
| 踊りのデータ(`.vrma`) | Shapeweld は、どんな作品にも使ってよいとしています。データとしての転売は禁止です。配り直してよいかと、動きの元の出どころは、書かれていません |

## 準備のときに入る主な部品
[Demucs](https://github.com/adefossez/demucs)(音を分ける)、[librosa](https://librosa.org/)(音の解析)、[Basic Pitch](https://github.com/spotify/basic-pitch)(音の高さを聞き取る)、[yt-dlp](https://github.com/yt-dlp/yt-dlp)(URL の取り込み)、[FFmpeg](https://ffmpeg.org/)(音の変換)。それぞれのライセンスに従います。
