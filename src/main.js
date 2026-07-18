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
  'Audio preview: __dragonScroll.audio.play("fireball"|"hit"|"enemyDeath", { power, strength, weapon, type })',
);
