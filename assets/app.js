/* Samarkan: antarmuka. Semua proses lokal; tidak ada fetch/XHR (diblokir CSP). */
(function () {
    'use strict';

    const S = window.Samarkan;
    const $ = id => document.getElementById(id);

    const state = {
        mode: 'partial',
        enabled: new Set(S.TYPE_ORDER),
        restored: new Set(),
        session: S.createSession(),
        csv: null, // { name, rows, delimiter, plans }
        previewOriginal: false,
    };

    const SAMPLE_TEXT = [
        'Kepada Yth. Bapak Budi Santoso,',
        '',
        'Menindaklanjuti konsultasi tanggal 3 Desember 2026, berikut data klien yang perlu diverifikasi:',
        'Nama Lengkap: Siti Rahmawati',
        'NIK: 3299014506900002',
        'Tempat/Tanggal Lahir: Bandung, 05 Juni 1990',
        'Alamat: Jl. Kenanga No. 12, RT 003/RW 005, Kel. Sukamaju, Kota Bandung 40123',
        'No. HP: 0812-3456-7890 / +62 811 2233 4455',
        'Email: siti.rahmawati@example.com',
        'NPWP: 01.234.567.8-901.000',
        'Rekening BCA 1234567890 a.n. Siti Rahmawati',
        '',
        'Pembayaran dapat memakai kartu 4111 1111 1111 1111. Nomor perkara 1234/Pdt.G/2026/PN.Bdg dan invoice INV-2026-0001234567890123 bukan data pribadi, jadi dibiarkan.',
    ].join('\n');

    const SAMPLE_CSV = [
        'id_klien,nama_lengkap,nik,no_hp,email,alamat,tgl_lahir,catatan',
        '1,Siti Rahmawati,3299014506900002,0812-3456-7890,siti.rahmawati@example.com,"Jl. Kenanga No. 12, Kota Bandung",1990-06-05,Minta dihubungi via WA 0813-1111-2222',
        '2,Budi Santoso,3599011203850003,+62 811 2233 4455,budi.s@example.com,"Jl. Melati No. 7, Surabaya",1985-03-12,Klien lama',
        '3,Rina Wulandari,3199015808920001,0857-9876-5432,rina.w@example.com,"Gg. Mawar No. 3, Jakarta Timur",1992-08-18,Email cadangan rina.backup@example.com',
        '4,Agus Hidayat,7399020101800004,0821-5555-0101,agus.h@example.com,"Perum Griya Asri Blok C2 No. 7, Makassar",1980-01-01,Transfer ke rekening BCA 1234567890',
    ].join('\n');

    // ------------------------------------------------------------------
    // Utilitas
    // ------------------------------------------------------------------
    function el(tag, attrs, children) {
        const node = document.createElement(tag);
        Object.entries(attrs || {}).forEach(([k, v]) => {
            if (v === null || v === undefined || v === false) return;
            if (k === 'text') node.textContent = v;
            else if (k === 'className') node.className = v;
            else node.setAttribute(k, v === true ? '' : v);
        });
        (children || []).forEach(c => node.append(c));
        return node;
    }

    function download(filename, content, type) {
        const url = URL.createObjectURL(new Blob([content], { type }));
        const a = el('a', { href: url, download: filename });
        document.body.append(a);
        a.click();
        a.remove();
        setTimeout(() => URL.revokeObjectURL(url), 1000);
    }

    async function copyText(text) {
        try {
            await navigator.clipboard.writeText(text);
            return true;
        } catch (_) {
            const area = el('textarea', { readonly: true });
            area.value = text;
            area.className = 'visually-hidden';
            document.body.append(area);
            area.select();
            const ok = document.execCommand('copy');
            area.remove();
            return ok;
        }
    }

    function flash(button, text) {
        const original = button.dataset.label || button.textContent;
        button.dataset.label = original;
        button.textContent = text;
        setTimeout(() => { button.textContent = original; }, 1400);
    }

    function debounce(fn, ms) {
        let timer = null;
        return (...args) => {
            clearTimeout(timer);
            timer = setTimeout(() => fn(...args), ms);
        };
    }

    // ------------------------------------------------------------------
    // Pengaturan: cara menyamarkan & jenis data
    // ------------------------------------------------------------------
    function renderTypeChips() {
        const box = $('type-chips');
        Object.entries(S.FAMILIES).forEach(([family, familyLabel]) => {
            const chips = S.TYPE_ORDER.filter(t => S.TYPES[t].family === family).map(type => {
                const input = el('input', { type: 'checkbox', value: type, checked: true });
                return el('label', { className: 'chip', 'data-family': family }, [input, el('span', { text: S.TYPES[type].label })]);
            });
            box.append(el('div', { className: 'type-group' }, [el('span', { className: 'type-group-name', text: familyLabel }), ...chips]));
        });
        box.addEventListener('change', event => {
            if (!event.target.matches('input[type="checkbox"]')) return;
            if (event.target.checked) state.enabled.add(event.target.value);
            else state.enabled.delete(event.target.value);
            rerunAll();
        });
    }

    document.querySelectorAll('input[name="method"]').forEach(input => {
        input.addEventListener('change', () => {
            state.mode = input.value;
            rerunAll();
        });
    });

    function rerunAll() {
        runText();
        if (state.csv) {
            replanCsv(false);
            renderCsv();
        }
    }

    // ------------------------------------------------------------------
    // Mode teks
    // ------------------------------------------------------------------
    const input = $('input-text');
    const output = $('output-text');
    let lastMasked = '';

    function runText() {
        const text = input.value;
        output.replaceChildren();
        $('summary').replaceChildren();
        $('copy-output').disabled = $('download-output').disabled = !text;
        lastMasked = '';
        if (!text) {
            output.append(el('p', { className: 'doc-empty', text: 'Hasil muncul di sini begitu ada teks di sebelah kiri.' }));
            return;
        }

        const found = S.detect(text, { types: [...state.enabled] });
        const active = found.filter(d => !state.restored.has(d.key));
        const masked = S.maskText(text, active, state.mode, state.session);
        lastMasked = masked.text;
        const replacementAt = new Map(masked.items.map(item => [item.start, item.replacement]));

        let cursor = 0;
        found.forEach(d => {
            output.append(document.createTextNode(text.slice(cursor, d.start)));
            const info = S.TYPES[d.type];
            const restored = state.restored.has(d.key);
            output.append(el('button', {
                type: 'button',
                className: restored ? 'mark is-restored' : 'mark',
                'data-family': info.family,
                'data-key': d.key,
                title: restored ? `${info.label}, dikembalikan. Klik untuk menyamarkan lagi.` : `${info.label}. Klik untuk mengembalikan teks aslinya.`,
                'aria-label': restored ? `${info.label} asli: ${d.value}. Samarkan lagi` : `${info.label} disamarkan. Kembalikan`,
                text: restored ? d.value : replacementAt.get(d.start),
            }));
            cursor = d.end;
        });
        output.append(document.createTextNode(text.slice(cursor)));
        renderSummary(found);
    }

    function renderSummary(found) {
        const box = $('summary');
        const active = found.filter(d => !state.restored.has(d.key));
        const restoredCount = found.length - active.length;
        if (found.length === 0) {
            box.append(el('span', { className: 'summary-empty', text: 'Tidak ada data pribadi yang terdeteksi.' }));
            return;
        }
        box.append(el('span', { className: 'summary-total', text: `${active.length} disamarkan` }));
        const counts = {};
        active.forEach(d => { counts[d.type] = (counts[d.type] || 0) + 1; });
        S.TYPE_ORDER.filter(t => counts[t]).forEach(t => {
            box.append(el('span', { className: 'count', 'data-family': S.TYPES[t].family }, [
                el('span', { text: S.TYPES[t].label }),
                el('strong', { text: String(counts[t]) }),
            ]));
        });
        if (restoredCount > 0) {
            const reset = el('button', { type: 'button', className: 'btn btn-link', text: `${restoredCount} dikembalikan, samarkan lagi` });
            reset.addEventListener('click', () => {
                state.restored.clear();
                rerunAll();
            });
            box.append(reset);
        }
    }

    output.addEventListener('click', event => {
        const mark = event.target.closest('.mark');
        if (!mark) return;
        const key = mark.dataset.key;
        if (state.restored.has(key)) state.restored.delete(key);
        else state.restored.add(key);
        runText();
        const again = output.querySelector(`.mark[data-key="${CSS.escape(key)}"]`);
        if (again) again.focus();
    });

    input.addEventListener('input', debounce(runText, 120));
    $('load-sample').addEventListener('click', () => {
        input.value = SAMPLE_TEXT;
        state.restored.clear();
        runText();
        input.focus();
    });
    $('clear-text').addEventListener('click', () => {
        input.value = '';
        state.restored.clear();
        runText();
        input.focus();
    });
    $('copy-output').addEventListener('click', async event => {
        const ok = await copyText(lastMasked);
        flash(event.currentTarget, ok ? 'Tersalin' : 'Gagal menyalin');
    });
    $('download-output').addEventListener('click', () => download('teks-tersamarkan.txt', lastMasked, 'text/plain;charset=utf-8'));

    // ------------------------------------------------------------------
    // Mode CSV
    // ------------------------------------------------------------------
    const ACTIONS = [
        ['scan', 'Pindai isi sel'],
        ['keep', 'Biarkan apa adanya'],
        ['drop', 'Hapus kolom'],
    ];

    function showCsvError(message) {
        const box = $('csv-error');
        box.textContent = message;
        box.hidden = !message;
    }

    function loadCsv(name, text) {
        showCsvError('');
        const parsed = S.parseCSV(text);
        if (parsed.rows.length < 2) {
            showCsvError('File perlu berisi baris judul kolom dan minimal satu baris data.');
            return;
        }
        state.csv = { name, rows: parsed.rows, delimiter: parsed.delimiter, plans: [] };
        replanCsv(true);
        $('dropzone').hidden = true;
        $('csv-work').hidden = false;
        renderCsv();
    }

    // Tebak ulang tindakan per kolom. Pilihan manual pengguna dipertahankan kecuali reset.
    function replanCsv(reset) {
        const { rows } = state.csv;
        const header = rows[0];
        state.csv.plans = header.map((name, c) => {
            const previous = state.csv.plans[c];
            const values = rows.slice(1, 201).map(r => r[c]);
            const guess = S.classifyColumn(name, values, { types: [...state.enabled] });
            if (!reset && previous && previous.manual) return Object.assign({}, previous, { guess });
            return guess.type ? { action: 'mask', type: guess.type, guess } : { action: 'scan', guess };
        });
    }

    function planValue(plan) {
        return plan.action === 'mask' ? 'mask:' + plan.type : plan.action;
    }

    function renderCsv() {
        const { name, rows, delimiter, plans } = state.csv;
        const delimName = { ',': 'koma', ';': 'titik koma', '\t': 'tab', '|': 'garis tegak' }[delimiter];
        $('csv-name').textContent = name;

        const tbody = $('csv-columns');
        tbody.replaceChildren();
        rows[0].forEach((header, c) => {
            const plan = plans[c];
            const select = el('select', { 'data-col': String(c), 'aria-label': `Tindakan untuk kolom ${header}` });
            const maskGroup = el('optgroup', { label: 'Samarkan seluruh sel sebagai' });
            S.TYPE_ORDER.forEach(t => maskGroup.append(el('option', { value: 'mask:' + t, text: S.TYPES[t].label })));
            select.append(maskGroup);
            ACTIONS.forEach(([value, label]) => select.append(el('option', { value, text: label })));
            select.value = planValue(plan);

            const guess = plan.guess && plan.guess.type
                ? el('span', { className: 'tag', 'data-family': S.TYPES[plan.guess.type].family, text: S.TYPES[plan.guess.type].label + (plan.guess.source === 'content' ? ' (dari isi)' : '') })
                : el('span', { className: 'muted', text: 'Tidak ada' });
            tbody.append(el('tr', null, [el('td', { className: 'col-name', text: header || `(kolom ${c + 1})` }), el('td', null, [guess]), el('td', null, [select])]));
        });

        const result = S.maskCSV(rows, plans, state.mode, state.session, { types: [...state.enabled] });
        state.csv.result = result;
        $('csv-info').textContent = `${(rows.length - 1).toLocaleString('id-ID')} baris, ${rows[0].length} kolom, pemisah ${delimName}. ${result.masked.toLocaleString('id-ID')} sel disamarkan.`;
        renderPreview();
    }

    function renderPreview() {
        const { rows, result } = state.csv;
        const source = state.previewOriginal ? rows : result.rows;
        const table = $('csv-preview');
        table.replaceChildren();
        const head = el('tr', null, [el('th', { className: 'row-no', scope: 'col', text: '#' }), ...source[0].map(h => el('th', { scope: 'col', text: h }))]);
        const body = source.slice(1, 11).map((row, i) => el('tr', null, [
            el('td', { className: 'row-no', text: String(i + 1) }),
            ...source[0].map((_, c) => el('td', { text: row[c] === undefined ? '' : row[c], title: row[c] || null })),
        ]));
        table.append(el('thead', null, [head]), el('tbody', null, body));
        $('preview-masked').setAttribute('aria-selected', String(!state.previewOriginal));
        $('preview-original').setAttribute('aria-selected', String(state.previewOriginal));
        $('preview-masked').tabIndex = state.previewOriginal ? -1 : 0;
        $('preview-original').tabIndex = state.previewOriginal ? 0 : -1;
    }

    $('csv-columns').addEventListener('change', event => {
        const select = event.target.closest('select[data-col]');
        if (!select) return;
        const c = Number(select.dataset.col);
        const [action, type] = select.value.split(':');
        state.csv.plans[c] = { action, type, guess: state.csv.plans[c].guess, manual: true };
        renderCsv();
    });

    $('preview-masked').addEventListener('click', () => { state.previewOriginal = false; renderPreview(); });
    $('preview-original').addEventListener('click', () => { state.previewOriginal = true; renderPreview(); });

    function readFile(file) {
        if (!file) return;
        if (file.size > 50 * 1024 * 1024) {
            showCsvError('File lebih dari 50 MB. Pecah dulu menjadi beberapa file yang lebih kecil.');
            return;
        }
        const reader = new FileReader();
        reader.onload = () => loadCsv(file.name, String(reader.result));
        reader.onerror = () => showCsvError('File tidak bisa dibaca. Pastikan formatnya CSV atau teks biasa.');
        reader.readAsText(file, 'utf-8');
    }

    $('csv-file').addEventListener('change', event => readFile(event.target.files[0]));
    $('load-sample-csv').addEventListener('click', () => loadCsv('contoh-klien.csv', SAMPLE_CSV));
    $('csv-reset').addEventListener('click', () => {
        state.csv = null;
        $('csv-file').value = '';
        $('csv-work').hidden = true;
        $('dropzone').hidden = false;
    });
    $('download-csv').addEventListener('click', () => {
        const { name, delimiter, result } = state.csv;
        const base = name.replace(/\.[^.]+$/, '');
        // BOM supaya Excel membaca UTF-8 dengan benar.
        download(base + '-tersamarkan.csv', '﻿' + S.toCSV(result.rows, delimiter), 'text/csv;charset=utf-8');
    });

    const dropzone = $('dropzone');
    ['dragenter', 'dragover'].forEach(type => dropzone.addEventListener(type, event => {
        event.preventDefault();
        dropzone.classList.add('is-over');
    }));
    ['dragleave', 'drop'].forEach(type => dropzone.addEventListener(type, () => dropzone.classList.remove('is-over')));
    dropzone.addEventListener('drop', event => {
        event.preventDefault();
        readFile(event.dataTransfer.files[0]);
    });

    // ------------------------------------------------------------------
    // Tab Teks / CSV
    // ------------------------------------------------------------------
    const tabs = [$('tab-text'), $('tab-csv')];
    function selectTab(index, focus) {
        tabs.forEach((tab, i) => {
            const active = i === index;
            tab.setAttribute('aria-selected', String(active));
            tab.tabIndex = active ? 0 : -1;
            $(tab.getAttribute('aria-controls')).hidden = !active;
        });
        if (focus) tabs[index].focus();
    }
    tabs.forEach((tab, i) => {
        tab.addEventListener('click', () => selectTab(i, false));
        tab.addEventListener('keydown', event => {
            const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key];
            if (step === undefined) return;
            event.preventDefault();
            selectTab((i + step + tabs.length) % tabs.length, true);
        });
    });

    renderTypeChips();
    runText();
})();
