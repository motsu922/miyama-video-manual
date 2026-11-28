import Phaser from 'phaser';
import { audio } from '../audio/audio';
import { PLAYER_TEAM } from '../core/battle';
import type { Battle } from '../core/battle';
import { battleReward } from '../meta/rewards';
import { persist, save } from '../meta/store';
import type { BattleConfig } from './services';
import { COLORS, NeonButton, css, panel, textJP, textPX } from './widgets';

export class ResultScene extends Phaser.Scene {
  private data0!: { config: BattleConfig; battle: Battle; durationMs: number };
  constructor() {
    super('Result');
  }
  init(data: { config: BattleConfig; battle: Battle; durationMs: number }) {
    this.data0 = data;
  }
  create() {
    const { battle, config, durationMs } = this.data0;
    const win = battle.result === 'victory';
    const me = battle.tanks.find((t) => t.team === PLAYER_TEAM)!;
    const color = win ? COLORS.cyan : COLORS.red;
    const veil = this.add.graphics();
    veil.fillStyle(0x05060f, 0.6);
    veil.fillRect(0, 0, 1280, 720);
    panel(this, 290, 40, 700, 640, color, 0.92);
    const title = textPX(this, 640, 100, win ? 'VICTORY' : 'DEFEAT', 54, color).setOrigin(0.5);
    title.setShadow(0, 0, css(color), 20, true, true);
    textJP(this, 640, 152, win ? '勝利 ─ 敵部隊を殲滅した' : '敗北 ─ 機体を失った', 22, COLORS.text).setOrigin(0.5);
    const s = me.stats;
    const acc = s.shots > 0 ? Math.round((s.hits / s.shots) * 100) : 0;
    const sec = Math.round(durationMs / 1000);
    // 報酬（AI対戦のみ・自動観戦モードは対象外）
    const auto = typeof location !== 'undefined' && new URLSearchParams(location.search).get('auto') === '1';
    const reward = config.mode === 'vsAi' && !auto ? battleReward(win, config.difficulty, config.enemyCount, s) : 0;
    if (reward > 0) {
      save.coins += reward;
      if (win) save.battlesWon++;
      persist();
    }
    const rows: [string, string][] = [
      ['与ダメージ', `${s.damageDealt}`],
      ['命中率', `${acc}%  (${s.hits}/${s.shots})`],
      ['精密命中回数', `${s.perfectHits}`],
      ['地形破壊量', `${s.terrainDestroyed} px`],
      ['撃破数', `${s.kills}`],
      ['戦闘時間', `${Math.floor(sec / 60)}:${String(sec % 60).padStart(2, '0')}  (${battle.turn} ターン)`],
    ];
    rows.push(['獲得コア', reward > 0 ? `+${reward}  (所持 ${save.coins})` : config.mode === 'practice' ? '練習モードは報酬なし' : '-']);
    rows.forEach(([k, v], i) => {
      const y = 188 + i * 44;
      textJP(this, 370, y, k, 22, COLORS.dim);
      textPX(this, 910, y + 4, v, 16, COLORS.text).setOrigin(1, 0);
      const g = this.add.graphics();
      g.lineStyle(1, COLORS.line, 1);
      g.lineBetween(370, y + 34, 910, y + 34);
    });
    new NeonButton(this, 640, 525, { w: 360, h: 64, label: 'リトライ', sub: 'RETRY', size: 26, accent: COLORS.yellow, onPress: () => this.scene.start('Battle', { config: { ...config, seed: undefined } }) }).setName('retry');
    new NeonButton(this, 420, 615, { w: 220, h: 56, label: '編成へ', size: 20, onPress: () => this.scene.start('Select', { config }) });
    new NeonButton(this, 640, 615, { w: 200, h: 56, label: 'ガチャ', size: 20, accent: 0xffd84d, onPress: () => this.scene.start('Gacha', { back: { scene: 'Title' } }) }).setName('to-gacha');
    new NeonButton(this, 860, 615, { w: 220, h: 56, label: 'タイトルへ', size: 20, accent: COLORS.magenta, onPress: () => this.scene.start('Title') });
    audio.playBgm('title');
    this.input.keyboard?.on('keydown-ENTER', () => this.scene.start('Battle', { config: { ...config, seed: undefined } }));
    (window as unknown as { __result?: unknown }).__result = { result: battle.result, stats: s, turns: battle.turn, reward, record: battle.record() };
  }
}
