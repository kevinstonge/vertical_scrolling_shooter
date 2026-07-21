import { Game } from './game/Game.js';

const canvas = document.getElementById('game-canvas');

if (!(canvas instanceof HTMLCanvasElement)) {
  throw new Error('Missing #game-canvas');
}

const game = new Game(canvas);
game.start();

// Helpful for debugging in the browser console
window.__dragonScroll = game;

console.info(
  '%cDragon Scroll%c — Phase 1 combat online. Fireballs + bats!',
  'color:#f0c14b;font-weight:bold',
  'color:inherit',
);
console.info(
  'Audio SFX: __dragonScroll.audio.play("fireball"|"hit"|"enemyDeath"|"meatPickup", { power, strength, weapon, type, size })',
);
console.info(
  'Audio BGM: __dragonScroll.audio.playMusic("level1") | .stopMusic() | .pauseMusic() | .resumeMusic() | .listMusicTracks()',
);
console.info(
  'Player skins: __dragonScroll.cyclePlayerSkin() | .setPlayerSkin("coral"|"emerald"|"neon_purple"|"spider_dragon"|"rad_80s"|"rad_80s_v2")',
);
