import test from 'node:test';
import assert from 'node:assert/strict';
import { createHash, createHmac } from 'node:crypto';
import { readFileSync } from 'node:fs';
import { createJwt, buildPolicyPayload, AMO_GUID } from '../scripts/amo-sync-policy.mjs';

const read = (relativePath) => readFileSync(new URL('../' + relativePath, import.meta.url), 'utf8');
const sha256 = (value) => createHash('sha256').update(value).digest('hex');

test('manifest icons exist at their declared PNG sizes', () => {
  const manifest = JSON.parse(read('manifest.json'));
  const expectedSizes = [16, 32, 48, 96, 128];
  for (const group of [manifest.icons, manifest.action.default_icon]) {
    assert.deepEqual(Object.keys(group).map(Number).sort((a, b) => a - b), expectedSizes);
    for (const size of expectedSizes) {
      const file = group[size];
      const buffer = readFileSync(new URL('../' + file, import.meta.url));
      assert.equal(buffer.subarray(0, 8).toString('hex'), '89504e470d0a1a0a', file + ' is not a PNG');
      assert.equal(buffer.readUInt32BE(16), size, file + ' width');
      assert.equal(buffer.readUInt32BE(20), size, file + ' height');
    }
  }
  assert.doesNotMatch(read('README.md'), /icons\/icon128\.png/);
});

test('manifest version is valid SemVer and has release notes', () => {
  const manifest = JSON.parse(read('manifest.json'));
  assert.match(manifest.version, /^(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)$/);
  assert.equal(manifest.version, '1.4.0');
  assert.equal(manifest.browser_specific_settings.gecko.id, 'cf-analytics-next@qingzhixing.dev');
  const notes = read('docs/releases/v1.4.0.md');
  assert.match(notes, /v1\.4\.0/);
  assert.match(notes, /GridStack/);
  assert.match(notes, /保序重力|ordered gravity/i);
  assert.match(notes, /共享边界|shared boundary/i);
  assert.match(notes, /占位快照|ghost/i);
  assert.match(notes, /Firefox e2e|profile smoke|个人主页冒烟/i);
  assert.match(notes, /GitHub Issues/);
  const previousNotes = read('docs/releases/v1.3.4.md');
  assert.match(previousNotes, /v1\.3\.4/);
  const previousCandidateRc7 = read('docs/releases/v' + manifest.version + '-rc.7.md');
  assert.match(previousCandidateRc7, /v1\.4\.0-rc\.7/);
  assert.match(previousCandidateRc7, /prerelease/i);
  assert.match(previousCandidateRc7, /suspendGridCollisions/);
  assert.match(previousCandidateRc7, /restoreGridCollisions/);
  assert.match(previousCandidateRc7, /collideAll/);
  assert.match(previousCandidateRc7, /ghost|占位快照/i);
  assert.match(previousCandidateRc7, /cf-drag-origin/);
  assert.match(previousCandidateRc7, /拖动|drag/i);
  const previousCandidateRc6 = read('docs/releases/v' + manifest.version + '-rc.6.md');
  assert.match(previousCandidateRc6, /v1\.4\.0-rc\.6/);
  assert.match(previousCandidateRc6, /prerelease/i);
  assert.match(previousCandidateRc6, /list/i);
  assert.match(previousCandidateRc6, /空白|gap/i);
  assert.match(previousCandidateRc6, /setGridPackingMode/);
  assert.match(previousCandidateRc6, /handleGridDragStart/);
  assert.match(previousCandidateRc6, /拖动|drag/i);
  const previousCandidateRc5 = read('docs/releases/v' + manifest.version + '-rc.5.md');
  assert.match(previousCandidateRc5, /v1\.4\.0-rc\.5/);
  assert.match(previousCandidateRc5, /分组|group/i);
  assert.match(previousCandidateRc5, /同一共享边界|shared boundary/i);
  assert.match(previousCandidateRc5, /snapSplitWidthOffset|snapSplitHeightOffset/);
  assert.match(previousCandidateRc5, /layoutSplitterGroups/);
  assert.match(previousCandidateRc5, /commitGridLayout\(ids\)/);
  const previousCandidateRc4 = read('docs/releases/v' + manifest.version + '-rc.4.md');
  assert.match(previousCandidateRc4, /v1\.4\.0-rc\.4/);
  assert.match(previousCandidateRc4, /保序重力|ordered gravity/i);
  assert.match(previousCandidateRc4, /越过|阻挡/);
  assert.match(previousCandidateRc4, /settleOrderedNodes/);
  const previousCandidateRc3 = read('docs/releases/v' + manifest.version + '-rc.3.md');
  assert.match(previousCandidateRc3, /v1\.4\.0-rc\.3/);
  assert.match(previousCandidateRc3, /float|不自动补齐/);
  assert.match(previousCandidateRc3, /分隔条|splitter/);
  assert.match(previousCandidateRc3, /互补|同时调整两侧/);
  const previousCandidateRc2 = read('docs/releases/v' + manifest.version + '-rc.2.md');
  assert.match(previousCandidateRc2, /v1\.4\.0-rc\.2/);
  assert.match(previousCandidateRc2, /滚动条|dataZoom/);
  assert.match(previousCandidateRc2, /取消编辑|快照|确认/);
  assert.match(previousCandidateRc2, /全部展开|Show All/);
  const previousCandidate = read('docs/releases/v' + manifest.version + '-rc.1.md');
  assert.match(previousCandidate, /v1\.4\.0-rc\.1/);
  assert.match(previousCandidate, /prerelease/i);
  assert.match(previousCandidate, /GridStack/);
  assert.match(previousCandidate, /bar-zoom/);
  assert.match(previousCandidate, /整行滚动|整数行/);
  assert.match(previousCandidate, /编辑条/);
  assert.match(previousNotes, /IndexedDB|local cache/i);
  assert.match(previousNotes, /pageContent|布局|卡片/i);
  assert.match(previousNotes, /v1\.3\.0/);
  assert.match(previousNotes, /SKIP_AMO_SUBMIT=true/);
  assert.match(previousNotes, /散点图|scatter/i);
  assert.match(previousNotes, /自适应单位|ms\/s|B\/KB\/MiB/);
  assert.match(read('docs/releases/v1.3.0.md'), /v1\.3\.0-rc\.1/);
  assert.match(previousNotes, /v1\.3\.0-rc\.2/);
  assert.match(previousNotes, /v1\.3\.0-rc\.3/);
  assert.match(previousNotes, /v1\.3\.0-rc\.4/);
  assert.match(previousNotes, /等距刻度/);
  assert.match(read('docs/releases/v1.3.2.md'), /等距刻度/);
  assert.match(read('docs/releases/v1.3.1.md'), /v1\.3\.1/);
  assert.match(previousNotes, /学习数据导出|Study Data Export/);
  assert.match(previousNotes, /SKIP_AMO_SUBMIT=true/);
  assert.match(previousNotes, /正式 GitHub Release/);
  const previous = read('docs/releases/v1.2.0.md');
  assert.match(previous, /v1\.2\.0-rc\.1/);
  assert.match(previous, /v1\.2\.0-rc\.2/);
  assert.match(previous, /v1\.2\.0-rc\.3/);
  assert.match(previous, /v1\.2\.0-rc\.4/);
  assert.match(read('docs/releases/v1.1.0-rc.1.md'), /预发布|prerelease/i);
  const rc1 = read('docs/releases/v1.2.0-rc.1.md');
  assert.match(rc1, /预发布|prerelease/i);
  assert.match(rc1, /v1\.2\.0-rc\.1/);
  const rc2Next = read('docs/releases/v1.2.0-rc.2.md');
  assert.match(rc2Next, /预发布|prerelease/i);
  assert.match(rc2Next, /v1\.2\.0-rc\.2/);
  const rc3Next = read('docs/releases/v1.2.0-rc.3.md');
  assert.match(rc3Next, /预发布|prerelease/i);
  assert.match(rc3Next, /v1\.2\.0-rc\.3/);
  const rc4Next = read('docs/releases/v1.2.0-rc.4.md');
  assert.match(rc4Next, /预发布|prerelease/i);
  assert.match(rc4Next, /v1\.2\.0-rc\.4/);
  const rc5Next = read('docs/releases/v1.3.0-rc.1.md');
  assert.match(rc5Next, /预发布|prerelease/i);
  assert.match(rc5Next, /v1\.3\.0-rc\.1/);
  const rc6Next = read('docs/releases/v1.3.0-rc.2.md');
  assert.match(rc6Next, /预发布|prerelease/i);
  assert.match(rc6Next, /v1\.3\.0-rc\.2/);
  const rc7Next = read('docs/releases/v1.3.0-rc.3.md');
  assert.match(rc7Next, /预发布|prerelease/i);
  assert.match(rc7Next, /v1\.3\.0-rc\.3/);
  const rc8Next = read('docs/releases/v1.3.0-rc.4.md');
  assert.match(rc8Next, /预发布|prerelease/i);
  assert.match(rc8Next, /v1\.3\.0-rc\.4/);
  const rc2 = read('docs/releases/v1.1.0-rc.2.md');
  assert.match(rc2, /预发布|prerelease/i);
  assert.match(rc2, /v1\.1\.0-rc\.2/);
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
  for (const locale of ['en-US', 'zh-CN']) {
    assert.match(metadata.version.release_notes[locale], /Codeforces Analytics Next/);
    assert.match(metadata.version.release_notes[locale], /1\.4\.0/);
    assert.match(metadata.version.release_notes[locale], /GridStack|布局/i);
  }
  const notes = metadata.version.approval_notes;
  assert.ok(notes.length <= 3000, `approval_notes is ${notes.length} chars; AMO allows at most 3000`);
  assert.match(notes, /echarts@5\.4\.2/);
  assert.match(notes, /3d16c3a22fffe270406aaeec21fc72453dda9f0eed56e6b35080321e49356393/);
  assert.match(notes, /html2canvas\/releases\/download\/v1\.4\.1\/html2canvas\.min\.js/);
  assert.match(notes, /e87e550794322e574a1fda0c1549a3c70dae5a93d9113417a429016838eab8cb/);
  assert.match(notes, /208c29c421532e453541e5ff22ccdd28fe14ce6fa89289203a2e8de60f4f49d0/);
  assert.match(notes, /verify-html2canvas-patch\.mjs/);
  assert.match(notes, /cf_analytics_settings/);
  assert.match(notes, /not executed at runtime/);
  assert.match(notes, /cf-analytics-next-1\.4\.0-source\.zip/);
  assert.match(notes, /cf-analytics-next-cache/);
  assert.match(notes, /233 unit tests/);
  assert.match(notes, /Firefox/);
});

test('privacy policy matches actual permissions, storage, and contact', () => {
  const policy = read('privacy-policy.md');
  assert.match(policy, /does not collect, store, or transmit any personal information/);
  assert.match(policy, /https:\/\/codeforces\.com\/api\/user\.status/);
  assert.match(policy, /cf_analytics_settings/);
  assert.match(policy, /IndexedDB/);
  assert.match(policy, /cf-analytics-next-cache/);
  assert.match(policy, /qzsqqmail@qq\.com/);
  assert.match(policy, /https:\/\/github\.com\/qingzhixing\/cf-analytics-next\/issues/);
  assert.doesNotMatch(policy, /requires host permissions/);
  assert.doesNotMatch(policy, /via GitHub or email/);
});

test('CI workflow runs unit tests and the offline gallery e2e on every push', () => {
  const workflow = read('.github/workflows/tests.yml');
  assert.match(workflow, /branches:\s*\n\s*- main/);
  assert.match(workflow, /pull_request:/);
  assert.match(workflow, /permissions:\s*\n\s+contents: read/);
  assert.match(workflow, /node --test tests\/\*\.test\.mjs/);
  assert.match(workflow, /node scripts\/e2e-gallery\.mjs/);
  assert.match(workflow, /E2E_CHROME_ARGS: '--no-sandbox'/);
  assert.match(workflow, /node --check "\$file"/);
  assert.match(workflow, /browser-actions\/setup-chrome@v2/);
  assert.match(workflow, /chrome-version: stable/);
  assert.match(workflow, /browser-actions\/setup-firefox@v1/);
  assert.match(workflow, /firefox-version: latest/);
  assert.match(workflow, /node scripts\/e2e-firefox\.mjs/);
  assert.match(workflow, /node scripts\/e2e-profile\.mjs --json/);
  assert.match(workflow, /FIREFOX_PATH: \$\{\{ steps\.setup-firefox\.outputs\.firefox-path \}\}/);
  assert.match(workflow, /CHROME_PATH: \$\{\{ steps\.setup-chrome\.outputs\.chrome-path \}\}/);
  assert.match(workflow, /PROFILE_SMOKE_SCREENSHOT: artifacts\/profile-smoke\.png/);
  const gallery = read('scripts/e2e-gallery.mjs');
  assert.match(gallery, /process\.env\.E2E_CHROME_ARGS/);
  assert.match(gallery, /process\.env\.CHROME_PATH/);
});

test('release workflow validates version, submits stable releases to AMO unless skipped, and publishes assets', () => {
  const workflow = read('.github/workflows/release.yml');
  assert.match(workflow, /tags:\s*\n\s*- 'v\*'/);
  assert.match(workflow, /secrets\.AMO_API_KEY/);
  assert.match(workflow, /secrets\.AMO_API_SECRET/);
  assert.match(workflow, /node --test tests\/\*\.test\.mjs/);
  assert.match(workflow, /node scripts\/e2e-gallery\.mjs/, 'release build must run the offline gallery e2e before publishing');
  assert.match(workflow, /browser-actions\/setup-chrome@v2/, 'release build must use Chrome for Testing that loads unpacked extensions');
  assert.match(workflow, /browser-actions\/setup-firefox@v1/);
  assert.match(workflow, /node scripts\/e2e-firefox\.mjs/);
  assert.match(workflow, /node scripts\/e2e-profile\.mjs --json/);
  assert.match(workflow, /cp -R manifest\.json content\.js popup\.html popup\.js src lib icons _locales dist\/extension\//);
  assert.match(workflow, /web-ext@10\.10\.0 lint --source-dir dist\/extension/);
  assert.match(workflow, /web-ext@10\.10\.0 sign/);
  assert.match(workflow, /--channel listed/);
  assert.match(workflow, /--amo-metadata amo\/metadata\.json/);
  assert.match(workflow, /--upload-source-code/);
  assert.match(workflow, /--approval-timeout 0/);
  assert.match(workflow, /actions\/upload-artifact@v4/);
  assert.match(workflow, /actions\/download-artifact@v4/);
  assert.match(workflow, /submit-amo:\s*\n\s+needs: build\s*\n\s+if: needs\.build\.outputs\.is_rc != 'true' && vars\.SKIP_AMO_SUBMIT != 'true'/);
  assert.match(workflow, /publish:\s*\n\s+needs: \[build, submit-amo\]/);
  assert.match(workflow, /needs\.build\.outputs\.is_rc == 'true' \|\| needs\.submit-amo\.result == 'success' \|\| \(needs\.build\.outputs\.is_rc != 'true' && vars\.SKIP_AMO_SUBMIT == 'true'\)/);
  assert.match(workflow, /AMO submission and privacy policy sync are skipped because repository variable SKIP_AMO_SUBMIT=true/);
  assert.match(workflow, /AMO submission and privacy policy sync were skipped because repository variable SKIP_AMO_SUBMIT=true/);
  assert.match(workflow, /Publish privacy policy text on AMO\s*\n\s+if: needs\.build\.outputs\.is_rc != 'true' && vars\.SKIP_AMO_SUBMIT != 'true'/);
  assert.match(workflow, /node scripts\/amo-sync-policy\.mjs/);
  assert.match(workflow, /gh release create/);
  assert.match(workflow, /docs\/releases\/\$\{TAG\}\.md/);
  assert.match(workflow, /cf-analytics-next-\$\{RELEASE_VERSION\}-source\.zip/);
  assert.match(workflow, /cf-analytics-next-\$\{RELEASE_VERSION\}\.zip/);
  assert.match(workflow, /GITHUB_REF_NAME/);
});

test('release candidates publish a GitHub prerelease without store uploads', () => {
  const workflow = read('.github/workflows/release.yml');
  assert.match(workflow, /v\$\{VERSION\}-rc\./);
  assert.match(workflow, /IS_RC=true/);
  const buildSection = workflow.slice(workflow.indexOf('  build:'), workflow.indexOf('  submit-amo:'));
  assert.doesNotMatch(buildSection, /AMO_API_KEY|AMO_API_SECRET|secrets\.AMO|web-ext@.*sign/);
  assert.match(workflow, /if: needs\.build\.outputs\.is_rc != 'true'/);
  assert.match(workflow, /needs\.build\.outputs\.is_rc == 'true' \|\| needs\.submit-amo\.result == 'success' \|\| \(needs\.build\.outputs\.is_rc != 'true' && vars\.SKIP_AMO_SUBMIT == 'true'\)/);
  assert.match(workflow, /EXTRA_ARGS\+=\(--prerelease\)/);
  assert.match(workflow, /"\$\{EXTRA_ARGS\[@\]\}"/);
  const policyIndex = workflow.indexOf('Publish privacy policy text on AMO');
  const policyWindow = workflow.slice(policyIndex, policyIndex + 250);
  assert.match(policyWindow, /if: needs\.build\.outputs\.is_rc != 'true' && vars\.SKIP_AMO_SUBMIT != 'true'/);
  assert.match(workflow, /AMO submission and privacy policy sync were skipped/);
});

test('Edge upload workflow is manual-only, stable-tag guarded, and switch-protected', () => {
  const workflow = read('.github/workflows/edge-upload.yml');
  assert.match(workflow, /workflow_dispatch:/);
  assert.doesNotMatch(workflow, /on:\s*\n\s+push:/);
  assert.match(workflow, /default: true/);
  assert.ok(workflow.includes("^v[0-9]+\\.[0-9]+\\.[0-9]+$"), "workflow must reject non-stable tags");
  assert.match(workflow, /secrets\.EDGE_API_KEY/);
  assert.match(workflow, /secrets\.EDGE_CLIENT_ID/);
  assert.match(workflow, /secrets\.EDGE_PRODUCT_ID/);
  assert.match(workflow, /vars\.EDGE_UPLOAD/);
  assert.match(workflow, /cf-analytics-next-\$version\.zip/);
  assert.match(workflow, /manifest\.json/);
  const script = read('.github/scripts/edge-upload.mjs');
  assert.match(script, /trim\(\) === "on"/);
  assert.match(script, /--publish-only/);
  assert.match(script, /--dry-run/);
  assert.match(script, /probeCredentials/);
  assert.match(script, /api\.addons\.microsoftedge\.microsoft\.com/);
});

test('AMO submit workflow is manual-only and submits published stable release assets', () => {
  const workflow = read('.github/workflows/amo-submit.yml');
  assert.match(workflow, /workflow_dispatch:/);
  assert.doesNotMatch(workflow, /on:\s*\n\s+push:/);
  assert.ok(workflow.includes("^v[0-9]+\\.[0-9]+\\.[0-9]+$"), "workflow must reject non-stable tags");
  assert.match(workflow, /secrets\.AMO_API_KEY/);
  assert.match(workflow, /secrets\.AMO_API_SECRET/);
  assert.match(workflow, /gh release download/);
  assert.match(workflow, /cf-analytics-next-\$\{VERSION\}\.zip/);
  assert.match(workflow, /cf-analytics-next-\$\{VERSION\}-source\.zip/);
  assert.match(workflow, /web-ext@10\.10\.0 sign/);
  assert.match(workflow, /--channel listed/);
  assert.match(workflow, /--amo-metadata amo\/metadata\.json/);
  assert.match(workflow, /--upload-source-code/);
  assert.match(workflow, /--approval-timeout 0/);
  assert.match(workflow, /node scripts\/amo-sync-policy\.mjs/);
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

test('branding is renamed across runtime files and export filenames', () => {
  const manifest = JSON.parse(read('manifest.json'));
  // Chrome Web Store and Edge Add-ons reject a package whose resolved short_name exceeds 12 characters.
  assert.equal(manifest.short_name, '__MSG_shortName__');
  for (const file of ['_locales/en/messages.json', '_locales/zh_CN/messages.json']) {
    const shortName = JSON.parse(read(file)).shortName.message;
    assert.ok(shortName.length <= 12, `${file} shortName exceeds the 12-character store limit`);
    assert.equal(shortName, 'CF Analytics');
  }
  const locales = ['_locales/en/messages.json', '_locales/zh_CN/messages.json'].map((file) => JSON.parse(read(file)));
  for (const locale of locales) {
    assert.equal(locale.appName.message, 'Codeforces Analytics Next');
    assert.equal(locale.popupTitle.message, 'Codeforces Analytics Next');
    assert.equal(locale.btnViewDemo, undefined);
  }
  const popup = read('popup.html');
  assert.match(popup, /<title>Codeforces Analytics Next<\/title>/);
  assert.doesNotMatch(popup, /btnViewDemo/);
  assert.doesNotMatch(popup, /codeforces\.com\/profile\/tongwentao/);
  const content = read('content.js');
  const i18nSource = read('src/i18n.js');
  assert.match(read('src/export-stage.js'), /ctx\.downloadBlob\(blob, 'Codeforces_Analytics_Next_' \+ \(ctx\.getHandle\(\) \|\| 'profile'\) \+ '\.png'\);/);
  assert.match(i18nSource, /loadingFetch: 'Fetching submissions\.\.\.'/);
  assert.match(i18nSource, /loadingFetch: '正在获取提交数据\.\.\.'/);
  assert.match(i18nSource, /titleText: 'Codeforces Analytics Next'/);
  assert.match(i18nSource, /loadingProcess: 'Processing data\.\.\.'/);
  assert.match(i18nSource, /pointsHint: /);
  assert.match(i18nSource, /streakHint: /);
  assert.match(content, /id="cf-progress-row"/);
  assert.match(content, /data-cf-placeholder/);
  assert.match(content, /globalThis\.CFCache/);
  assert.doesNotMatch(content, /cf-loading-mask/);
  assert.doesNotMatch(content, />Codeforces Analytics Next<\/h3>/);
  assert.match(read('src/settings.js'), /cf_analytics_settings/);
  assert.match(popup, /id="popup-language"/);
  assert.match(popup, /id="popup-theme"/);
  assert.doesNotMatch(popup, /popup-widget-list|popup-widget-library|popup-reset|src="src\/chart-catalog\.js"/);
  assert.match(popup, /src="src\/settings\.js"/);
  assert.match(i18nSource, /popupTitle: 'Codeforces Analytics Next'/);
  assert.match(i18nSource, /btnGoToCF: 'Go to Codeforces'/);
  assert.match(i18nSource, /btnGoToCF: '前往 Codeforces'/);
  assert.equal(AMO_GUID, 'cf-analytics-next@qingzhixing.dev');
  const policy = read('privacy-policy.md');
  assert.match(policy, /^# Privacy Policy for Codeforces Analytics Next/m);
  assert.match(policy, /Codeforces Analytics Next does not collect/);
  const currentFiles = [
    'manifest.json', '_locales/en/messages.json', '_locales/zh_CN/messages.json', 'popup.html',
    'content.js', 'popup.js', 'src/analytics.js', 'src/cache.js', 'src/settings.js', 'src/periods.js', 'src/mle.js', 'src/contest.js', 'src/chart-catalog.js', 'src/theme.js', 'src/download.js',
    'src/i18n.js', 'src/format.js', 'src/chart-axis.js', 'src/growth-rating-series.js', 'src/chart-entries.js', 'src/widget-previews.js', 'src/data-export.js', 'src/settings-modal.js', 'src/data-export-modal.js', 'src/library-modal.js', 'src/chart-lifecycle.js',
    'src/export-stage.js', 'src/layout-grid.js', 'src/layout-editor.js', 'src/bar-zoom.js',
    'scripts/amo-sync-policy.mjs', 'scripts/e2e-firefox.mjs', 'scripts/e2e-profile.mjs', 'SUPPORT.md', 'privacy-policy.md',
  ];
  for (const file of currentFiles) {
    assert.doesNotMatch(
      read(file),
      /Pro Max|cf-analytics-pro-max|CF_Stats_|btnViewDemo|codeforces\.com\/profile\/tongwentao/i,
      file,
    );
  }
});

test('feedback channel is documented with issue forms and support guidance', () => {
  const readme = read('README.md');
  assert.match(readme, /SUPPORT\.md/);
  assert.match(readme, /github\.com\/qingzhixing\/cf-analytics-next\/issues/);
  const support = read('SUPPORT.md');
  assert.match(support, /github\.com\/qingzhixing\/cf-analytics-next\/issues/);
  assert.match(support, /bug_report\.yml/);
  assert.match(support, /feature_request\.yml/);
  assert.match(support, /Report a vulnerability/);
  assert.doesNotMatch(support, /password is required/i);
  const bug = read('.github/ISSUE_TEMPLATE/bug_report.yml');
  assert.match(bug, /name: Bug report/);
  assert.match(bug, /labels:\s*\n\s+- bug/);
  assert.match(bug, /id: browser/);
  assert.match(bug, /id: steps/);
  const feature = read('.github/ISSUE_TEMPLATE/feature_request.yml');
  assert.match(feature, /name: Feature request/);
  assert.match(feature, /labels:\s*\n\s+- enhancement/);
  const config = read('.github/ISSUE_TEMPLATE/config.yml');
  assert.match(config, /SUPPORT\.md/);
});

test('fork attribution and multi-store release materials are documented', () => {
  const readme = read('README.md');
  assert.match(readme, /^# Codeforces Analytics Next/m);
  assert.match(readme, /independent fork of/i);
  assert.match(readme, /tongwentao\/codeforces-analytics-extension/);
  assert.match(readme, /qingzhixing/);
  assert.doesNotMatch(readme, /chromewebstore\.google\.com\/detail\//);
  const license = read('LICENSE');
  assert.match(license, /Copyright \(c\) 2026 Wentao Tong/);
  assert.match(license, /Copyright \(c\) 2026 qingzhixing/);
  const metadata = JSON.parse(read('amo/metadata.json'));
  assert.equal(metadata.name['en-US'], 'Codeforces Analytics Next');
  assert.equal(metadata.name['zh-CN'], 'Codeforces Analytics Next');
  for (const locale of ['en-US', 'zh-CN']) {
    assert.match(metadata.description[locale], /independent fork|独立 fork/i);
    assert.match(metadata.description[locale], /Codeforces Analytics Next/);
    assert.match(metadata.version.release_notes[locale], /Codeforces Analytics Next/);
  }
  assert.match(metadata.version.approval_notes, /Fork and attribution/);
  assert.match(metadata.version.approval_notes, /tongwentao\/codeforces-analytics-extension/);
  const notes = read('docs/releases/v1.0.0.md');
  assert.match(notes, /Codeforces Analytics Next/);
  assert.match(notes, /fork/);
  const guide = read('docs/chrome-edge-release.md');
  assert.match(guide, /Chrome Web Store/);
  assert.match(guide, /Microsoft Edge Add-ons/);
  assert.match(guide, /Partner Center/);
  assert.match(guide, /首次/);
  const amoGuide = read('docs/amo-release.md');
  assert.match(amoGuide, /cf-analytics-next@qingzhixing\.dev/);
  assert.match(amoGuide, /chrome-edge-release\.md/);
});
