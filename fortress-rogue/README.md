# FORTRESS ROGUE（フォートレス・ローグ）— Phase 1

ターン制砲撃 × ハクスラを目指すオリジナルゲームの **Phase 1：戦闘基盤** です。
8bit風ドット絵の戦車・地形と、Three.js によるリアルタイム3D背景・派手なエフェクトを組み合わせています。

![戦闘画面](e2e/screenshots/battle.png)

## 起動方法

必要環境: Node.js 20 以上（22 推奨）

```bash
cd fortress-rogue
npm install
npm run dev
```

表示された URL（通常 `http://localhost:5173/`）をブラウザで開きます。
スマートフォンで試す場合は同じネットワークから `http://<PCのIP>:5173/` を開き、**横画面**にしてください。

本番ビルドとプレビュー:

```bash
npm run build     # 型チェック + dist/ に出力
npm run preview   # http://localhost:4173/
```

`dist/` は相対パスで出力されるため、任意の静的ホスティングに置けます。

## テスト

```bash
npm test          # Vitest：物理・地形・命中・ディレイ・戦闘・AI・リプレイ（40件）
npm run e2e       # Playwright：画面遷移・操作・練習モード・AI対戦の決着・スマホ横画面
```

- 初回のみ `npx playwright install chromium` が必要です（任意の Chromium を使う場合は `PW_CHROMIUM=/path/to/chrome npm run e2e`）。
- e2e のスクリーンショットは `e2e/screenshots/` に保存されます。
- バランス確認シミュレーション: `BALANCE=1 npx vitest run tests/balance.sim.test.ts`

## 遊び方

| 操作 | タッチ | キーボード |
| --- | --- | --- |
| 移動（1ターンの移動量に上限あり・移動距離でディレイ増加） | ◀ ▶ 長押し | ← → / A D |
| 角度 | − ＋（長押しで加速） | ↑ ↓ / W S（Shift で 0.1 単位） |
| 向き反転 | ⇄ | F |
| パワー | − ＋ / ゲージをドラッグ | Q E（Shift で 0.1 単位） |
| 武器選択 | 武器ボタン | 1 2 3 |
| 発射 | 発射 | Space |
| ターン終了（移動のみ） | ターン終了 | Enter |
| 視点切替（2倍 ⇔ 全体） | 視点 | Z |
| カメラ移動 | フィールドをドラッグ | — |
| ポーズ | ≡ | Esc |

- **風**: 行動開始時に変化し、上部に向きと強さを表示。武器ごとに風の影響度が違います。
- **ディレイ制**: 重い武器・長い移動ほど次の行動が遅れます。左上の NEXT に今後5回の行動順（選択中の武器を反映）を表示。
- **命中区分**: 爆風（最大50%・距離減衰）/ 至近弾 80% / 直撃 100% / 弱点精密命中 150%（PERFECT HIT 演出）。
- **地形**: 砲撃で削れます。足場を失った戦車は落下し、ステージ外へ落ちると撃破。地形破壊弾で敵の足場を崩しましょう。
- **練習モード**: 反撃しない標的を相手に、完全な予測弾道（ON/OFF 可）を見ながら練習できます。
- 通常戦闘では予測弾道は表示されず、砲口からの短いガイドと前回の角度/パワーのみ表示されます。

### デバッグ用URLパラメータ

- `?auto=1` … プレイヤー機も AI（HARD）が操作する観戦モード
- `?speed=N` … 戦闘の進行速度を N 倍（1〜16）
- 設定画面の「性能表示」で FPS・シミュレーション時間・背景描画時間・パーティクル数・AI思考時間を表示

## 構成

```
src/
  core/        戦闘ルール・状態（Battle）、型、シード付き乱数
  physics/     弾道（固定ステップ＋連続衝突）、戦車の接地/登坂/落下
  terrain/     ピクセルマスク地形（生成・形状別破壊・シリアライズ）
  combat/      命中区分とダメージ、武器の振る舞い（分裂など）、射撃シミュレーション
  turn/        ディレイ制ターン管理・行動順予測
  ai/          候補探索型AI（EASY / NORMAL / HARD）
  data/        機体・武器・ステージ・物理定数、json/（ディレイ値・命中倍率）
  rendering/   ドット絵テクスチャ生成、地形描画、戦車描画
  background/  Three.js 3D背景（山岳・渓谷・滝・浮遊島・巨大建造物・フォグ・ブルーム）
  effects/     爆発・衝撃波・火花・破片・煙・発光
  audio/       WebAudio 合成の効果音・BGM
  ui/          Phaser シーン（タイトル/機体選択/戦闘/HUD/リザルト/設定）
tests/         Vitest
e2e/           Playwright
docs/          要件・実装計画・進捗・設計判断
```

ロジック層（core/physics/terrain/combat/turn/ai/data）は描画に依存せず Node 上で動作します。
同じシードとコマンド列から同じ戦闘が再現でき（`Battle.replay`）、入力・シード・イベント・地形状態を記録できます（`Battle.record()`）。

## 調整ポイント

- ディレイ値: `src/data/json/delays.json`
- 命中倍率・至近弾距離: `src/data/json/hit.json`
- 物理定数（重力・風・タイムステップ等）: `src/data/balance.ts`
- 機体: `src/data/tanks.ts` / 武器: `src/data/weapons.ts` / ステージ: `src/data/stages.ts`
- AI難易度: `src/ai/ai.ts` の `AI_PROFILES`
