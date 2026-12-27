// Run from the project root. Quarto uses the generated SVGs directly.
// npm install --prefix .quarto/wavedrom-vcc --ignore-scripts wavedrom@3.11.1
// node pages/verilogCrashCourse/waveforms/build.cjs
// node pages/verilogCrashCourse/waveforms/build.cjs pages/ASM/waveforms
const fs = require('node:fs');
const path = require('node:path');
const {createRequire} = require('node:module');
const load = createRequire(path.resolve(__dirname, '../../../.quarto/wavedrom-vcc/package.json'));
const WaveDrom = load('wavedrom');
const skins = {...WaveDrom.waveSkin, ...load('wavedrom/skins/narrow.js')};

const directory = process.argv[2] ? path.resolve(process.argv[2]) : __dirname;
for (const file of fs.readdirSync(directory).filter(name => name.endsWith('.json'))) {
    const source = JSON.parse(fs.readFileSync(path.join(directory, file), 'utf8'));
    const svg = WaveDrom.renderAny(0, source, skins);
    // Use a sans-serif fallback when Helvetica is missing and improve time-label contrast.
    const markup = WaveDrom.onml.stringify(svg)
        .replace('font-family:Helvetica', 'font-family:Helvetica,Arial,sans-serif')
        .replace('.muted{fill:#aaa}', '.muted{fill:#595959}');
    const output = path.join(directory, '../images', path.basename(file, '.json') + '.svg');
    fs.writeFileSync(output, markup + '\n');
}
