export const SPOTIFY_CONFIG = {
    clientId: process.env.REACT_APP_SPOTIFY_CLIENT_ID || '',
    redirectUri: process.env.REACT_APP_REDIRECT_URI || 'https://localhost:3000/callback',
    scopes: [
        'user-read-private',
        'user-read-email',
        'playlist-modify-public',
        'playlist-modify-private',
        'playlist-read-private',
        'playlist-read-collaborative'
    ]
};
