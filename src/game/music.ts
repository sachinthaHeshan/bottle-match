import Phaser from 'phaser';
import { POINTER_CURSOR } from './cursors';
import { stageFrame } from './responsive';

const STORAGE_KEY = 'bottle-match-music-muted';
const MUSIC_VOLUME = 0.45;
const musicButtons = new WeakMap<Phaser.Scene, Phaser.GameObjects.Image>();
let unlockListenerAttached = false;

/*
 * Three inputs, one effect.
 *
 * The player's own mute button is a MUSIC toggle: sound effects keep playing
 * when it is on. The platform's mute setting and ad playback are different —
 * both must silence everything — so they drive the global sound manager
 * instead, layered above the player's preference. The button therefore stays
 * responsive and keeps its meaning; it simply cannot un-mute over the platform.
 */
let platformMuted = false;
let adPlaying = false;
let sounds: Phaser.Sound.BaseSoundManager | undefined;

function applyGlobalMute(): void {
  if (sounds) {
    sounds.mute = platformMuted || adPlaying;
  }
}

/** Called by the first scene to boot, so the flags have something to act on. */
export function registerSoundManager(scene: Phaser.Scene): void {
  sounds = scene.sound;
  applyGlobalMute();
}

/** The CrazyGames mute setting. Takes priority over the in-game button. */
export function setPlatformMuted(muted: boolean): void {
  platformMuted = muted;
  applyGlobalMute();
}

/** Silences everything for the duration of an ad, as the ad policy requires. */
export function setAdPlaying(playing: boolean): void {
  adPlaying = playing;
  applyGlobalMute();
}

function backgroundTracks(scene: Phaser.Scene): Phaser.Sound.BaseSound[] {
  return scene.sound.getAll('bg');
}

/** One looping instance — scene.sound.play() would stack duplicates. */
function ensureBackgroundTrack(scene: Phaser.Scene): Phaser.Sound.BaseSound | null {
  if (!scene.cache.audio.exists('bg')) {
    return null;
  }

  const tracks = backgroundTracks(scene);
  let track = tracks.find((sound) => sound.isPlaying || sound.isPaused) ?? tracks[0];

  for (const sound of tracks) {
    if (sound !== track) {
      sound.stop();
      sound.destroy();
    }
  }

  if (!track) {
    track = scene.sound.add('bg', { loop: true, volume: MUSIC_VOLUME });
  }

  return track;
}

export function isMusicMuted(): boolean {
  try {
    return localStorage.getItem(STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function setMusicMuted(muted: boolean): void {
  try {
    localStorage.setItem(STORAGE_KEY, muted ? '1' : '0');
  } catch {
    // The button still toggles for this visit.
  }
}

/** Flips the saved mute flag, updates the corner button, and starts or stops the track. */
export function toggleMusicMuted(scene: Phaser.Scene): boolean {
  const muted = !isMusicMuted();
  setMusicMuted(muted);
  const button = musicButtons.get(scene);
  if (button?.active) {
    button.setFrame(muted ? 'muted' : 'on');
  }
  syncBackgroundMusic(scene);
  return muted;
}

function addSoundFrames(scene: Phaser.Scene): void {
  const texture = scene.textures.get('sound');
  if (!texture.has('muted')) {
    texture.add('muted', 0, 31, 37, 834, 799);
  }
  if (!texture.has('on')) {
    texture.add('on', 0, 887, 35, 853, 809);
  }
}

export function layoutMusicButton(scene: Phaser.Scene): void {
  const button = musicButtons.get(scene);
  if (!button?.active) {
    return;
  }
  const frame = stageFrame(scene.scale.width, scene.scale.height);
  button.setPosition(frame.width - frame.pad, frame.pad);
  button.setScale(frame.musicSize / button.frame.height);
}

/**
 * Starts the title-screen track immediately, or on the first click or key press
 * when the browser is still blocking audio.
 */
export function playBackgroundMusic(scene: Phaser.Scene): void {
  syncBackgroundMusic(scene);
  if (!scene.sound.locked || unlockListenerAttached) {
    return;
  }

  unlockListenerAttached = true;
  scene.sound.once('unlocked', () => {
    scene.sound.stopByKey('bg');
    syncBackgroundMusic(scene);
  });
}

/** Starts, resumes, or pauses the looping background track to match the mute button. */
export function syncBackgroundMusic(scene: Phaser.Scene): void {
  const music = ensureBackgroundTrack(scene);
  if (!music) {
    return;
  }

  if (isMusicMuted()) {
    if (music.isPlaying) {
      music.pause();
    }
    return;
  }

  if (scene.sound.isPlaying('victory')) {
    return;
  }

  if (music.isPaused) {
    music.resume();
    return;
  }
  if (music.isPlaying || scene.sound.isPlaying('bg')) {
    return;
  }
  music.play();
}

export function createMusicButton(scene: Phaser.Scene): Phaser.GameObjects.Image {
  addSoundFrames(scene);
  const button = scene.add
    .image(0, 0, 'sound', isMusicMuted() ? 'muted' : 'on')
    .setOrigin(1, 0)
    .setDepth(40);
  musicButtons.set(scene, button);
  layoutMusicButton(scene);
  button.setInteractive({
    cursor: POINTER_CURSOR,
    hitArea: new Phaser.Geom.Circle(button.width / 2, button.height / 2, button.height * 0.62),
    hitAreaCallback: Phaser.Geom.Circle.Contains,
  });

  button.on('pointerdown', () => {
    toggleMusicMuted(scene);
    scene.tweens.killTweensOf(button);
    layoutMusicButton(scene);
    scene.tweens.add({
      targets: button,
      scale: button.scale * 0.92,
      duration: 70,
      yoyo: true,
    });
  });
  return button;
}
