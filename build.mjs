import { build } from 'esbuild';
import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const require = createRequire(import.meta.url);
const text = f => readFileSync(f, 'utf8');
const uri = (path, mime) => 'data:' + mime + ';base64,' + readFileSync(path).toString('base64');
const { outputFiles } = await build({
  entryPoints: ['src/main.js'], bundle: true, format: 'iife', minify: true, write: false,
});
let fonts = '';
let licenses = text(join(dirname(require.resolve('three')), '../LICENSE'));
for (const font of ['inter', 'orbitron']) {
  const dir = dirname(require.resolve('@fontsource-variable/' + font + '/package.json'));
  licenses += '\n' + text(join(dir, 'LICENSE'));
  const data = uri(join(dir, 'files/' + font + '-latin-wght-normal.woff2'), 'font/woff2');
  fonts += '@font-face{font-family:' + font + ';font-weight:100 900;src:url(' + data + ') format("woff2")}\n';
}
writeFileSync('styles/fonts.css', fonts);
writeFileSync('THIRD-PARTY.txt', licenses);

function audioFiles(folder) {
  const files = {};
  const base = './assets/' + folder + '/';
  for (const file of readdirSync(base).filter(name => name.endsWith('.wav'))) {
    files[base + file] = uri(base + file, 'audio/wav');
  }
  return files;
}
const game = outputFiles[0].text;
const sfx = audioFiles('sfx');
const embed = files => 'window.capsuleAudio=' + JSON.stringify(files) + ';\n';
// Local file pages cannot fetch adjacent WAVs with fetch(). Music streams
// through HTMLAudioElement, so only the effects need embedding in game.js.
writeFileSync('game.js', '/* Licenses in THIRD-PARTY.txt */\n' + embed(sfx) + game);

// Also produce a portable HTML file with no external resources.
const js = embed({ ...sfx, ...audioFiles('music') }) + game.replace(/<\/script/gi, '<\\/script');
const html = text('index.html')
  .replace(/<link rel="stylesheet" href="\.\/(styles\/[^"]+)">/g, (_, file) => '<style>' + text(file) + '</style>')
  .replace('./assets/images/logo.PNG', uri('assets/images/logo.PNG', 'image/png'))
  .replace(/<script src="\.\/game.js"[^>]*><\/script>/, () =>
    '<!--\n' + licenses + '\n-->\n<script>' + js + '<\/script>');
mkdirSync('dist', { recursive: true });
writeFileSync('dist/Capsule Havoc.html', html);
