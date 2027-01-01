// Builds the game into dist/. For now that is a plain copy of game/.
// When we choose an engine, swap this for the engine's own build and keep dist/ as the output.
const fs = require('fs');
const path = require('path');

const root = path.join(__dirname, '..');
fs.rmSync(path.join(root, 'dist'), { recursive: true, force: true });
fs.cpSync(path.join(root, 'game'), path.join(root, 'dist'), { recursive: true });
console.log('Built the game into dist/');
