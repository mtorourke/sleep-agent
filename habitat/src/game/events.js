// Simple shared event emitter that both Phaser and React can import.
// This follows a very small "publish / subscribe" pattern:
// - React and Phaser can "listen" to events with on(eventName, handler)
// - Either side can "emit" events with emit(eventName, payload)
// This keeps the two systems loosely coupled and easy to reason about.

class SimpleEventEmitter {
  constructor() {
    // Map of event name -> array of listener functions
    this.listeners = {}
  }

  /**
   * Register a listener for a specific event.
   * @param {string} eventName - Name of the event to listen for.
   * @param {Function} handler - Function that should run when the event fires.
   */
  on(eventName, handler) {
    if (!this.listeners[eventName]) {
      this.listeners[eventName] = []
    }
    this.listeners[eventName].push(handler)
  }

  /**
   * Remove a previously registered listener.
   * @param {string} eventName - Name of the event you registered for.
   * @param {Function} handler - The same function reference you passed to on().
   */
  off(eventName, handler) {
    const handlers = this.listeners[eventName]
    if (!handlers) return

    this.listeners[eventName] = handlers.filter((fn) => fn !== handler)
  }

  /**
   * Emit (publish) an event so all listeners are called.
   * @param {string} eventName - Name of the event.
   * @param {*} payload - Optional data to send to listeners.
   */
  emit(eventName, payload) {
    const handlers = this.listeners[eventName]
    if (!handlers || handlers.length === 0) return

    handlers.forEach((fn) => {
      try {
        fn(payload)
      } catch (error) {
        // We catch errors here so one bad listener does not break others.
        console.error(`Error in event listener for "${eventName}"`, error)
      }
    })
  }
}

// Create a single shared instance for the whole app.
const gameEvents = new SimpleEventEmitter()

// Default export so both React and Phaser can import the same instance:
//   import gameEvents from '../game/events'
export default gameEvents

