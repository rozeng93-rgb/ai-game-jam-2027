// Packs dist/ into handin/game.zip, the one file we upload to itch.io,
// then reads that ZIP back and fails if it breaks a limit.
const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const yazl = require('yazl');
const yauzl = require('yauzl');

const MiB = 1024 ** 2;
// Official jam limits: https://joinaigamejam.com/#/rules (read January 1, 2027).
const JAM = { zip: 512 * MiB, total: 2048 * MiB, file: 512 * MiB, entries: 10000, expansion: 200 };
// itch.io's own, tighter limits for games played in the browser:
// https://itch.io/docs/creators/html5 (read January 1, 2027). They can raise these if we ask.
const ITCH = { total: 500e6, file: 200e6, files: 1000, pathLength: 240 };

const ARCHIVE_NAMES = /\.(zip|7z|rar|tar|gz|tgz|bz2|xz|zst|cab|jar|iso|img|dmg|vhdx?|vmdk)$/i;
const ARCHIVE_STARTS = ['504b0304', '504b0506', '526172211a07', '377abcaf271c', '1f8b', 'fd377a585a00', '425a68', '28b52ffd', '4d534346'];

const mb = (bytes) => `${(bytes / 1e6).toFixed(1)} MB`;

function looksLikeArchive(name, head) {
  return ARCHIVE_NAMES.test(name)
    || ARCHIVE_STARTS.some((hex) => head.subarray(0, hex.length / 2).toString('hex') === hex)
    || head.subarray(257, 262).toString() === 'ustar'
    || head.subarray(32769, 32774).toString() === 'CD001';
}

// entries: [{ name, size, packed, method, encrypted, link, archive }]
function findProblems(zipSize, entries) {
  const out = [];
  const files = entries.filter((e) => !e.name.endsWith('/'));
  const total = files.reduce((sum, e) => sum + e.size, 0);
  if (!files.some((e) => e.name === 'index.html')) out.push('itch.io: there is no index.html at the top of the ZIP');
  if (zipSize > JAM.zip) out.push(`Jam rules: the ZIP is ${mb(zipSize)}, the limit is ${mb(JAM.zip)}`);
  if (total > JAM.total) out.push(`Jam rules: unpacked it is ${mb(total)}, the limit is ${mb(JAM.total)}`);
  else if (total > ITCH.total) out.push(`itch.io: unpacked it is ${mb(total)}, the limit for browser games is ${mb(ITCH.total)}`);
  if (entries.length > JAM.entries) out.push(`Jam rules: ${entries.length} files and folders, the limit is ${JAM.entries}`);
  else if (files.length > ITCH.files) out.push(`itch.io: ${files.length} files, the limit for browser games is ${ITCH.files}`);
  if (total > zipSize * JAM.expansion) out.push(`Jam rules: the ZIP grows more than ${JAM.expansion} times when unpacked`);
  for (const e of files) {
    if (e.size > JAM.file) out.push(`Jam rules: ${e.name} is ${mb(e.size)}, the limit for one file is ${mb(JAM.file)}`);
    else if (e.size > ITCH.file) out.push(`itch.io: ${e.name} is ${mb(e.size)}, the limit for one file in a browser game is ${mb(ITCH.file)}`);
    if (e.size > e.packed * JAM.expansion) out.push(`Jam rules: ${e.name} grows more than ${JAM.expansion} times when unpacked`);
    if (e.name.length > ITCH.pathLength) out.push(`itch.io: this file path is longer than ${ITCH.pathLength} characters: ${e.name}`);
    if (e.method !== 0 && e.method !== 8) out.push(`Jam rules: ${e.name} uses a compression type other than stored or Deflate`);
    if (e.encrypted) out.push(`Jam rules: ${e.name} has a password`);
    if (e.link) out.push(`Jam rules: ${e.name} is a link to another file`);
    if (e.archive) out.push(`Jam rules: ${e.name} looks like an archive or disk image inside the ZIP`);
  }
  return out;
}

function listFiles(dir, prefix = '') {
  return fs.readdirSync(dir, { withFileTypes: true }).sort((a, b) => (a.name < b.name ? -1 : 1)).flatMap((d) => {
    const name = prefix + d.name;
    if (d.isSymbolicLink()) throw new Error(`Jam rules: ${name} is a link to another file`);
    return d.isDirectory() ? listFiles(path.join(dir, d.name), `${name}/`) : [name];
  });
}

async function pack(dir, zipPath) {
  const zip = new yazl.ZipFile();
  for (const name of listFiles(dir)) {
    const file = path.join(dir, name);
    const { size } = fs.statSync(file);
    // Very repetitive files shrink so much that they break the expansion limit, so store those as they are.
    const store = size > 0 && size <= JAM.file && size > zlib.deflateRawSync(fs.readFileSync(file)).length * (JAM.expansion / 2);
    zip.addFile(file, name, { compress: !store });
  }
  zip.end();
  fs.mkdirSync(path.dirname(zipPath), { recursive: true });
  await new Promise((resolve, reject) => {
    zip.on('error', reject);
    zip.outputStream.pipe(fs.createWriteStream(zipPath)).on('close', resolve).on('error', reject);
  });
}

function read(zipPath) {
  return new Promise((resolve, reject) => {
    yauzl.open(zipPath, { lazyEntries: true }, (err, zip) => {
      if (err) return reject(err);
      const entries = [];
      zip.on('error', reject);
      zip.on('end', () => resolve(entries));
      zip.on('entry', (e) => {
        const entry = {
          name: e.fileName, size: e.uncompressedSize, packed: e.compressedSize, method: e.compressionMethod,
          encrypted: (e.generalPurposeBitFlag & 1) !== 0,
          link: ((e.externalFileAttributes >>> 16) & 0o170000) === 0o120000,
          archive: ARCHIVE_NAMES.test(e.fileName),
        };
        entries.push(entry);
        if (e.fileName.endsWith('/') || entry.encrypted || (entry.method !== 0 && entry.method !== 8)) return zip.readEntry();
        zip.openReadStream(e, (error, stream) => {
          if (error) return reject(error);
          const chunks = [];
          let length = 0;
          stream.on('error', reject);
          stream.on('data', (c) => { if (length < 33000) { chunks.push(c); length += c.length; } });
          stream.on('end', () => {
            entry.archive = looksLikeArchive(entry.name, Buffer.concat(chunks));
            zip.readEntry();
          });
        });
      });
      zip.readEntry();
    });
  });
}

async function check(zipPath) {
  const entries = await read(zipPath);
  const zipSize = fs.statSync(zipPath).size;
  return { entries, zipSize, problems: findProblems(zipSize, entries) };
}

module.exports = { findProblems, pack, check };

if (require.main === module) {
  const root = path.join(__dirname, '..');
  const zipPath = path.join(root, 'handin', 'game.zip');
  (async () => {
    fs.rmSync(path.dirname(zipPath), { recursive: true, force: true });
    await pack(path.join(root, 'dist'), zipPath);
    const { entries, zipSize, problems } = await check(zipPath);
    if (problems.length) throw new Error(problems.join('\n- '));
    console.log(`ZIP check passed: handin/game.zip is ${mb(zipSize)} with ${entries.length} files, inside the jam's and itch.io's limits.`);
  })().catch((e) => {
    console.error(`ZIP check FAILED:\n- ${e.message}`);
    process.exit(1);
  });
}
