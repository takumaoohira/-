# 渋谷スクランブル散歩

渋谷スクランブル交差点とその周辺を歩いて探検する、ブラウザ用の3Dゲームです。`index.html` を開くだけで遊べます（three.js の読み込みにネット接続が必要）。

## 遊び方

歩行者信号が青になったら人波と一緒に渡り、12か所のスポットを見つけます。

| 操作 | パソコン | スマホ |
|---|---|---|
| 歩く | WASD / 矢印キー | 左下のスティック |
| 走る | Shift を押しながら | スティックを倒しきる |
| 見回す | 画面をクリックしてマウス（Esc で解除） | 画面をなぞる |
| 時間帯（雨の夜・夜・夕暮れ・昼） | T | ボタン |
| 一人称 / 三人称 | V | ボタン |
| 撮影 / 手帳 | P / M | ボタン |
| 音 / 画質 | N / Q | ボタン |

動きが重いときは画質が自動で下がります。`Q` で手動に切り替えられます。

## 実際の渋谷と違うところ

- 建物の配置・形・高さは OpenStreetMap のデータです。高さの記録がない建物は推定です。
- 横断歩道と縁石は国土地理院の空中写真を見て作図しました。撮影時期が古く、今と違う場合があります。
- 地面は平らです（実際は谷底で、周囲は坂）。
- 外壁・窓・室内は自動生成です。店名・広告・アーティストはすべて架空です。
- 信号の秒数、人と車の数は遊びやすさに合わせた値です。

## 出典とライセンス

| 素材 | 出典 |
|---|---|
| 地図 | © [OpenStreetMap contributors](https://www.openstreetmap.org/copyright)（ODbL） |
| 横断歩道・縁石の参考 | [国土地理院](https://maps.gsi.go.jp/development/ichiran.html) 空中写真 |
| 人物・歩行動作 | [Microsoft Rocketbox](https://github.com/microsoft/Microsoft-Rocketbox)（MIT、`LICENSE-rocketbox.txt`） |
| 路面・壁・空・小物 | [Poly Haven](https://polyhaven.com/)（CC0） |
| 3D表示 | [three.js](https://threejs.org/) 0.170.0（MIT） |

車、ハチ公像、看板、広告、室内、音は自作です。

## 直し方

`index.html` は生成物です。`tools/` を直して作り直します。

```
cd tools
python3 build.py              # 素材は今の index.html から使い回す
```

- `src.html` 画面の部品 / `world.js` 街 / `game.js` 人・車・信号・天気・操作
- `assets/` は素材を作ったときのスクリプトの控えです。Blender（bpy）と、元データ（OpenStreetMap、Poly Haven、Rocketbox）の用意が別に必要です。
