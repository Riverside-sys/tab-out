'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function loadAppWithChrome(chrome) {
  const appPath = path.join(__dirname, '..', 'app.js');
  const source = fs.readFileSync(appPath, 'utf8')
    .replace(/\b(?:renderDashboard\(\)|initTheme\(\)\.finally\(renderDashboard\));\s*$/, '');
  const sandbox = {
    chrome,
    console,
    document: {
      addEventListener() {},
      getElementById() {
        return { textContent: '', classList: { add() {}, remove() {} } };
      },
      querySelectorAll() {
        return [];
      },
    },
    window: {},
    setTimeout() {},
  };

  vm.createContext(sandbox);
  vm.runInContext(`${source}\nthis.__testExports = { openChromeNewTab, CHROME_NEW_TAB_URL, getExtensionDetailsUrl };`, sandbox);
  return sandbox.__testExports;
}

test('openChromeNewTab navigates the active tab to the built-in Chrome new tab page', async () => {
  const updates = [];
  const chrome = {
    runtime: { id: 'abc123' },
    tabs: {
      query: async () => [{ id: 7, active: true, currentWindow: true }],
      update: async (tabId, updateInfo) => {
        updates.push({ tabId, updateInfo });
      },
      create: async () => {
        throw new Error('fallback should not open');
      },
    },
  };

  const { openChromeNewTab, CHROME_NEW_TAB_URL } = loadAppWithChrome(chrome);

  await openChromeNewTab();

  assert.equal(updates.length, 1);
  assert.equal(updates[0].tabId, 7);
  assert.equal(updates[0].updateInfo.url, CHROME_NEW_TAB_URL);
});

test('openChromeNewTab opens extension details when Chrome blocks direct navigation', async () => {
  const created = [];
  const toasts = [];
  const chrome = {
    runtime: { id: 'abc123' },
    tabs: {
      query: async () => [{ id: 7, active: true, currentWindow: true }],
      update: async () => {
        throw new Error('Cannot navigate to a chrome:// URL');
      },
      create: async (createInfo) => {
        created.push(createInfo);
      },
    },
  };

  const { openChromeNewTab, getExtensionDetailsUrl } = loadAppWithChrome(chrome);

  await openChromeNewTab((message) => toasts.push(message));

  assert.equal(created.length, 1);
  assert.equal(created[0].url, getExtensionDetailsUrl());
  assert.equal(created[0].active, true);
  assert.deepEqual(toasts, ['Chrome blocked the direct switch. Opening extension settings.']);
});

test('openChromeNewTab opens extension details when the override keeps Tab Out active', async () => {
  const created = [];
  const toasts = [];
  const chrome = {
    runtime: { id: 'abc123' },
    tabs: {
      query: async () => [{ id: 7, active: true, currentWindow: true }],
      update: async () => ({ url: 'chrome-extension://abc123/index.html' }),
      create: async (createInfo) => {
        created.push(createInfo);
      },
    },
  };

  const { openChromeNewTab, getExtensionDetailsUrl } = loadAppWithChrome(chrome);

  await openChromeNewTab((message) => toasts.push(message));

  assert.equal(created.length, 1);
  assert.equal(created[0].url, getExtensionDetailsUrl());
  assert.equal(created[0].active, true);
  assert.deepEqual(toasts, ['Chrome blocked the direct switch. Opening extension settings.']);
});
