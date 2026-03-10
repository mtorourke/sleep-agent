// Phaser 3 scene that represents the "cabin" room in your game.
// It draws a simple background, a square "character" you can move,
// and three interactive zones (bed, desk, bookshelf).
//
// When the player stands on a zone and presses E, an event is emitted
// through the shared event emitter so React can open an overlay.

import Phaser from 'phaser'
import gameEvents from './events'

export default class CabinScene extends Phaser.Scene {
  constructor() {
    // The string key is how Phaser refers to this scene internally.
    super('CabinScene')

    // Simple flags/state we want to keep on the scene instance.
    this.player = null
    this.cursors = null
    this.wasdKeys = null
    this.interactKey = null
    this.currentZone = null
    this.isOverlayOpen = false
    this.zones = []

    // List of display objects (player, furniture, etc.) that should be
    // depth-sorted based on their y-position to fake 3/4 perspective.
    this.depthSortedObjects = []
  }

  /**
   * Phaser calls create() once when the scene starts.
   * We set up the background, player, controls, and interactive zones here.
   */
  create() {
    // --- Background: wall vs floor -----------------------------------------
    // We split the room into two big colored rectangles:
    // - Top third  : darker color (back wall)
    // - Bottom 2/3 : lighter color (floor)
    //
    // In a 3/4 view like Stardew Valley, objects higher up the screen are
    // visually "closer" to the wall, and objects lower down are "closer" to
    // the camera on the floor.

    const width = this.scale.width
    const height = this.scale.height
    const wallHeight = height / 3
    const floorHeight = height - wallHeight

    const backWall = this.add.rectangle(
      width / 2,
      wallHeight / 2,
      width,
      wallHeight,
      0x3a2414,
    )

    const floor = this.add.rectangle(
      width / 2,
      wallHeight + floorHeight / 2,
      width,
      floorHeight,
      0x6b4a2b,
    )

    // Ensure these background rectangles always stay behind everything else.
    backWall.setDepth(0)
    floor.setDepth(1)

    // --- Player ------------------------------------------------------------
    // Create a simple 32x32 green rectangle to act as the player.
    // We start them slightly below the vertical center so it feels like
    // they're standing on the floor in front of the back wall.
    const startX = width / 2
    const startY = wallHeight + floorHeight * 0.5
    const playerSize = 32

    this.player = this.add.rectangle(startX, startY, playerSize, playerSize, 0x00ff00)

    // Enable Arcade Physics on the rectangle so we can move it with velocity.
    this.physics.add.existing(this.player)
    this.player.body.setCollideWorldBounds(true)

    // --- Collision boundaries ----------------------------------------------
    // We add invisible physics bodies that the player collides with:
    // - A horizontal bar along the border between wall and floor so the
    //   player cannot walk "into" the wall graphics.
    // - A box around the floor area so the player cannot walk off-screen.
    //
    // These use Phaser "zones", which are invisible by default. We attach
    // static Arcade Physics bodies to them and then add a collider with
    // the player body.

    const boundaries = []

    // Wall/floor boundary: a thin horizontal strip across the cabin.
    const wallBoundary = this.add.zone(
      width / 2,
      wallHeight,
      width,
      10,
    )
    boundaries.push(wallBoundary)

    // Left and right sides of the floor area.
    const floorCenterY = wallHeight + floorHeight / 2

    const leftBoundary = this.add.zone(
      5,
      floorCenterY,
      10,
      floorHeight,
    )
    boundaries.push(leftBoundary)

    const rightBoundary = this.add.zone(
      width - 5,
      floorCenterY,
      10,
      floorHeight,
    )
    boundaries.push(rightBoundary)

    // Bottom edge of the floor so the player cannot leave the screen.
    const bottomBoundary = this.add.zone(
      width / 2,
      height - 5,
      width,
      10,
    )
    boundaries.push(bottomBoundary)

    // Turn all of the above zones into static physics bodies and make them
    // collide with the player's physics body.
    boundaries.forEach((boundary) => {
      this.physics.add.existing(boundary, true) // true => static body
      this.physics.add.collider(this.player, boundary)
    })

    // --- Controls ----------------------------------------------------------
    // Arrow keys (up, down, left, right).
    this.cursors = this.input.keyboard.createCursorKeys()

    // WASD keys for players who prefer that layout.
    this.wasdKeys = this.input.keyboard.addKeys({
      up: Phaser.Input.Keyboard.KeyCodes.W,
      down: Phaser.Input.Keyboard.KeyCodes.S,
      left: Phaser.Input.Keyboard.KeyCodes.A,
      right: Phaser.Input.Keyboard.KeyCodes.D,
    })

    // "E" key for interacting with zones.
    this.interactKey = this.input.keyboard.addKey(Phaser.Input.Keyboard.KeyCodes.E)

    // --- Interactive Zones -------------------------------------------------
    // Helper to create a colored rectangle plus a text label next to it.
    const makeZone = (x, y, width, height, color, label, eventName) => {
      const zoneRect = this.add.rectangle(x, y, width, height, color)
      zoneRect.setOrigin(0.5, 0.5)

      // Text label placed slightly above the zone to show what it is.
      const labelText = this.add.text(x - width / 2, y - height / 2 - 20, label, {
        fontSize: '16px',
        color: '#ffffff',
      })

      // We keep both the display object (labelText) and the plain string (label).
      return { rect: zoneRect, label, labelText, eventName }
    }

    // Reposition zones to feel like a 3/4-view room:
    // - Bed: upper-left, pushed up against the "back wall".
    // - Desk: right side of the room, partway down the floor.
    // - Bookshelf: centered along the back wall.
    const bedZone = makeZone(
      width * 0.25,
      wallHeight * 0.65,
      100,
      40,
      0x3366ff,
      'Bed (E)',
      'open-meditation',
    )

    const deskZone = makeZone(
      width * 0.75,
      wallHeight + floorHeight * 0.45,
      90,
      40,
      0xff9933,
      'Desk (E)',
      'open-journal',
    )

    const bookshelfZone = makeZone(
      width * 0.5,
      wallHeight * 0.5,
      140,
      40,
      0x9933ff,
      'Bookshelf (E)',
      'open-bookshelf',
    )

    this.zones = [bedZone, deskZone, bookshelfZone]

    // Track which display objects should participate in y-based depth sorting.
    // We want characters and furniture to change draw order as they move
    // up and down the screen.
    this.depthSortedObjects = [
      this.player,
      bedZone.rect,
      deskZone.rect,
      bookshelfZone.rect,
    ]

    // --- Listen for overlay close from React ------------------------------
    // React will emit "close-overlay" so the game knows the overlay is gone.
    gameEvents.on('close-overlay', () => {
      this.isOverlayOpen = false
    })
  }

  /**
   * update() is called every frame (typically 60 times per second).
   * We read input here and move the player rectangle.
   */
  update(time, delta) {
    // If an overlay is open in React, we simply freeze the character.
    if (this.isOverlayOpen) {
      this.stopPlayer()
      // Even when frozen, keep depth sorting updated in case something changed.
      this.updateDepthSorting()
      return
    }

    this.handleMovement(delta)
    this.checkZoneOverlapAndInteraction()
    this.updateDepthSorting()
  }

  /**
   * Stop player movement by setting velocity to zero.
   */
  stopPlayer() {
    if (this.player && this.player.body) {
      this.player.body.setVelocity(0, 0)
    }
  }

  /**
   * Read the keyboard state and move the player using Arcade Physics.
   * We use a simple "set velocity based on keys" approach.
   */
  handleMovement(delta) {
    if (!this.player || !this.player.body) return

    const speed = 200
    const body = this.player.body

    // Reset any previous velocity so each frame starts from 0.
    body.setVelocity(0, 0)

    // Check arrow keys and WASD keys. If either is pressed, move the player.
    const left = this.cursors.left.isDown || this.wasdKeys.left.isDown
    const right = this.cursors.right.isDown || this.wasdKeys.right.isDown
    const up = this.cursors.up.isDown || this.wasdKeys.up.isDown
    const down = this.cursors.down.isDown || this.wasdKeys.down.isDown

    if (left) {
      body.setVelocityX(-speed)
    } else if (right) {
      body.setVelocityX(speed)
    }

    if (up) {
      body.setVelocityY(-speed)
    } else if (down) {
      body.setVelocityY(speed)
    }

    // We do not worry about diagonal speed normalization here, to keep things simple.
  }

  /**
   * Check whether the player rectangle is overlapping any interactive zone.
   * If so, and the player presses E, we emit the appropriate event.
   */
  checkZoneOverlapAndInteraction() {
    if (!this.player) return

    this.currentZone = null
    const playerBounds = this.player.getBounds()

    // Find the first zone whose rectangle overlaps the player rectangle.
    for (const zone of this.zones) {
      const zoneBounds = zone.rect.getBounds()
      const overlaps = Phaser.Geom.Intersects.RectangleToRectangle(playerBounds, zoneBounds)
      if (overlaps) {
        this.currentZone = zone
        break
      }
    }

    // Only react to E key *press* (not hold) to avoid spamming events.
    if (this.currentZone && Phaser.Input.Keyboard.JustDown(this.interactKey)) {
      this.emitZoneEvent(this.currentZone)
    }
  }

  /**
   * Emit a specific event for the given zone so React can open an overlay.
   */
  emitZoneEvent(zone) {
    if (!zone || !zone.eventName) return

    // Mark that an overlay is now expected to be open.
    this.isOverlayOpen = true

    // Emit through the shared event emitter so React can react.
    // Example: "open-meditation", "open-journal", "open-bookshelf"
    gameEvents.emit(zone.eventName, {
      // You can pass any additional data here later if needed.
      source: 'CabinScene',
      label: zone.label,
    })
  }

  /**
   * Simple y-based depth sorting.
   *
   * In a 3/4 / top-down hybrid view, we want objects that are "lower" on
   * the screen (larger y value) to be drawn in front of objects that are
   * "higher" on the screen (smaller y value).
   *
   * Phaser lets us set a numeric "depth" for each display object. Objects
   * with higher depth are drawn later (in front). By setting depth equal
   * to the object's y-position, we get a very cheap illusion of depth:
   *
   *   - When the player walks in front of the bed, their y increases,
   *     so their depth becomes greater than the bed's depth and they are
   *     drawn in front.
   *   - When they walk behind, their y (and therefore depth) is smaller,
   *     so the bed is drawn on top.
   */
  updateDepthSorting() {
    if (!this.depthSortedObjects) return

    for (const obj of this.depthSortedObjects) {
      if (obj && typeof obj.setDepth === 'function') {
        obj.setDepth(obj.y)
      }
    }

    // Make sure the text labels are always drawn slightly in front of
    // their corresponding rectangles so they stay readable.
    for (const zone of this.zones) {
      if (zone.rect && zone.labelText && zone.rect.depth !== undefined) {
        zone.labelText.setDepth(zone.rect.depth + 1)
      }
    }
  }
}

