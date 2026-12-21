'use strict';

const { spawnSync } = require('child_process');
const path = require('path');

const eslintBin = path.join(__dirname, '..', 'node_modules', 'eslint', 'bin', 'eslint.js');
const extraArgs = process.argv.slice(2);
const defaultArgs = ['src', '--ext', 'ts,tsx', '--report-unused-disable-directives'];

const args = extraArgs.length > 0 ? extraArgs : defaultArgs;

const result = spawnSync(process.execPath, [eslintBin, ...args], {
  stdio: 'inherit',
  env: {
    ...process.env,
    ESLINT_USE_FLAT_CONFIG: 'false',
  },
});

if (result.error) {
  console.error(result.error);
  process.exit(1);
}

process.exit(result.status ?? 1);
