// Top-level React component for your Habitat project.
// It renders the Phaser game and listens for events emitted by the game
// (like "open-meditation") so it can show simple overlays.

import { useEffect, useState } from 'react'
import './App.css'
import PhaserGame from './components/PhaserGame'
import gameEvents from './game/events'

function App() {
  // Tracks which overlay (if any) is currently open.
  // null means "no overlay".
  const [activeOverlay, setActiveOverlay] = useState(null)

  // Set up listeners once when the component mounts.
  useEffect(() => {
    // Each of these handlers updates React state when the game emits an event.
    const handleOpenMeditation = () => {
      setActiveOverlay('Meditation')
    }

    const handleOpenJournal = () => {
      setActiveOverlay('Journal')
    }

    const handleOpenBookshelf = () => {
      setActiveOverlay('Bookshelf')
    }

    // Register the handlers with the shared event emitter.
    gameEvents.on('open-meditation', handleOpenMeditation)
    gameEvents.on('open-journal', handleOpenJournal)
    gameEvents.on('open-bookshelf', handleOpenBookshelf)

    // Cleanup: remove listeners if this component ever unmounts.
    return () => {
      gameEvents.off('open-meditation', handleOpenMeditation)
      gameEvents.off('open-journal', handleOpenJournal)
      gameEvents.off('open-bookshelf', handleOpenBookshelf)
    }
  }, [])

  // Called when the user clicks the "Close" button on the overlay.
  const handleCloseOverlay = () => {
    setActiveOverlay(null)

    // Tell the game that the overlay is now closed.
    // The scene listens for this and resumes normal movement.
    gameEvents.emit('close-overlay')
  }

  // Very small inline styles for the overlay. You could move these into CSS
  // later if you prefer.
  const overlayStyles = {
    position: 'fixed',
    top: 0,
    left: 0,
    width: '100vw',
    height: '100vh',
    backgroundColor: 'rgba(0, 0, 0, 0.6)',
    display: 'flex',
    alignItems: 'center',
    justifyContent: 'center',
    zIndex: 1000,
  }

  const overlayContentStyles = {
    backgroundColor: '#ffffff',
    padding: '24px 32px',
    borderRadius: '8px',
    minWidth: '260px',
    textAlign: 'center',
    boxShadow: '0 4px 12px rgba(0, 0, 0, 0.4)',
  }

  const overlayButtonStyles = {
    marginTop: '16px',
    padding: '8px 16px',
    borderRadius: '4px',
    border: 'none',
    cursor: 'pointer',
    backgroundColor: '#1976d2',
    color: '#ffffff',
    fontSize: '14px',
  }

  return (
    <div
      style={{
        minHeight: '100vh',
        display: 'flex',
        flexDirection: 'column',
        alignItems: 'center',
        justifyContent: 'flex-start',
        paddingTop: '24px',
        background: 'linear-gradient(180deg, #1e1e2f, #121212)',
        color: '#ffffff',
      }}
    >
      {/* Simple heading for your game. */}
      <h1 style={{ marginBottom: '16px' }}>Habitat</h1>

      {/* This component mounts the Phaser game canvas. */}
      <PhaserGame />

      {/* When an overlay is active, render a full-screen overlay above the game. */}
      {activeOverlay && (
        <div style={overlayStyles}>
          <div style={overlayContentStyles}>
            <h2 style={{ marginTop: 0 }}>
              {activeOverlay} Opened
            </h2>
            <p style={{ marginBottom: '12px' }}>
              This is a simple placeholder overlay for{' '}
              {activeOverlay.toLowerCase()}.
            </p>
            <button type="button" style={overlayButtonStyles} onClick={handleCloseOverlay}>
              Close
            </button>
          </div>
        </div>
      )}
    </div>
  )
}

export default App

