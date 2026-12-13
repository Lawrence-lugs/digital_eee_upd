// Run from the project root. Quarto uses the generated SVGs directly.
// npm install --prefix .quarto/wavedrom-vcc --ignore-scripts wavedrom@3.11.1
// node pages/verilogCrashCourse/waveforms/build.cjs
const fs = require('node:fs');
const path = require('node:path');
const {createRequire} = require('node:module');
const load = createRequire(path.resolve(__dirname, '../../../.quarto/wavedrom-vcc/package.json'));
const WaveDrom = load('wavedrom');
const skins = {...WaveDrom.waveSkin, ...load('wavedrom/skins/narrow.js')};

for (const file of fs.readdirSync(__dirname).filter(name => name.endsWith('.json'))) {
    const source = JSON.parse(fs.readFileSync(path.join(__dirname, file), 'utf8'));
    const svg = WaveDrom.renderAny(0, source, skins);
    // Use a sans-serif fallback when Helvetica is missing and improve time-label contrast.
    const markup = WaveDrom.onml.stringify(svg)
        .replace('font-family:Helvetica', 'font-family:Helvetica,Arial,sans-serif')
        .replace('.muted{fill:#aaa}', '.muted{fill:#595959}');
    const output = path.join(__dirname, '../images', path.basename(file, '.json') + '.svg');
    fs.writeFileSync(output, markup + '\n');
}
