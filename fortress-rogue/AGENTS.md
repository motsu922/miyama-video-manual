# AGENTS.md — FORTRESS ROGUE 開発方針と遵守事項

このディレクトリ (`fortress-rogue/`) は FORTRESS ROGUE 本体です。リポジトリ直下の別アプリ（動画マニュアル）とは独立しており、互いのファイルを変更しないこと。

## 最優先ドキュメント
- 要件: `docs/REQUIREMENTS.md`（原文。改変しない）
- 計画: `docs/IMPLEMENTATION_PLAN.md`
- 進捗: `docs/PROGRESS.md`（作業のたびに更新）
- 設計判断: `docs/DECISIONS.md`（重要な判断は必ず追記）

## アーキテクチャの鉄則
1. **ロジックと描画の分離**: `src/core` `src/physics` `src/terrain` `src/combat` `src/turn` `src/ai` `src/meta` `src/data` は Phaser / Three.js / DOM に依存してはならない（Node 上の Vitest で動くこと）。
2. **決定論**: 戦闘ロジックの乱数はすべて `core/rng.ts` のシード付き RNG を使う。`Math.random()`・`Date.now()` を戦闘ロジックで使わない（演出専用コードでは可）。
3. **固定タイムステップ**: 物理は `data/balance.ts` の `FIXED_DT` 単位で進める。描画フレームレートに依存させない。
4. **連続衝突判定**: 弾は1ステップの移動を `COLLISION_SUBSTEP`（0.75px）以下に分割して判定する（すり抜け禁止）。
5. **AIに特別な物理を与えない**: AIは戦闘本体と同じ `combat/shot.ts` の `advanceProjectiles` / `simulateShot`（内部で `physics/projectile.ts` の `stepProjectile`）で弾道を予測する。
6. **データ駆動**: 機体・武器・ディレイ・命中倍率・ステージは `src/data/` の定義を変更するだけで調整できること。新武器は `WeaponDef` の追加と（必要なら）`combat/weaponBehaviors.ts` への振る舞い登録のみで追加する。
7. **記録可能性**: 戦闘入力 (`BattleCommand`)・シード・イベント (`BattleEvent`) は `Battle` が記録する。リプレイで同一結果が得られることをテストで担保する。
8. **メタ要素（ガチャ・所持・通貨）**は `src/meta/` に純粋関数で実装し、乱数は注入する（テスト可能に）。設定値は `src/data/gacha.ts`。パイロット・限界突破の補正は `combat/loadout.ts` の `effectiveTankDef` を経由し、戦闘側は `battle.defOf(t)` で実効性能を参照する（`TANKS[...]` を戦闘計算で直接使わない）。補正は小さく保ち、腕前で覆せる範囲に留める。
9. 地形状態は `Terrain.serialize()` / `Terrain.deserialize()` でシリアライズ可能に保つ。

## コーディング規約
- TypeScript strict。`any` は原則禁止。
- UIテキストは日本語。数値・英字ラベルはピクセルフォント。
- ドット絵テクスチャはアンチエイリアス無し・整数倍拡大（ズーム2）。エフェクトは制約なし。

## 作業手順
- 各Step完了時に `npm test` と `npm run build` を実行し、失敗を修正してから次へ進む。
- 画面に関わる変更後は `npm run e2e`（Playwright）でスクリーンショットを撮って目視確認する。
- 進捗は `docs/PROGRESS.md` に記録する。

## コマンド
```bash
npm install
npm run dev      # 開発サーバー
npm test         # Vitest（ロジック）
npm run build    # 型チェック + 本番ビルド
npm run e2e      # Playwright（ビルド後のプレビューで動作確認＋スクショ）
```
