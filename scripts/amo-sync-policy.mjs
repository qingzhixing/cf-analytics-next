#!/usr/bin/env node
// Sync privacy-policy.md to the AMO add-on listing as its privacy policy text.
// Usage: AMO_API_KEY=... AMO_API_SECRET=... node scripts/amo-sync-policy.mjs [--dry-run]
import { createHmac, randomUUID } from 'node:crypto';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const AMO_GUID = 'cf-analytics-pro-max@qingzhixing.dev';
export const AMO_API_BASE = process.env.AMO_API_BASE || 'https://addons.mozilla.org/api/v5';
export const POLICY_FILE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'privacy-policy.md');

function base64url(value) {
  return Buffer.from(value).toString('base64url');
}

export function createJwt(apiKey, apiSecret, nowSeconds = Math.floor(Date.now() / 1000)) {
  if (!apiKey || !apiSecret) throw new Error('AMO API key and secret are required');
  const header = base64url(JSON.stringify({ alg: 'HS256', typ: 'JWT' }));
  const payload = base64url(JSON.stringify({
    iss: apiKey,
    jti: randomUUID(),
    iat: nowSeconds,
    exp: nowSeconds + 270,
  }));
  const signature = createHmac('sha256', apiSecret).update(header + '.' + payload).digest('base64url');
  return header + '.' + payload + '.' + signature;
}

export function buildPolicyPayload(policyText) {
  return JSON.stringify({ privacy_policy: { 'en-US': policyText } });
}

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

async function main() {
  const dryRun = process.argv.includes('--dry-run');
  const policy = await readFile(POLICY_FILE, 'utf8');
  if (!policy.trim()) throw new Error('privacy-policy.md is empty');
  const apiKey = process.env.AMO_API_KEY || process.env.WEB_EXT_API_KEY;
  const apiSecret = process.env.AMO_API_SECRET || process.env.WEB_EXT_API_SECRET;
  const url = AMO_API_BASE + '/addons/addon/' + encodeURIComponent(AMO_GUID) + '/eula_policy/';
  if (dryRun) {
    const token = createJwt(apiKey || 'dry-run-key', apiSecret || 'dry-run-secret');
    console.log('dry-run: PATCH ' + url);
    console.log('dry-run: privacy policy ' + policy.length + ' characters, JWT segments ' + token.split('.').length + ', no request sent');
    return;
  }
  if (!apiKey || !apiSecret) {
    throw new Error('Set AMO_API_KEY and AMO_API_SECRET (or WEB_EXT_API_KEY / WEB_EXT_API_SECRET) before running');
  }
  const retryDelays = [2000, 5000, 10000, 20000, 30000];
  const retryableStatuses = [404, 409, 429, 500, 502, 503, 504];
  let lastError;
  for (let attempt = 0; attempt <= retryDelays.length; attempt += 1) {
    const token = createJwt(apiKey, apiSecret);
    try {
      const response = await fetch(url, {
        method: 'PATCH',
        headers: {
          Authorization: 'JWT ' + token,
          Accept: 'application/json',
          'Content-Type': 'application/json',
        },
        body: buildPolicyPayload(policy),
        signal: AbortSignal.timeout(30000),
      });
      const text = await response.text();
      if (response.ok) {
        console.log('AMO privacy policy synced (HTTP ' + response.status + ') for ' + AMO_GUID);
        return;
      }
      lastError = new Error('AMO privacy policy sync failed with HTTP ' + response.status + ': ' + text.slice(0, 500));
      if (!retryableStatuses.includes(response.status) || attempt === retryDelays.length) throw lastError;
      console.warn('AMO privacy policy sync retry ' + (attempt + 1) + '/' + retryDelays.length + ' after HTTP ' + response.status);
    } catch (error) {
      if (error === lastError || attempt === retryDelays.length) throw error;
      lastError = error;
      console.warn('AMO privacy policy sync retry ' + (attempt + 1) + '/' + retryDelays.length + ': ' + error.message);
    }
    await sleep(retryDelays[attempt]);
  }
  throw lastError;
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
