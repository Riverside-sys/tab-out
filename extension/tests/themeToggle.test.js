'use strict';

const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const test = require('node:test');
const vm = require('node:vm');

function createElementStub() {
  return {
    attributes: {},
    textContent: '',
    title: '',
    setAttribute(name, value) {
      this.attributes[name] = value;
    },
  };
}

function loadAppWithThemeStorage(initialStorage = {}) {
  const appPath = path.join(__dirname, '..', 'app.js');
  const source = fs.readFileSync(appPath, 'utf8')
    .replace(/\b(?:renderDashboard\(\)|initTheme\(\)\.finally\(renderDashboard\));\s*$/, '');
  const storage = { ...initialStorage };
  const themeToggle = createElementStub();
  const documentElement = { dataset: {} };
  const sandbox = {
    chrome: {
      runtime: { id: 'abc123' },
      storage: {
        local: {
          get: async (key) => ({ [key]: storage[key] }),
          set: async (values) => Object.assign(storage, values),
        },
      },
      tabs: {
        query: async () => [],
        update: async () => {},
        create: async () => {},
      },
      windows: {
        getCurrent: async () => ({ id: 1 }),
        update: async () => {},
      },
    },
    console,
    document: {
      documentElement,
      addEventListener() {},
      getElementById(id) {
        if (id === 'themeToggle') return themeToggle;
        return null;
      },
      querySelectorAll() {
        return [];
      },
    },
    window: {},
    setTimeout() {},
  };

  vm.createContext(sandbox);
  vm.runInContext(`${source}\nthis.__testExports = { initTheme, toggleTheme, applyTheme, getStoredTheme, THEME_LIGHT, THEME_DARK };`, sandbox);
  return { ...sandbox.__testExports, storage, themeToggle, documentElement };
}

test('initTheme defaults to light when no theme is saved', async () => {
  const { initTheme, documentElement, themeToggle } = loadAppWithThemeStorage();

  await initTheme();

  assert.equal(documentElement.dataset.theme, 'light');
  assert.equal(themeToggle.attributes['aria-pressed'], 'false');
  assert.equal(themeToggle.textContent.includes('Dark'), true);
});

test('initTheme applies a saved dark theme', async () => {
  const { initTheme, documentElement, themeToggle } = loadAppWithThemeStorage({ theme: 'dark' });

  await initTheme();

  assert.equal(documentElement.dataset.theme, 'dark');
  assert.equal(themeToggle.attributes['aria-pressed'], 'true');
  assert.equal(themeToggle.textContent.includes('Light'), true);
});

test('toggleTheme switches from light to dark and stores the choice', async () => {
  const { applyTheme, toggleTheme, storage, documentElement } = loadAppWithThemeStorage();

  applyTheme('light');
  await toggleTheme();

  assert.equal(documentElement.dataset.theme, 'dark');
  assert.equal(storage.theme, 'dark');
});

test('toggleTheme switches from dark to light and stores the choice', async () => {
  const { applyTheme, toggleTheme, storage, documentElement } = loadAppWithThemeStorage();

  applyTheme('dark');
  await toggleTheme();

  assert.equal(documentElement.dataset.theme, 'light');
  assert.equal(storage.theme, 'light');
});
