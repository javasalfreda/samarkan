/*
 * Mengukur akurasi deteksi pada korpus berlabel.
 * Jalankan: node tests/evaluate.js
 * Temuan dianggap benar jika jenisnya sama dan menutupi minimal 50% nilai yang dilabeli.
 */
const Samarkan = require('../assets/samarkan-core.js');
const mainCorpus = require('./corpus.js');
const hardCorpus = require('./corpus-hard.js');

function parseLine(line) {
    const spans = [];
    let text = '';
    let last = 0;
    const re = /\{\{(\w+)\|([^}]+)\}\}/g;
    let m;
    while ((m = re.exec(line)) !== null) {
        text += line.slice(last, m.index);
        spans.push({ type: m[1], start: text.length, end: text.length + m[2].length });
        text += m[2];
        last = m.index + m[0].length;
    }
    return { text: text + line.slice(last), spans };
}

function evaluate(corpus = mainCorpus) {
    const stats = {};
    const errors = [];
    const bump = (type, key) => {
        stats[type] = stats[type] || { tp: 0, fp: 0, fn: 0 };
        stats[type][key]++;
    };
    corpus.forEach(line => {
        const { text, spans } = parseLine(line);
        const found = Samarkan.detect(text);
        const used = new Set();
        spans.forEach(gold => {
            const hit = found.findIndex((d, i) => {
                if (used.has(i) || d.type !== gold.type) return false;
                const overlap = Math.min(d.end, gold.end) - Math.max(d.start, gold.start);
                return overlap >= (gold.end - gold.start) * 0.5;
            });
            if (hit >= 0) {
                used.add(hit);
                bump(gold.type, 'tp');
            } else {
                bump(gold.type, 'fn');
                errors.push(`Terlewat ${gold.type}: "${text.slice(gold.start, gold.end)}" di: ${text}`);
            }
        });
        found.forEach((d, i) => {
            if (used.has(i)) return;
            bump(d.type, 'fp');
            errors.push(`Salah tangkap ${d.type}: "${d.value}" di: ${text}`);
        });
    });
    const total = { tp: 0, fp: 0, fn: 0 };
    Object.values(stats).forEach(s => ['tp', 'fp', 'fn'].forEach(k => (total[k] += s[k])));
    return { stats, total, errors };
}

function ratio(a, b) {
    return b === 0 ? 1 : a / b;
}

function table(result) {
    const { stats, total } = result;
    const pct = x => (x * 100).toFixed(0) + '%';
    const lines = ['| Jenis data | Benar | Salah tangkap | Terlewat | Presisi | Recall |', '| --- | ---: | ---: | ---: | ---: | ---: |'];
    Samarkan.TYPE_ORDER.filter(t => stats[t]).forEach(t => {
        const s = stats[t];
        lines.push(`| ${Samarkan.TYPES[t].label} | ${s.tp} | ${s.fp} | ${s.fn} | ${pct(ratio(s.tp, s.tp + s.fp))} | ${pct(ratio(s.tp, s.tp + s.fn))} |`);
    });
    lines.push(`| **Total** | ${total.tp} | ${total.fp} | ${total.fn} | ${pct(ratio(total.tp, total.tp + total.fp))} | ${pct(ratio(total.tp, total.tp + total.fn))} |`);
    return lines.join('\n');
}

function report() {
    const main = evaluate(mainCorpus);
    console.log(`## Korpus utama (${mainCorpus.length} kalimat)\n\n` + table(main));
    if (main.errors.length) console.log('\n' + main.errors.join('\n'));
    const hard = evaluate(hardCorpus);
    console.log(`\n## Kasus sulit (${hardCorpus.length} kalimat)\n\n` + table(hard));
    if (hard.errors.length) console.log('\n' + hard.errors.map(e => '- ' + e).join('\n'));
}

if (require.main === module) report();

module.exports = { evaluate, parseLine, ratio, mainCorpus, hardCorpus };
