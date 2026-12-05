/*!
 * Samarkan core: deteksi dan penyamaran data pribadi Indonesia.
 * Tanpa AI dan tanpa jaringan: semua berbasis pola, validasi, dan konteks kata.
 * Bisa dipakai di browser (window.Samarkan) maupun Node (require).
 */
(function (root, factory) {
    if (typeof module === 'object' && module.exports) module.exports = factory();
    else root.Samarkan = factory();
})(typeof self !== 'undefined' ? self : this, function () {
    'use strict';

    // ------------------------------------------------------------------
    // Jenis data
    // ------------------------------------------------------------------
    const TYPES = {
        nik: { label: 'NIK', tag: 'NIK', family: 'identitas' },
        npwp: { label: 'NPWP', tag: 'NPWP', family: 'identitas' },
        passport: { label: 'Nomor paspor', tag: 'PASPOR', family: 'identitas' },
        name: { label: 'Nama orang', tag: 'NAMA', family: 'pribadi' },
        dob: { label: 'Tanggal lahir', tag: 'TGL_LAHIR', family: 'pribadi' },
        phone: { label: 'Nomor telepon', tag: 'TELEPON', family: 'kontak' },
        email: { label: 'Email', tag: 'EMAIL', family: 'kontak' },
        address: { label: 'Alamat', tag: 'ALAMAT', family: 'kontak' },
        card: { label: 'Nomor kartu', tag: 'KARTU', family: 'keuangan' },
        account: { label: 'Nomor rekening', tag: 'REKENING', family: 'keuangan' },
    };
    const TYPE_ORDER = ['nik', 'npwp', 'passport', 'name', 'dob', 'phone', 'email', 'address', 'card', 'account'];
    const FAMILIES = {
        identitas: 'Identitas',
        pribadi: 'Pribadi',
        kontak: 'Kontak',
        keuangan: 'Keuangan',
    };

    // Jenis yang punya pola pasti. Jenis "kabur" (nama, alamat, tanggal lahir) dipotong
    // supaya tidak menimpa temuan yang pasti.
    const PRECISE = new Set(['email', 'nik', 'npwp', 'card', 'phone', 'account', 'passport']);

    // Kode provinsi pada NIK (Kemendagri), termasuk kode lama dan baru wilayah Papua.
    const PROVINCES = new Set(
        '11 12 13 14 15 16 17 18 19 21 31 32 33 34 35 36 51 52 53 61 62 63 64 65 71 72 73 74 75 76 81 82 91 92 93 94 95 96'.split(' ')
    );
    const DAYS_IN_MONTH = [31, 29, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31];

    function digitsOf(value) {
        return String(value).replace(/\D/g, '');
    }

    /**
     * NIK: 16 digit = provinsi (2) + kab/kota (2) + kecamatan (2)
     * + tanggal lahir DDMMYY (perempuan: tanggal + 40) + nomor urut (4).
     */
    function isValidNik(value) {
        const d = digitsOf(value);
        if (d.length !== 16 || d !== String(value).trim()) return false;
        if (!PROVINCES.has(d.slice(0, 2))) return false;
        if (d.slice(2, 4) === '00' || d.slice(4, 6) === '00') return false;
        let day = Number(d.slice(6, 8));
        const month = Number(d.slice(8, 10));
        if (day > 40) day -= 40;
        if (month < 1 || month > 12 || day < 1 || day > DAYS_IN_MONTH[month - 1]) return false;
        return d.slice(12) !== '0000';
    }

    function luhnValid(value) {
        const d = digitsOf(value);
        let sum = 0;
        let double = false;
        for (let i = d.length - 1; i >= 0; i--) {
            let n = d.charCodeAt(i) - 48;
            if (double) {
                n *= 2;
                if (n > 9) n -= 9;
            }
            sum += n;
            double = !double;
        }
        return d.length > 0 && sum % 10 === 0;
    }

    function before(text, index, size) {
        return text.slice(Math.max(0, index - size), index);
    }

    function candidate(type, start, end, text, priority) {
        return { type, start, end, value: text.slice(start, end), priority };
    }

    // ------------------------------------------------------------------
    // Pola
    // ------------------------------------------------------------------
    const MONTHS = 'januari|februari|maret|april|mei|juni|juli|agustus|september|oktober|november|desember|jan|feb|mar|apr|jun|jul|agu|agt|aug|sep|sept|okt|oct|nov|des|dec';
    const BANKS = 'BCA|BNI|BRI|BSI|BTN|Mandiri|CIMB(?:[ \\t]+Niaga)?|Permata|Danamon|Jago|Jenius|OCBC(?:[ \\t]+NISP)?|Maybank|Panin|Muamalat|SeaBank|Bank[ \\t]+[A-Z][A-Za-z]+';

    const RE = {
        email: /[A-Za-z0-9._%+-]+@[A-Za-z0-9-]+(?:\.[A-Za-z0-9-]+)*\.[A-Za-z]{2,}/g,
        nik: /(?<!\d)\d{16}(?!\d)/g,
        npwpFormatted: /(?<!\d)\d{2}\.\d{3}\.\d{3}\.\d[.-]\d{3}\.\d{3}(?!\d)/g,
        digits15: /(?<!\d)\d{15}(?!\d)/g,
        card: /(?<!\d)\d(?:[ -]?\d){12,18}(?!\d)/g,
        mobile: /(?<![\d+])(?:\+62|62|0)[ .-]?8[1-9](?:[ .-]?\d){7,10}(?!\d)/g,
        landline: /(?<![\d+])(?:\(0[2-79]\d{1,2}\)|0[2-79]\d{1,2})[ .-]?\d{3,4}[ .-]?\d{3,4}(?!\d)/g,
        account: new RegExp(
            '(?:\\b(?:no(?:mor)?\\.?[ \\t]*)?(?:rekening|rek|norek|account(?:[ \\t]+(?:no|number))?|a\\/c)(?![A-Za-z])\\.?|\\b(?:' + BANKS + ')\\b)' +
                '[^0-9\\n]{0,20}?(\\d(?:[ -]?\\d){7,15})(?!\\d)',
            'gid'
        ),
        passport: /\b(?:paspor|passport)(?:[ \t]+(?:no(?:mor)?|number)\.?)?[ \t]*[:#-]?[ \t]*([A-Z]{1,2}[ \t]?\d{6,7})(?![A-Za-z0-9])/gid,
        dobLabel: /\b(?:tempat[ \t]*[,/]?[ \t]*(?:dan[ \t]+)?(?:tanggal|tgl\.?)[ \t]*lahir|tanggal[ \t]+lahir|tgl\.?[ \t]*lahir|ttl|lahir[ \t]+(?:di|pada|tanggal|tgl\.?))\b\.?[ \t]*[:-]?[ \t]*/gi,
        date: new RegExp(
            '\\d{4}-\\d{1,2}-\\d{1,2}|\\d{1,2}[-/.]\\d{1,2}[-/.](?:\\d{4}|\\d{2})(?!\\d)|\\d{1,2}[ \\t]+(?:' + MONTHS + ')\\.?[ \\t]+\\d{4}',
            'i'
        ),
        nameLabel: /(?<![A-Za-z])(?:[Nn]ama(?:[ \t]+(?:[Ll]engkap|[Kk]lien|[Pp]elanggan|[Pp]emohon|[Pp]enerima|[Pp]emilik|[Ii]bu[ \t]+[Kk]andung))?|[Aa]tas[ \t]+[Nn]ama)[ \t]*:[ \t]*([^\n,;]{2,60})/gd,
        addressLabel: /(?<![A-Za-z])(?:[Aa]lamat(?:[ \t]+(?:[Rr]umah|KTP|[Dd]omisili|[Ll]engkap|[Tt]inggal|[Kk]antor|[Ss]urat))?|[Dd]omisili|[Tt]empat[ \t]+[Tt]inggal)[ \t]*:[ \t]*([^\n]{4,200})/gd,
        addressCut: /[ \t,;\/]+(?:telp|telepon|tlp|hp|no\.?[ \t]*hp|e-?mail|wa|whatsapp|npwp|nik)\b/i,
        addressTrigger: /(?<![A-Za-z])(?:Jl\.?|Jln\.?|Jalan|Gg\.?|Gang|Komp\.?|Komplek|Kompleks|Perum\.?|Perumahan|Dusun|Dsn\.?|Blok)[ \t]+(?=[A-Z0-9])/g,
        rtrw: /(?<![A-Za-z])RT\.?[ \t]*\d{1,3}[ \t]*[\/,]?[ \t]*RW\.?[ \t]*\d{1,3}(?!\d)/gi,
    };

    // Sapaan dan peran (termasuk istilah perkara) yang biasanya diikuti nama orang.
    const HONORIFICS = [
        'Bapak', 'Bpk.', 'Bpk', 'Pak', 'Ibu', 'Bu', 'Sdr.', 'Sdr', 'Sdri.', 'Sdri', 'Saudara', 'Saudari',
        'Tn.', 'Tn', 'Ny.', 'Ny', 'Nn.', 'Nn', 'Alm.', 'Almh.', 'Almarhum', 'Almarhumah',
        'Penggugat', 'Tergugat', 'Terdakwa', 'Terlapor', 'Pelapor', 'Pemohon', 'Termohon', 'Saksi', 'Klien',
        'a.n.', 'atas nama',
    ];
    const NAME_TOKEN = "(?:[A-Z][a-z]+(?:['’-][A-Za-z]+)?\\.?|[A-Z]{2,}|[A-Z]\\.)";
    const NAME_GROUP = NAME_TOKEN + '(?:[ \\t]+(?:(?:bin|binti|van|de)[ \\t]+)?' + NAME_TOKEN + '){0,4}';
    function escapeRe(s) {
        return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    }
    const HONORIFIC_SRC = HONORIFICS.slice()
        .sort((a, b) => b.length - a.length)
        .map(h => {
            const first = h[0];
            const rest = escapeRe(h.slice(1)).replace(/ /g, '[ \\t]+');
            return /[a-z]/i.test(first) ? '[' + first.toUpperCase() + first.toLowerCase() + ']' + rest : escapeRe(first) + rest;
        })
        .join('|');
    // "Tergugat II, Siti Aminah": angka Romawi setelah peran boleh ada sebelum nama.
    RE.honorificName = new RegExp('(?<![A-Za-z])(?:' + HONORIFIC_SRC + ')(?:[ \\t]+[IVX]{1,4}(?![A-Za-z]))?[,:]?[ \\t]+(' + NAME_GROUP + ')', 'gd');

    const NAME_TITLES = new Set([
        'haji', 'h', 'hj', 'dr', 'prof', 'ir', 'drs', 'dra', 'kyai', 'kh', 'ustadz', 'ustazah', 'presiden', 'menteri',
        'gubernur', 'bupati', 'walikota', 'wali', 'camat', 'lurah', 'kades', 'direktur', 'ketua', 'kepala', 'hakim',
        'jaksa', 'dokter', 'guru', 'dosen', 'ahli', 'yang', 'mulia', 'terhormat', 'yth', 'rt', 'rw', 'notaris', 'advokat',
    ]);
    const NAME_ABORT = new Set([
        'kota', 'negara', 'pertiwi', 'rumah', 'kandung', 'tiri', 'mertua', 'pejabat', 'saya', 'anda', 'kami', 'kita',
        'mereka', 'sekalian', 'ibu', 'bapak', 'pt', 'cv', 'ud', 'tbk', 'majelis', 'pengadilan', 'para',
    ]);
    const NAME_STOP = new Set([
        'dan', 'yang', 'di', 'ke', 'dari', 'pada', 'dengan', 'selaku', 'sebagai', 'untuk', 'telah', 'sudah', 'akan',
        'juga', 'serta', 'atau', 'melawan', 'lawan', 'nik', 'ktp', 'npwp', 'alamat', 'telp', 'hp', 'email', 'nomor', 'no',
        'beralamat', 'bertempat', 'lahir', 'umur', 'usia', 'pekerjaan', 'agama',
    ]);

    const ADDRESS_LOWER_OK = new Set([
        'no', 'nomor', 'rt', 'rw', 'blok', 'blk', 'gang', 'gg', 'kel', 'kec', 'kab', 'kelurahan', 'kecamatan',
        'kabupaten', 'kota', 'provinsi', 'prov', 'desa', 'ds', 'dusun', 'dsn', 'km', 'lantai', 'lt', 'unit', 'kav',
        'kavling', 'raya', 'timur', 'barat', 'utara', 'selatan', 'tengah', 'dalam', 'gedung', 'komp', 'komplek', 'perum',
    ]);
    const ADDRESS_ABBR = new Set(['no', 'kel', 'kec', 'kab', 'jl', 'jln', 'gg', 'komp', 'perum', 'prov', 'ds', 'dsn', 'rt', 'rw', 'lt', 'kav', 'blk', 'km']);
    const ADDRESS_STOP = new Set(['telp', 'telepon', 'tlp', 'tel', 'hp', 'email', 'e-mail', 'wa', 'whatsapp', 'npwp', 'nik', 'ktp', 'yang', 'dan', 'atau', 'serta']);

    // ------------------------------------------------------------------
    // Detektor
    // ------------------------------------------------------------------
    function detectEmail(text, out) {
        for (const m of text.matchAll(RE.email)) out.push(candidate('email', m.index, m.index + m[0].length, text, 1));
    }

    function detectNik(text, out) {
        for (const m of text.matchAll(RE.nik)) {
            if (isValidNik(m[0])) out.push(candidate('nik', m.index, m.index + 16, text, 3));
        }
    }

    function detectNpwp(text, out) {
        for (const m of text.matchAll(RE.npwpFormatted)) out.push(candidate('npwp', m.index, m.index + m[0].length, text, 4));
        // 15 digit tanpa format hanya dianggap NPWP kalau ada kata "NPWP" di dekatnya.
        for (const m of text.matchAll(RE.digits15)) {
            if (/npwp/i.test(before(text, m.index, 30))) out.push(candidate('npwp', m.index, m.index + 15, text, 4));
        }
    }

    function detectCard(text, out) {
        for (const m of text.matchAll(RE.card)) {
            const d = digitsOf(m[0]);
            if (d.length < 13 || d.length > 19 || !'3456'.includes(d[0]) || !luhnValid(d)) continue;
            const hasContext = /(kartu|card|kredit|debit|visa|master|amex|jcb|\bcc\b)/i.test(before(text, m.index, 40));
            out.push(candidate('card', m.index, m.index + m[0].length, text, hasContext ? 2 : 5));
        }
    }

    function detectPhone(text, out) {
        for (const m of text.matchAll(RE.mobile)) {
            const d = digitsOf(m[0]);
            const ok = d.startsWith('0') ? d.length >= 10 && d.length <= 13 : d.length >= 11 && d.length <= 14;
            if (ok) out.push(candidate('phone', m.index, m.index + m[0].length, text, 6));
        }
        for (const m of text.matchAll(RE.landline)) {
            const d = digitsOf(m[0]);
            if (d.length >= 9 && d.length <= 12) out.push(candidate('phone', m.index, m.index + m[0].length, text, 6));
        }
    }

    function detectAccount(text, out) {
        for (const m of text.matchAll(RE.account)) {
            const [start, end] = m.indices[1];
            const d = digitsOf(m[1]);
            if (d.length >= 8 && d.length <= 16) out.push(candidate('account', start, end, text, 7));
        }
    }

    function detectPassport(text, out) {
        for (const m of text.matchAll(RE.passport)) {
            const [start, end] = m.indices[1];
            out.push(candidate('passport', start, end, text, 8));
        }
    }

    function detectDob(text, out) {
        for (const m of text.matchAll(RE.dobLabel)) {
            const valueStart = m.index + m[0].length;
            const line = text.slice(valueStart, valueStart + 70).split('\n')[0];
            const date = RE.date.exec(line);
            if (date && date.index <= 45) {
                out.push(candidate('dob', valueStart, valueStart + date.index + date[0].length, text, 9));
            }
        }
    }

    // Ambil nama dari teks setelah sapaan: buang gelar/jabatan di depan, hentikan di kata sambung.
    function cleanName(text, groupStart, groupEnd) {
        const group = text.slice(groupStart, groupEnd);
        const tokens = [];
        for (const t of group.matchAll(/\S+/g)) tokens.push({ raw: t[0], start: groupStart + t.index, end: groupStart + t.index + t[0].length });
        const keyOf = tok => tok.raw.replace(/[.,]+$/, '').toLowerCase();
        const isRoman = tok => /^[IVX]+\.?$/.test(tok.raw);

        let i = 0;
        while (i < tokens.length && (NAME_TITLES.has(keyOf(tokens[i])) || isRoman(tokens[i]))) i++;
        if (i >= tokens.length || NAME_ABORT.has(keyOf(tokens[i]))) return null;
        let j = i;
        while (j < tokens.length && !NAME_STOP.has(keyOf(tokens[j]))) j++;
        let last = j - 1;
        while (last >= i && (NAME_TITLES.has(keyOf(tokens[last])) || isRoman(tokens[last]))) last--;
        if (last < i) return null;

        const kept = tokens.slice(i, last + 1);
        if (kept.length === 1 && /^[A-Z]{2,3}$/.test(kept[0].raw)) return null;
        let start = kept[0].start;
        let end = kept[kept.length - 1].end;
        while (end > start && /[.,]/.test(text[end - 1]) && !/^[A-Z]\.$/.test(kept[kept.length - 1].raw)) end--;
        return { start, end };
    }

    function detectName(text, out) {
        for (const m of text.matchAll(RE.honorificName)) {
            const [gs, ge] = m.indices[1];
            const span = cleanName(text, gs, ge);
            if (span) out.push(candidate('name', span.start, span.end, text, 10));
        }
        for (const m of text.matchAll(RE.nameLabel)) {
            let [start, end] = m.indices[1];
            while (end > start && /\s/.test(text[end - 1])) end--;
            const value = text.slice(start, end);
            if (/[A-Za-z]{2,}/.test(value) && !/^[-_.…\s]+$/.test(value)) out.push(candidate('name', start, end, text, 10));
        }
    }

    function consumeAddress(text, from) {
        const tokenRe = /[ \t]*(\S+)/y;
        tokenRe.lastIndex = from;
        let end = from;
        let count = 0;
        while (count < 25) {
            const m = tokenRe.exec(text);
            if (!m) break;
            const raw = m[1];
            const bare = raw.replace(/^[(["']+/, '').replace(/[)\]"',;:]+$/, '');
            const key = bare.replace(/\.$/, '').toLowerCase();
            if (!bare || ADDRESS_STOP.has(key)) break;
            const ok = /^[A-Z0-9]/.test(bare) || ADDRESS_LOWER_OK.has(key);
            if (!ok) break;
            const tokenEnd = m.index + m[0].length;
            count++;
            // Titik di akhir token yang bukan singkatan alamat = akhir kalimat.
            if (/\.$/.test(bare) && !ADDRESS_ABBR.has(key) && !/^[a-z]$/.test(key)) {
                end = tokenEnd - (raw.length - raw.lastIndexOf('.'));
                break;
            }
            end = tokenEnd;
        }
        while (end > from && /[\s,;:/-]/.test(text[end - 1])) end--;
        return count > 0 ? end : from;
    }

    function detectAddress(text, out) {
        for (const m of text.matchAll(RE.addressLabel)) {
            let [start, end] = m.indices[1];
            const cut = RE.addressCut.exec(text.slice(start, end));
            if (cut) end = start + cut.index;
            while (end > start && /[\s,;:/-]/.test(text[end - 1])) end--;
            if (end - start >= 4) out.push(candidate('address', start, end, text, 11));
        }
        for (const m of text.matchAll(RE.addressTrigger)) {
            const end = consumeAddress(text, m.index + m[0].length);
            if (end > m.index + m[0].length) out.push(candidate('address', m.index, end, text, 11));
        }
        for (const m of text.matchAll(RE.rtrw)) out.push(candidate('address', m.index, m.index + m[0].length, text, 11));
    }

    const DETECTORS = {
        email: detectEmail,
        nik: detectNik,
        npwp: detectNpwp,
        card: detectCard,
        phone: detectPhone,
        account: detectAccount,
        passport: detectPassport,
        dob: detectDob,
        name: detectName,
        address: detectAddress,
    };

    // ------------------------------------------------------------------
    // Menyelesaikan temuan yang bertumpuk
    // ------------------------------------------------------------------
    function overlaps(a, b) {
        return a.start < b.end && b.start < a.end;
    }

    function bySpecificity(a, b) {
        return a.priority - b.priority || (b.end - b.start) - (a.end - a.start) || a.start - b.start;
    }

    function trimSpan(text, start, end) {
        while (start < end && /[\s,;:/-]/.test(text[start])) start++;
        while (end > start && /[\s,;:/-]/.test(text[end - 1])) end--;
        return [start, end];
    }

    function resolve(text, candidates) {
        const kept = [];
        candidates.filter(c => PRECISE.has(c.type)).sort(bySpecificity).forEach(c => {
            if (!kept.some(k => overlaps(k, c))) kept.push(c);
        });
        const precise = kept.slice().sort((a, b) => a.start - b.start);

        candidates.filter(c => !PRECISE.has(c.type)).sort(bySpecificity).forEach(c => {
            // Potong bagian yang sudah ditangkap detektor pasti, ambil sisa terpanjang.
            let segments = [[c.start, c.end]];
            precise.forEach(p => {
                segments = segments.flatMap(([s, e]) => {
                    if (p.end <= s || p.start >= e) return [[s, e]];
                    const parts = [];
                    if (p.start > s) parts.push([s, p.start]);
                    if (p.end < e) parts.push([p.end, e]);
                    return parts;
                });
            });
            let best = null;
            segments.forEach(([s, e]) => {
                const [ts, te] = trimSpan(text, s, e);
                if (te - ts >= 2 && (!best || te - ts > best[1] - best[0])) best = [ts, te];
            });
            if (!best) return;
            const span = candidate(c.type, best[0], best[1], text, c.priority);
            if (!kept.some(k => overlaps(k, span))) kept.push(span);
        });
        return kept.sort((a, b) => a.start - b.start);
    }

    /**
     * Cari data pribadi di teks.
     * @param {string} text
     * @param {{types?: string[]}} [options] jenis yang diaktifkan (default: semua)
     * @returns {{type, start, end, value, key}[]}
     */
    function detect(text, options) {
        const enabled = new Set((options && options.types) || TYPE_ORDER);
        const raw = [];
        Object.keys(DETECTORS).forEach(type => {
            if (enabled.has(type)) DETECTORS[type](text, raw);
        });
        return resolve(text, raw).map(d => ({
            type: d.type,
            start: d.start,
            end: d.end,
            value: d.value,
            key: d.type + '|' + normalizeKey(d.type, d.value),
        }));
    }

    // ------------------------------------------------------------------
    // Penyamaran
    // ------------------------------------------------------------------
    function normalizeKey(type, value) {
        const v = String(value);
        if (type === 'phone') {
            const d = digitsOf(v);
            return d.startsWith('62') ? '0' + d.slice(2) : d;
        }
        if (type === 'nik' || type === 'npwp' || type === 'card' || type === 'account') return digitsOf(v);
        return v.trim().toLowerCase().replace(/\s+/g, ' ');
    }

    function mulberry32(seed) {
        let a = seed >>> 0;
        return function () {
            a = (a + 0x6d2b79f5) >>> 0;
            let t = a;
            t = Math.imul(t ^ (t >>> 15), t | 1);
            t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
            return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
        };
    }

    /** Sesi menjaga konsistensi: nilai asli yang sama selalu jadi label/data palsu yang sama. */
    function createSession(seed) {
        const s = seed === undefined ? Math.floor(Math.random() * 4294967296) : seed;
        const rng = mulberry32(s);
        return {
            rng,
            labels: new Map(),
            labelCount: {},
            fakes: new Map(),
            fakeCount: {},
            nameOffset: Math.floor(rng() * FIRST_NAMES.length),
            streetOffset: Math.floor(rng() * STREETS.length),
        };
    }

    function maskDigits(value, keepStart, keepEnd) {
        const total = digitsOf(value).length;
        let i = 0;
        return value.replace(/\d/g, d => {
            const idx = i++;
            return idx < keepStart || idx >= total - keepEnd ? d : '*';
        });
    }

    function maskAlnumKeep(value, keepStart, keepEnd) {
        const total = (value.match(/[A-Za-z0-9]/g) || []).length;
        let i = 0;
        return value.replace(/[A-Za-z0-9]/g, ch => {
            const idx = i++;
            return idx < keepStart || idx >= total - keepEnd ? ch : '*';
        });
    }

    const ADDRESS_HEAD = /^(jl|jln|jalan|gg|gang|komp|komplek|kompleks|perum|perumahan|dusun|dsn|blok|rt)\.?$/i;

    const PARTIAL = {
        nik: v => maskDigits(v, 2, 2),
        npwp: v => maskDigits(v, 2, 3),
        phone: v => maskDigits(v, digitsOf(v).startsWith('62') ? 5 : 4, 3),
        card: v => maskDigits(v, 0, 4),
        account: v => maskDigits(v, 0, 3),
        passport: v => maskAlnumKeep(v, 1, 2),
        email: v => {
            const at = v.indexOf('@');
            return at > 0 ? v[0] + '***' + v.slice(at) : '***';
        },
        name: v => v.replace(/\S+/g, word => word[0] + '***'),
        dob: v => {
            const year = /(?:19|20)\d{2}/.exec(v);
            return v.replace(/[A-Za-z0-9]/g, (ch, i) => (year && i >= year.index && i < year.index + 4 ? ch : '*'));
        },
        address: v => {
            const first = v.trim().split(/\s+/)[0];
            return ADDRESS_HEAD.test(first) ? first + ' ***' : '***';
        },
    };

    const FIRST_NAMES = ['Andi', 'Rina', 'Dewi', 'Agus', 'Sari', 'Bayu', 'Putri', 'Rudi', 'Maya', 'Joko', 'Lestari', 'Hendra', 'Fitri', 'Dimas', 'Wulan', 'Arif', 'Nadia', 'Yusuf', 'Intan', 'Galih'];
    const LAST_NAMES = ['Pratama', 'Wijaya', 'Saputra', 'Kusuma', 'Hidayat', 'Siregar', 'Nugroho', 'Utami', 'Rahman', 'Gunawan', 'Purnama', 'Halim', 'Situmorang', 'Wibowo', 'Anggraini', 'Permana', 'Susanto', 'Maharani', 'Tanjung', 'Lubis'];
    const STREETS = ['Melati', 'Kenanga', 'Cempaka', 'Flamboyan', 'Anggrek', 'Dahlia', 'Teratai', 'Seroja', 'Kamboja', 'Bougenvil'];

    function randDigits(rng, n) {
        let s = '';
        for (let i = 0; i < n; i++) s += Math.floor(rng() * 10);
        return s;
    }

    // Ganti digit di template dengan digit baru, pemisah (spasi, titik, strip, +) tetap.
    function fillDigits(template, digits) {
        let i = 0;
        return template.replace(/\d/g, () => (i < digits.length ? digits[i++] : '0'));
    }

    function nextCount(session, type) {
        session.fakeCount[type] = (session.fakeCount[type] || 0) + 1;
        return session.fakeCount[type];
    }

    const FAKE = {
        // Kode provinsi 99 tidak ada, jadi NIK palsu tidak mungkin milik orang sungguhan.
        nik: (v, s) => '99' + randDigits(s.rng, 14),
        npwp: (v, s) => fillDigits(v, '00' + randDigits(s.rng, Math.max(0, digitsOf(v).length - 2))),
        // Disimpan dalam format nasional (0800...), lalu dicetak sesuai format asli tiap kemunculan.
        phone: (v, s) => '0800' + randDigits(s.rng, Math.max(0, normalizeKey('phone', v).length - 4)),
        card: (v, s) => fillDigits(v, '0000' + randDigits(s.rng, Math.max(0, digitsOf(v).length - 4))),
        account: (v, s) => fillDigits(v, '000' + randDigits(s.rng, Math.max(0, digitsOf(v).length - 3))),
        passport: (v, s) => v.replace(/[A-Za-z]/g, 'X').replace(/\d/g, () => String(Math.floor(s.rng() * 10))),
        email: (v, s) => 'pengguna' + nextCount(s, 'email') + '@example.com',
        name: (v, s) => {
            const n = nextCount(s, 'name') - 1;
            const first = FIRST_NAMES[(n + s.nameOffset) % FIRST_NAMES.length];
            const last = LAST_NAMES[(Math.floor(n / FIRST_NAMES.length) + n + s.nameOffset) % LAST_NAMES.length];
            const extra = n >= FIRST_NAMES.length * LAST_NAMES.length ? ' ' + (Math.floor(n / 400) + 1) : '';
            const fake = (v.trim().split(/\s+/).length > 1 ? first + ' ' + last : first) + extra;
            return v === v.toUpperCase() && /[A-Z]/.test(v) ? fake.toUpperCase() : fake;
        },
        address: (v, s) => {
            const n = nextCount(s, 'address') - 1;
            return 'Jl. ' + STREETS[(n + s.streetOffset) % STREETS.length] + ' No. ' + (1 + Math.floor(s.rng() * 99)) + ', Kota Contoh';
        },
        dob: v => {
            const year = /(?:19|20)\d{2}/.exec(v);
            const place = /^[^\d,]+,/.test(v.trim()) ? 'Kota Contoh, ' : '';
            return place + '01-01-' + (year ? year[0] : '1990');
        },
    };

    /**
     * Samarkan satu nilai.
     * @param {string} type jenis data (lihat TYPES)
     * @param {string} value nilai asli
     * @param {'partial'|'label'|'fake'} mode
     * @param {object} session dari createSession()
     */
    function maskValue(type, value, mode, session) {
        const v = String(value);
        if (!v.trim()) return v;
        const key = type + '|' + normalizeKey(type, v);
        if (mode === 'label') {
            if (!session.labels.has(key)) {
                session.labelCount[type] = (session.labelCount[type] || 0) + 1;
                session.labels.set(key, '[' + TYPES[type].tag + '_' + session.labelCount[type] + ']');
            }
            return session.labels.get(key);
        }
        if (mode === 'fake') {
            if (!session.fakes.has(key)) session.fakes.set(key, FAKE[type](v, session));
            const fake = session.fakes.get(key);
            if (type === 'phone') {
                // Nomor yang sama dalam format berbeda (0812... / +62 812...) tetap konsisten.
                return fillDigits(v, digitsOf(v).startsWith('62') ? '62' + fake.slice(1) : fake);
            }
            return fake;
        }
        return PARTIAL[type](v);
    }

    /**
     * Ganti setiap temuan di teks.
     * @returns {{text: string, items: {type,start,end,value,key,replacement}[]}}
     */
    function maskText(text, detections, mode, session) {
        let out = '';
        let cursor = 0;
        const items = [];
        detections
            .slice()
            .sort((a, b) => a.start - b.start)
            .forEach(d => {
                if (d.start < cursor) return;
                const replacement = maskValue(d.type, d.value, mode, session);
                out += text.slice(cursor, d.start) + replacement;
                cursor = d.end;
                items.push(Object.assign({}, d, { replacement }));
            });
        return { text: out + text.slice(cursor), items };
    }

    // ------------------------------------------------------------------
    // CSV
    // ------------------------------------------------------------------
    function detectDelimiter(text) {
        const firstLine = text.split(/\r?\n/, 1)[0] || '';
        let best = ',';
        let bestCount = 0;
        [',', ';', '\t', '|'].forEach(delim => {
            let count = 0;
            let quoted = false;
            for (const ch of firstLine) {
                if (ch === '"') quoted = !quoted;
                else if (ch === delim && !quoted) count++;
            }
            if (count > bestCount) {
                best = delim;
                bestCount = count;
            }
        });
        return best;
    }

    /** Parser CSV (RFC 4180): mendukung tanda kutip, koma/titik koma/tab, dan baris baru di dalam sel. */
    function parseCSV(input) {
        let text = String(input);
        if (text.charCodeAt(0) === 0xfeff) text = text.slice(1);
        const delimiter = detectDelimiter(text);
        const rows = [];
        let row = [];
        let field = '';
        let quoted = false;
        for (let i = 0; i < text.length; i++) {
            const ch = text[i];
            if (quoted) {
                if (ch === '"') {
                    if (text[i + 1] === '"') {
                        field += '"';
                        i++;
                    } else {
                        quoted = false;
                    }
                } else {
                    field += ch;
                }
            } else if (ch === '"' && field === '') {
                quoted = true;
            } else if (ch === delimiter) {
                row.push(field);
                field = '';
            } else if (ch === '\n') {
                row.push(field);
                rows.push(row);
                row = [];
                field = '';
            } else if (ch !== '\r') {
                field += ch;
            }
        }
        if (field !== '' || row.length > 0) {
            row.push(field);
            rows.push(row);
        }
        return { rows, delimiter };
    }

    function toCSV(rows, delimiter) {
        const delim = delimiter || ',';
        const needsQuote = new RegExp('["\\r\\n' + (delim === '\t' ? '\\t' : escapeRe(delim)) + ']');
        return rows
            .map(row => row.map(cell => {
                const v = cell === null || cell === undefined ? '' : String(cell);
                return needsQuote.test(v) ? '"' + v.replace(/"/g, '""') + '"' : v;
            }).join(delim))
            .join('\r\n') + '\r\n';
    }

    const HEADER_RULES = [
        ['email', /\b(e ?mail|surel)\b/],
        ['nik', /\b(nik|ktp|nomor induk kependudukan)\b/],
        ['npwp', /\bnpwp\b/],
        ['passport', /\b(paspor|passport)\b/],
        ['card', /\b(kartu|card|cc)\b/],
        ['account', /\b(rekening|rek|norek|bank account|account number)\b/],
        ['phone', /\b(hp|telp|telepon|tlp|phone|mobile|whatsapp|wa|handphone|ponsel)\b/],
        ['dob', /\b(lahir|dob|birth|birthdate|ttl)\b/],
        ['address', /\b(alamat|address|domisili)\b/],
        ['name', /\b(nama|name|fullname|pelanggan|customer|klien|client|penerima|pemilik)\b/],
    ];
    const NAME_HEADER_EXCLUDE = /\b(id|kode|code|no|nomor|produk|product|barang|item|perusahaan|company|toko|store|kota|city|bank|jalan|file|user ?name|username)\b/;

    function normalizeHeader(header) {
        return String(header)
            .replace(/([a-z])([A-Z])/g, '$1 $2')
            .toLowerCase()
            .replace(/[^a-z0-9]+/g, ' ')
            .trim();
    }

    /**
     * Tebak jenis data sebuah kolom dari nama kolom, lalu dari isinya.
     * @returns {{type: string|null, source: 'header'|'content'|null}}
     */
    function classifyColumn(header, values, options) {
        const enabled = new Set((options && options.types) || TYPE_ORDER);
        const h = normalizeHeader(header);
        for (const [type, rule] of HEADER_RULES) {
            if (!enabled.has(type) || !rule.test(h)) continue;
            if (type === 'name' && NAME_HEADER_EXCLUDE.test(h)) continue;
            return { type, source: 'header' };
        }
        const sample = values.filter(v => v && String(v).trim()).slice(0, 200);
        if (sample.length === 0) return { type: null, source: null };
        const counts = {};
        sample.forEach(value => {
            const v = String(value).trim();
            const found = detect(v, options).find(d => d.end - d.start >= v.length * 0.8);
            if (found) counts[found.type] = (counts[found.type] || 0) + 1;
        });
        const top = Object.keys(counts).sort((a, b) => counts[b] - counts[a])[0];
        if (top && counts[top] / sample.length >= 0.6) return { type: top, source: 'content' };
        return { type: null, source: null };
    }

    /**
     * Samarkan isi CSV.
     * @param {string[][]} rows baris pertama = header
     * @param {{action: 'keep'|'scan'|'mask'|'drop', type?: string}[]} plans satu per kolom
     */
    function maskCSV(rows, plans, mode, session, options) {
        if (rows.length === 0) return { rows: [], masked: 0 };
        const width = Math.max.apply(null, rows.map(r => r.length));
        const planAt = c => plans[c] || { action: 'scan' };
        const keepCol = c => planAt(c).action !== 'drop';
        let masked = 0;
        const out = rows.map((row, r) => {
            const next = [];
            for (let c = 0; c < width; c++) {
                if (!keepCol(c)) continue;
                const value = row[c] === undefined ? '' : row[c];
                const plan = planAt(c);
                if (r === 0 || plan.action === 'keep' || !String(value).trim()) {
                    next.push(value);
                } else if (plan.action === 'mask' && plan.type) {
                    next.push(maskValue(plan.type, value, mode, session));
                    masked++;
                } else {
                    const found = detect(String(value), options);
                    if (found.length) masked++;
                    next.push(found.length ? maskText(String(value), found, mode, session).text : value);
                }
            }
            return next;
        });
        return { rows: out, masked };
    }

    return {
        TYPES,
        TYPE_ORDER,
        FAMILIES,
        detect,
        maskValue,
        maskText,
        createSession,
        parseCSV,
        toCSV,
        classifyColumn,
        maskCSV,
        isValidNik,
        luhnValid,
        normalizeKey,
    };
});
