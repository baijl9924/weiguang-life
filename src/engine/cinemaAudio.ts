/**
 * Single-Track Continuous Instrumental Soundtrack Engine.
 * Plays ONE warm, full-length CC0 1.0 pure instrumental piece ("End Scene Glow", ~3 min
 * gentle piano & soft strings from Open Lo-Fi) continuously from cover to finale —
 * zero mid-report track switching, zero crossfade clutter, just calm background warmth.
 *
 * Mobile/iOS hardened:
 * - Detects read-only `HTMLAudioElement.volume` (iOS Safari) and skips broken volume fades.
 * - Syncs `playing` state accurately with `el.play()` Promise rejection (autoplay policy).
 */

import { resolveAssetUrl } from './assetUrl';

export type SceneTrackId = 'theme';

export interface SceneTrackMeta {
  id: SceneTrackId;
  titleCn: string;
  instrumentTag: string;
  sourceTitle: string;
  src: string;
}

export const SCENE_SOUNDTRACKS: Record<SceneTrackId, SceneTrackMeta> = {
  theme: {
    id: 'theme',
    titleCn: '微光流年',
    instrumentTag: '钢琴与暖弦纯音乐',
    sourceTitle: 'End Scene Glow (Open Lo-Fi · CC0)',
    src: resolveAssetUrl('./audio/06-finale-glow.mp3'),
  },
};

export function resolveTrackIdForScene(_sceneIndex?: number): SceneTrackId {
  return 'theme';
}

const TARGET_VOLUME = 0.54;

function supportsVolumeControl(el: HTMLAudioElement): boolean {
  try {
    const prev = el.volume;
    const probe = prev === 0.5 ? 0.51 : 0.5;
    el.volume = probe;
    const changed = Math.abs(el.volume - probe) < 0.02;
    el.volume = prev;
    return changed;
  } catch {
    return false;
  }
}

class SingleTrackCinemaAudioEngine {
  private audio: HTMLAudioElement | null = null;
  private volumeWritable: boolean | null = null;
  private playing = false;
  private fadeRaf: number | null = null;
  private visibilityBound = false;
  private pausedByHidden = false;
  private listeners = new Set<(track: SceneTrackMeta, playing: boolean) => void>();

  private emit() {
    const meta = SCENE_SOUNDTRACKS.theme;
    this.listeners.forEach((fn) => fn(meta, this.playing));
  }

  public subscribe(fn: (track: SceneTrackMeta, playing: boolean) => void): () => void {
    this.listeners.add(fn);
    fn(SCENE_SOUNDTRACKS.theme, this.playing);
    return () => {
      this.listeners.delete(fn);
    };
  }

  private bindVisibilityGuard() {
    if (this.visibilityBound || typeof document === 'undefined') return;
    this.visibilityBound = true;
    document.addEventListener('visibilitychange', () => {
      if (!this.playing || !this.audio) return;
      if (document.hidden) {
        this.pausedByHidden = true;
        if (this.volumeWritable) {
          this.fadeVolume(0, 320, () => {
            if (this.pausedByHidden && this.audio) {
              this.audio.pause();
            }
          });
        } else {
          this.audio.pause();
        }
      } else if (this.pausedByHidden) {
        this.pausedByHidden = false;
        const p = this.audio.play();
        if (p && typeof p.catch === 'function') {
          p.catch(() => {
            this.playing = false;
            this.emit();
          });
        }
        if (this.volumeWritable) {
          this.fadeVolume(TARGET_VOLUME, 650);
        }
      }
    });
  }

  private ensureAudio(): HTMLAudioElement | null {
    if (typeof window === 'undefined') return null;
    this.bindVisibilityGuard();
    if (!this.audio) {
      const el = new Audio(SCENE_SOUNDTRACKS.theme.src);
      el.loop = true;
      el.preload = 'metadata';
      this.volumeWritable = supportsVolumeControl(el);
      if (this.volumeWritable) {
        el.volume = 0;
      }
      this.audio = el;
    }
    return this.audio;
  }

  private fadeVolume(target: number, durationMs: number, onDone?: () => void) {
    if (this.fadeRaf !== null) {
      cancelAnimationFrame(this.fadeRaf);
      this.fadeRaf = null;
    }
    const el = this.audio;
    if (!el) return;
    if (!this.volumeWritable) {
      onDone?.();
      return;
    }
    const startVol = el.volume;
    const startTime = performance.now();

    const step = (now: number) => {
      const progress = Math.min(1, (now - startTime) / Math.max(1, durationMs));
      const eased = 1 - Math.pow(1 - progress, 2);
      el.volume = Math.max(0, Math.min(1, startVol + (target - startVol) * eased));
      if (progress < 1) {
        this.fadeRaf = requestAnimationFrame(step);
      } else {
        this.fadeRaf = null;
        onDone?.();
      }
    };
    this.fadeRaf = requestAnimationFrame(step);
  }

  /** Intentionally a no-op: one continuous track plays cleanly across all scenes without switching. */
  public setSceneMood(_sceneIndex?: number) {
    // Keep music uninterrupted across scene transitions
  }

  public playSceneChime() {
    // Intentionally silent
  }

  public start(): boolean {
    const el = this.ensureAudio();
    if (!el) return false;
    if (this.playing) return true;

    this.playing = true;
    this.pausedByHidden = false;
    if (this.volumeWritable) {
      el.volume = 0;
    }
    const playPromise = el.play();
    if (playPromise && typeof playPromise.then === 'function') {
      playPromise
        .then(() => {
          if (this.playing && this.volumeWritable) {
            this.fadeVolume(TARGET_VOLUME, 850);
          }
        })
        .catch(() => {
          // Roll back UI state if browser autoplay policy blocks playback
          this.playing = false;
          this.emit();
        });
    } else if (this.volumeWritable) {
      this.fadeVolume(TARGET_VOLUME, 850);
    }
    this.emit();
    return true;
  }

  public stop() {
    this.playing = false;
    this.pausedByHidden = false;
    if (this.audio) {
      if (this.volumeWritable) {
        this.fadeVolume(0, 420, () => {
          if (!this.playing && this.audio) {
            this.audio.pause();
          }
        });
      } else {
        this.audio.pause();
      }
    }
    this.emit();
  }

  public toggle(): boolean {
    if (this.playing) {
      this.stop();
      return false;
    }
    return this.start();
  }

  public isPlaying(): boolean {
    return this.playing;
  }

  public getCurrentTrack(): SceneTrackMeta {
    return SCENE_SOUNDTRACKS.theme;
  }

  public getDiagnostics() {
    return {
      playing: this.playing,
      volumeWritable: this.volumeWritable,
      currentTrackId: 'theme' as SceneTrackId,
      targetTrackId: 'theme' as SceneTrackId,
      trackTitle: SCENE_SOUNDTRACKS.theme.titleCn,
      trackSrc: SCENE_SOUNDTRACKS.theme.src,
      totalSceneTracks: 1,
    };
  }
}

export const cinemaAudio = new SingleTrackCinemaAudioEngine();
