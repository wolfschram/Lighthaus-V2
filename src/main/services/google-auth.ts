/**
 * Google Auth Helper
 * Manages OAuth tokens for Gmail and Calendar API access.
 * Reads tokens from ~/Library/Application Support/lighthaus/google-tokens.json
 */
import * as fs from 'fs';
import * as path from 'path';
import * as https from 'https';
import * as http from 'http';
import * as urlModule from 'url';
import { homedir } from 'os';
import { shell } from 'electron';

const CONFIG_DIR = process.platform === 'darwin'
  ? path.join(homedir(), 'Library', 'Application Support', 'lighthaus')
  : path.join(homedir(), '.lighthaus');
const TOKENS_PATH = path.join(CONFIG_DIR, 'google-tokens.json');

interface GoogleTokens {
  access_token: string;
  refresh_token: string;
  expiry_date: number;
}

let cachedTokens: GoogleTokens | null = null;

/**
 * Load Google OAuth tokens from disk.
 */
export function loadGoogleTokens(): GoogleTokens | null {
  try {
    if (fs.existsSync(TOKENS_PATH)) {
      const data = JSON.parse(fs.readFileSync(TOKENS_PATH, 'utf8')) as GoogleTokens;
      cachedTokens = data;
      return data;
    }
  } catch (err) {
    console.error('[google-auth] Failed to read tokens:', err);
  }
  return null;
}

function saveTokens(tokens: GoogleTokens): void {
  try {
    if (!fs.existsSync(CONFIG_DIR)) {
      fs.mkdirSync(CONFIG_DIR, { recursive: true });
    }
    fs.writeFileSync(TOKENS_PATH, JSON.stringify(tokens, null, 2), 'utf8');
    cachedTokens = tokens;
  } catch (err) {
    console.error('[google-auth] Failed to save tokens:', err);
  }
}

/**
 * Returns a valid Google access token, auto-refreshing if expiring within 5 min.
 */
export async function getGoogleAccessToken(): Promise<string> {
  const tokens = cachedTokens || loadGoogleTokens();
  if (!tokens?.access_token) {
    throw new Error('Not authenticated with Google. Connect Google in Lighthaus settings first.');
  }

  // Refresh if expiring within 5 minutes
  const fiveMinFromNow = Date.now() + 5 * 60 * 1000;
  if (tokens.expiry_date && tokens.expiry_date < fiveMinFromNow && tokens.refresh_token) {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

    if (!clientId || !clientSecret) {
      console.warn('[google-auth] Cannot refresh token: GOOGLE_CLIENT_ID or GOOGLE_CLIENT_SECRET not set');
      return tokens.access_token;
    }

    try {
      const refreshed = await refreshAccessToken(tokens.refresh_token, clientId, clientSecret);
      tokens.access_token = refreshed.access_token;
      tokens.expiry_date = Date.now() + (refreshed.expires_in * 1000);
      saveTokens(tokens);
    } catch (err) {
      console.error('[google-auth] Token refresh failed:', err);
      // Return existing token — may still work
    }
  }

  return tokens.access_token;
}

interface RefreshResponse {
  access_token: string;
  expires_in: number;
}

function refreshAccessToken(
  refreshToken: string,
  clientId: string,
  clientSecret: string
): Promise<RefreshResponse> {
  return new Promise((resolve, reject) => {
    const postData = new URLSearchParams({
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
      client_id: clientId,
      client_secret: clientSecret,
    }).toString();

    const req = https.request({
      hostname: 'oauth2.googleapis.com',
      path: '/token',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': Buffer.byteLength(postData),
      },
    }, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
          resolve(JSON.parse(data));
        } else {
          reject(new Error(`Token refresh failed ${res.statusCode}: ${data}`));
        }
      });
    });

    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}

/**
 * Make an authenticated HTTPS request to a Google API endpoint.
 */
export async function googleApi<T>(
  endpoint: string,
  method: string = 'GET',
  body?: Record<string, unknown>
): Promise<T> {
  const token = await getGoogleAccessToken();
  const url = endpoint.startsWith('http')
    ? endpoint
    : `https://www.googleapis.com${endpoint}`;

  return new Promise((resolve, reject) => {
    const urlObj = new URL(url);
    const postData = body ? JSON.stringify(body) : undefined;

    const headers: Record<string, string> = {
      Authorization: `Bearer ${token}`,
    };
    if (postData) {
      headers['Content-Type'] = 'application/json';
      headers['Content-Length'] = String(Buffer.byteLength(postData));
    }

    const req = https.request({
      hostname: urlObj.hostname,
      path: urlObj.pathname + urlObj.search,
      method,
      headers,
    }, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
          resolve(JSON.parse(data));
        } else {
          reject(new Error(`Google API error ${res.statusCode}: ${data}`));
        }
      });
    });

    req.on('error', reject);
    if (postData) {
      req.write(postData);
    }
    req.end();
  });
}

const OAUTH_PORT = 42813;
const REDIRECT_URI = `http://localhost:${OAUTH_PORT}/callback`;
const SCOPES = [
  'https://www.googleapis.com/auth/gmail.modify',
  'https://www.googleapis.com/auth/calendar.readonly',
  'https://www.googleapis.com/auth/calendar.events',
];

/**
 * Initiate the full Google OAuth consent flow.
 * Opens the user's browser, catches the callback on a local server,
 * exchanges the code for tokens, and saves them.
 */
export async function initiateGoogleOAuth(): Promise<{ success: boolean; error?: string }> {
  const clientId = process.env.GOOGLE_CLIENT_ID;
  const clientSecret = process.env.GOOGLE_CLIENT_SECRET;

  if (!clientId || !clientSecret) {
    return { success: false, error: 'GOOGLE_CLIENT_ID and GOOGLE_CLIENT_SECRET must be set in config/.env' };
  }

  const authUrl = `https://accounts.google.com/o/oauth2/v2/auth?` +
    `client_id=${encodeURIComponent(clientId)}` +
    `&redirect_uri=${encodeURIComponent(REDIRECT_URI)}` +
    `&response_type=code` +
    `&scope=${encodeURIComponent(SCOPES.join(' '))}` +
    `&access_type=offline` +
    `&prompt=consent`;

  return new Promise((resolve) => {
    const server = http.createServer(async (req, res) => {
      if (!req.url?.startsWith('/callback')) {
        res.writeHead(404);
        res.end('Not found');
        return;
      }

      const parsed = urlModule.parse(req.url, true);
      const code = parsed.query.code as string | undefined;
      const error = parsed.query.error as string | undefined;

      if (error) {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<html><body><h2>Authorization denied.</h2><p>You can close this tab.</p></body></html>');
        server.close();
        resolve({ success: false, error: `Google denied access: ${error}` });
        return;
      }

      if (!code) {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<html><body><h2>No authorization code received.</h2><p>You can close this tab.</p></body></html>');
        server.close();
        resolve({ success: false, error: 'No authorization code received from Google' });
        return;
      }

      // Exchange code for tokens
      try {
        const tokens = await exchangeCodeForTokens(code, clientId, clientSecret);
        saveTokens({
          access_token: tokens.access_token,
          refresh_token: tokens.refresh_token,
          expiry_date: Date.now() + (tokens.expires_in * 1000),
        });

        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end('<html><body><h2>Connected to Google.</h2><p>You can close this tab and return to Lighthaus.</p></body></html>');
        server.close();
        resolve({ success: true });
      } catch (err: any) {
        res.writeHead(200, { 'Content-Type': 'text/html' });
        res.end(`<html><body><h2>Token exchange failed.</h2><p>${err.message}</p></body></html>`);
        server.close();
        resolve({ success: false, error: err.message });
      }
    });

    server.listen(OAUTH_PORT, () => {
      console.log(`[google-auth] OAuth callback server listening on port ${OAUTH_PORT}`);
      shell.openExternal(authUrl);
    });

    // Timeout after 5 minutes
    setTimeout(() => {
      server.close();
      resolve({ success: false, error: 'OAuth timed out after 5 minutes' });
    }, 5 * 60 * 1000);
  });
}

function exchangeCodeForTokens(
  code: string,
  clientId: string,
  clientSecret: string
): Promise<{ access_token: string; refresh_token: string; expires_in: number }> {
  return new Promise((resolve, reject) => {
    const postData = new URLSearchParams({
      grant_type: 'authorization_code',
      code,
      redirect_uri: REDIRECT_URI,
      client_id: clientId,
      client_secret: clientSecret,
    }).toString();

    const req = https.request({
      hostname: 'oauth2.googleapis.com',
      path: '/token',
      method: 'POST',
      headers: {
        'Content-Type': 'application/x-www-form-urlencoded',
        'Content-Length': String(Buffer.byteLength(postData)),
      },
    }, (res) => {
      let data = '';
      res.on('data', (chunk) => data += chunk);
      res.on('end', () => {
        if (res.statusCode && res.statusCode >= 200 && res.statusCode < 300) {
          resolve(JSON.parse(data));
        } else {
          reject(new Error(`Token exchange failed ${res.statusCode}: ${data}`));
        }
      });
    });

    req.on('error', reject);
    req.write(postData);
    req.end();
  });
}
