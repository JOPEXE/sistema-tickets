// Proyecto ESM: se ejecuta con `node --experimental-vm-modules` (ver scripts de package.json) y sin transformaciones.
export default {
  testEnvironment: 'node',
  transform: {},
  roots: ['<rootDir>/tests'],
  testMatch: ['**/*.test.js'],
  globalSetup: '<rootDir>/tests/support/globalSetup.js',
  globalTeardown: '<rootDir>/tests/support/globalTeardown.js',
  setupFiles: ['<rootDir>/tests/support/env.js'],
};
