// Basic Phaser 3 game configuration.
// This tells Phaser how big the canvas should be, which physics system to use,
// and which scene(s) to start with.

import Phaser from 'phaser'
import CabinScene from './CabinScene'

// Export a plain configuration object that can be reused by React
// when creating the Phaser.Game instance.
const config = {
  // Phaser will decide between WebGL and Canvas automatically.
  type: Phaser.AUTO,

  // Size of the game canvas in pixels.
  width: 800,
  height: 600,

  // Default background color if a scene does not override it.
  backgroundColor: '#222222',

  // Use the lightweight Arcade Physics system.
  physics: {
    default: 'arcade',
    arcade: {
      debug: false,
    },
  },

  // The first (and currently only) scene in the game.
  scene: [CabinScene],
}

export default config

