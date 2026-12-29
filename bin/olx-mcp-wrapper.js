#!/usr/bin/env node

import { spawn } from 'child_process';
import { dirname, resolve } from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = dirname(__filename);
const serverPath = resolve(__dirname, '../dist/index.js');

// No browser installation needed - handled by postinstall script

// Spawn the actual server process
const child = spawn('node', [serverPath, ...process.argv.slice(2)], {
  stdio: 'inherit',
  detached: false
});

// Forward signals to child process
process.on('SIGINT', () => {
  child.kill('SIGINT');
});

process.on('SIGTERM', () => {
  child.kill('SIGTERM');
});

// Exit with same code as child
child.on('exit', (code) => {
  process.exit(code ?? 1);
});
