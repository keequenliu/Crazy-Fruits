import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { FRUITS } from '../shared/config/game';
import { BACKGROUNDS, TRACKS, type TrackSpec } from '../shared/config/themes';
import { pickTrack } from '../game/managers/MusicPlayer';
import { sanitizeSettings } from '../game/platform/storage';

const asset = (path: string) => existsSync(resolve(import.meta.dirname, '../game/assets', path));

describe('选曲', () => {
  it('只在所选风格里选，不连续重复', () => {
    for (const style of ['sport', 'kungfu'] as const) {
      let last: string | null = null;
      for (let i = 0; i < 40; i++) {
        const track: TrackSpec = pickTrack(style, last)!;
        expect(track.style).toBe(style);
        expect(track.key).not.toBe(last);
        last = track.key;
      }
    }
  });

  it('混合时两种风格都会出现，首页曲不会出现', () => {
    const styles = new Set(Array.from({ length: 20 }, (_, i) => pickTrack('mix', null, () => i / 20)!.style));
    expect([...styles].sort()).toEqual(['kungfu', 'sport']);
  });

  it('关闭音乐时不选曲', () => {
    expect(pickTrack('off', null)).toBeNull();
  });
});

describe('外观设置', () => {
  it('保留合法的音乐和背景，旧版本或损坏的值用默认值', () => {
    expect(sanitizeSettings({ music: 'kungfu', background: 'random' })).toMatchObject({ music: 'kungfu', background: 'random' });
    expect(sanitizeSettings({ sound: false })).toMatchObject({ sound: false, music: 'mix', background: 'dojo' });
    expect(sanitizeSettings({ music: 'x', background: 'y' } as never)).toMatchObject({ music: 'mix', background: 'dojo' });
  });
});

describe('资源文件齐全', () => {
  it.each(TRACKS.map((t) => t.key))('音乐 %s', (key) => expect(asset(`music/${key}.ogg`)).toBe(true));
  it.each(BACKGROUNDS.map((b) => b.key))('背景 %s', (key) => {
    expect(asset(`backgrounds/${key}.webp`)).toBe(true);
    expect(asset(`backgrounds/thumbs/${key}.webp`)).toBe(true);
  });
  it.each(FRUITS.map((f) => f.key))('水果 %s', (key) => expect(asset(`art/${key}.webp`)).toBe(true));
});
