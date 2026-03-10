// React component that mounts a Phaser game into a <div>.
// The idea:
// - We create a ref to a DOM element.
// - When the component mounts, we create a new Phaser.Game and tell
//   it to render into that element.
// - When the component unmounts, we destroy the Phaser.Game instance.

import { useEffect, useRef } from 'react'
import Phaser from 'phaser'
import gameConfig from '../game/config'

function PhaserGame() {
  // This ref points to the <div> that will contain the Phaser canvas.
  const containerRef = useRef(null)

  // We also keep a ref to the Phaser.Game instance so we can clean it up.
  const gameRef = useRef(null)

  useEffect(() => {
    // Only create the game once, when the component first mounts.
    if (!gameRef.current && containerRef.current) {
      // Merge our base config with the parent DOM element.
      // Phaser will insert its <canvas> inside this div.
      const config = {
        ...gameConfig,
        parent: containerRef.current,
      }

      gameRef.current = new Phaser.Game(config)
    }

    // Cleanup function: called when the component unmounts.
    return () => {
      if (gameRef.current) {
        // Destroy the Phaser instance and its children.
        gameRef.current.destroy(true)
        gameRef.current = null
      }
    }
  }, [])

  // The surrounding div makes it easy to style/position the game in React.
  return (
    <div
      ref={containerRef}
      style={{
        width: '800px',
        height: '600px',
        margin: '0 auto',
        border: '2px solid #444',
      }}
    />
  )
}

export default PhaserGame

