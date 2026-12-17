#!/usr/bin/env node
// Rebuild and verify lib/html2canvas.min.js from the official html2canvas 1.4.1 file.
// Usage: node scripts/verify-html2canvas-patch.mjs --upstream <path/to/html2canvas-1.4.1/dist/html2canvas.min.js> [--out <path>]
import { createHash } from 'node:crypto';
import { readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

export const UPSTREAM_SHA256 = 'e87e550794322e574a1fda0c1549a3c70dae5a93d9113417a429016838eab8cb';
export const PATCHED_SHA256 = '208c29c421532e453541e5ff22ccdd28fe14ce6fa89289203a2e8de60f4f49d0';
export const UPSTREAM_SNIPPET = 'return o.open(),o.write(';
export const PATCHED_SNIPPET = 'return (o.wrappedJSObject||o).open(),o.write(';

const vendoredPath = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..', 'lib', 'html2canvas.min.js');
const sha256 = (value) => createHash('sha256').update(value).digest('hex');

function parseArgs(argv) {
  const args = {};
  for (let index = 0; index < argv.length; index += 1) {
    const arg = argv[index];
    if (arg === '--upstream' || arg === '--out') {
      args[arg.slice(2)] = argv[index + 1];
      index += 1;
    } else if (arg === '--help' || arg === '-h') {
      args.help = true;
    } else {
      throw new Error('Unknown argument: ' + arg);
    }
  }
  return args;
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  if (args.help) {
    console.log('Usage: node scripts/verify-html2canvas-patch.mjs --upstream <path/to/html2canvas@1.4.1/dist/html2canvas.min.js> [--out <path>]');
    return;
  }
  if (!args.upstream) throw new Error('--upstream is required; see docs/amo-release.md');
  const upstream = await readFile(args.upstream, 'utf8');
  if (sha256(upstream) !== UPSTREAM_SHA256) {
    throw new Error('Upstream file is not the official html2canvas 1.4.1 dist/html2canvas.min.js (SHA-256 mismatch)');
  }
  const occurrences = upstream.split(UPSTREAM_SNIPPET).length - 1;
  if (occurrences !== 1) throw new Error('Expected exactly one upstream patch location, found ' + occurrences);
  const patched = upstream.replace(UPSTREAM_SNIPPET, PATCHED_SNIPPET);
  if (sha256(patched) !== PATCHED_SHA256) {
    throw new Error('Patched output checksum does not match the documented value');
  }
  if (args.out) {
    await writeFile(args.out, patched);
    console.log('wrote ' + args.out);
  }
  const vendored = await readFile(vendoredPath, 'utf8');
  if (vendored !== patched) throw new Error('lib/html2canvas.min.js does not match the rebuilt patched file');
  console.log('html2canvas 1.4.1 patch verified: one Firefox toIFrame patch; lib/html2canvas.min.js matches');
}

const isMain = process.argv[1] && path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
if (isMain) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
