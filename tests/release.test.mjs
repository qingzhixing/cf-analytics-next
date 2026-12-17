import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createJwt, buildPolicyPayload } from '../scripts/amo-sync-policy.mjs';

const read = (relativePath) => readFileSync(new URL('../' + relativePath, import.meta.url), 'utf8');
const sha256 = (value) => createHash('sha256').update(value).digest('hex');

test('manifest version is valid SemVer and has release notes', () => {
  const manifest = JSON.parse(read('manifest.json'));
  assert.match(manifest.version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
  assert.equal(manifest.browser_specific_settings.gecko.id, 'cf-analytics-pro-max@qingzhixing.dev');
  const notes = read('docs/releases/v' + manifest.version + '.md');
  assert.match(notes, new RegExp('v' + manifest.version.replace(/\./g, '\\.')));
});

test('AMO metadata has listing fields and complete reviewer notes', () => {
  const metadata = JSON.parse(read('amo/metadata.json'));
  assert.ok(metadata.name['en-US']);
  assert.ok(metadata.name['zh-CN']);
  assert.ok(metadata.summary['en-US']);
  assert.ok(metadata.summary['zh-CN']);
  assert.ok(metadata.description['en-US']);
  assert.ok(metadata.description['zh-CN']);
  assert.deepEqual(metadata.categories, { firefox: ['other'] });
  assert.equal(metadata.default_locale, 'en-US');
  assert.equal(metadata.support_email['en-US'], 'qzsqqmail@qq.com');
  assert.equal(metadata.version.license, 'MIT');
  assert.ok(metadata.version.release_notes['en-US']);
  assert.ok(metadata.version.release_notes['zh-CN']);
  const notes = metadata.version.approval_notes;
  assert.match(notes, /echarts@5\.4\.2/);
  assert.match(notes, /3d16c3a22fffe270406aaeec21fc72453dda9f0eed56e6b35080321e49356393/);
  assert.match(notes, /html2canvas\/releases\/download\/v1\.4\.1\/html2canvas\.min\.js/);
  assert.match(notes, /e87e550794322e574a1fda0c1549a3c70dae5a93d9113417a429016838eab8cb/);
  assert.match(notes, /208c29c421532e453541e5ff22ccdd28fe14ce6fa89289203a2e8de60f4f49d0/);
  assert.match(notes, /verify-html2canvas-patch\.mjs/);
  assert.match(notes, /cf_analytics_settings/);
  assert.match(notes, /not executed at runtime/);
});

test('privacy policy matches actual permissions, storage, and contact', () => {
  const policy = read('privacy-policy.md');
  assert.match(policy, /does not collect, store, or transmit any personal information/);
  assert.match(policy, /https:\/\/codeforces\.com\/api\/user\.status/);
  assert.match(policy, /cf_analytics_settings/);
  assert.match(policy, /qzsqqmail@qq\.com/);
  assert.match(policy, /https:\/\/github\.com\/qingzhixing\/cf-analytics-next\/issues/);
  assert.doesNotMatch(policy, /requires host permissions/);
  assert.doesNotMatch(policy, /via GitHub or email/);
});

test('release workflow validates version, submits to AMO, syncs policy, and publishes assets', () => {
  const workflow = read('.github/workflows/release.yml');
  assert.match(workflow, /tags:\s*\n\s*- 'v\*'/);
  assert.match(workflow, /secrets\.AMO_API_KEY/);
  assert.match(workflow, /secrets\.AMO_API_SECRET/);
  assert.match(workflow, /node --test tests\/\*\.test\.mjs/);
  assert.match(workflow, /cp -R manifest\.json content\.js popup\.html popup\.js src lib icons _locales dist\/extension\//);
  assert.match(workflow, /web-ext@10\.10\.0 lint --source-dir dist\/extension/);
  assert.match(workflow, /web-ext@10\.10\.0 sign/);
  assert.match(workflow, /--channel listed/);
  assert.match(workflow, /--amo-metadata amo\/metadata\.json/);
  assert.match(workflow, /--upload-source-code/);
  assert.match(workflow, /--approval-timeout 0/);
  assert.match(workflow, /actions\/upload-artifact@v4/);
  assert.match(workflow, /actions\/download-artifact@v4/);
  assert.match(workflow, /publish:\s*\n\s+needs: build-and-submit/);
  assert.match(workflow, /node scripts\/amo-sync-policy\.mjs/);
  assert.match(workflow, /gh release create/);
  assert.match(workflow, /docs\/releases\/\$\{TAG\}\.md/);
  assert.match(workflow, /cf-analytics-next-\$\{VERSION\}-source\.zip/);
  assert.match(workflow, /GITHUB_REF_NAME/);
});

test('AMO policy sync creates a signed HS256 JWT and locale payload', () => {
  const jwt = createJwt('api-key-id', 'api-secret', 1700000000);
  const parts = jwt.split('.');
  assert.equal(parts.length, 3);
  const header = JSON.parse(Buffer.from(parts[0], 'base64url').toString('utf8'));
  const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
  assert.deepEqual(header, { alg: 'HS256', typ: 'JWT' });
  assert.equal(payload.iss, 'api-key-id');
  assert.equal(payload.iat, 1700000000);
  assert.equal(payload.exp, 1700000270);
  assert.match(payload.jti, /^[0-9a-f-]{36}$/);
  const signature = createHmac('sha256', 'api-secret').update(parts[0] + '.' + parts[1]).digest('base64url');
  assert.equal(parts[2], signature);
  assert.deepEqual(JSON.parse(buildPolicyPayload('policy text')), { privacy_policy: { 'en-US': 'policy text' } });
});

test('vendored libraries match documented versions and checksums', () => {
  const echarts = read('lib/echarts.min.js');
  assert.match(echarts, /t\.version="5\.4\.2"/);
  assert.doesNotMatch(echarts, /t\.version="5\.4\.3"/);
  assert.equal(sha256(echarts), '3d16c3a22fffe270406aaeec21fc72453dda9f0eed56e6b35080321e49356393');
  const html2canvas = read('lib/html2canvas.min.js');
  assert.equal(sha256(html2canvas), '208c29c421532e453541e5ff22ccdd28fe14ce6fa89289203a2e8de60f4f49d0');
  assert.equal(html2canvas.split('(o.wrappedJSObject||o).open()').length - 1, 1);
  const metadata = JSON.parse(read('amo/metadata.json'));
  assert.match(metadata.version.approval_notes, /Apache ECharts 5\.4\.2/);
  assert.doesNotMatch(metadata.version.approval_notes, /ECharts 5\.4\.3/);
  assert.match(metadata.version.approval_notes, /bundles zrender 5\.4\.3/);
  assert.match(metadata.version.approval_notes, /public echarts\.version is 5\.4\.2/);
});

test('html2canvas readable patch matches the verifier constants', () => {
  const patch = read('docs/vendor/html2canvas-1.4.1-firefox.patch');
  assert.match(patch, /-\s+documentClone\.open\(\);/);
  assert.match(patch, /\+\s+\(documentClone\.wrappedJSObject \|\| documentClone\)\.open\(\);/);
  const verifier = read('scripts/verify-html2canvas-patch.mjs');
  assert.match(verifier, /return o\.open\(\),o\.write\(/);
  assert.match(verifier, /return \(o\.wrappedJSObject\|\|o\)\.open\(\),o\.write\(/);
});
