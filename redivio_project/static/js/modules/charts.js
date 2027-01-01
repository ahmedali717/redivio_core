// Graphs for the Brand UI. No library: small Vue render functions, coloured by CSS
// (section "11. GRAPHS" of redivio_cozy.css). They only draw figures the page already has.
//   <rv-line>     this period against the one before it
//   <rv-columns>  monthly columns, split by channel
//   <rv-flow>     from revenue down to net profit
//   <rv-split>    one bar cut into parts, with its key
// Pictures of the real thing, used where a ring used to be:
//   <rv-bins>     a rack with every storage bin on it, full or free
//   <rv-coins>    money as two stacks of coins, 10% a coin
//   <rv-paper>    a contract, its lines coloured by what is held back or waiting
//   <rv-channels> cartons, a cash register and a phone, each filled to its channel's share
// Colours are fixed per entity: 1 = blue, 2 = ink, 3 = grey. Light grey = "before" or "taken away".
const { h } = Vue;

const num = v => Number(v) || 0;

/* One tooltip for every graph. Text goes in with textContent, never as HTML. */
let tip;
function showTip(ev, title, rows) {
    if (!tip) {
        tip = document.createElement('div');
        tip.className = 'rv-tip';
        tip.setAttribute('aria-hidden', 'true');
        document.body.appendChild(tip);
    }
    tip.replaceChildren();
    if (title) {
        const t = document.createElement('div');
        t.className = 'rv-tip-title';
        t.textContent = title;
        tip.appendChild(t);
    }
    rows.forEach(r => {
        const row = document.createElement('div');
        row.className = 'rv-tip-row';
        const key = document.createElement('i');
        key.className = 'rv-c' + (r.c || 0);
        const val = document.createElement('b');
        val.textContent = r.text;
        const name = document.createElement('span');
        name.textContent = r.name || '';
        row.append(key, val, name);
        tip.appendChild(row);
    });
    const box = ev.currentTarget.getBoundingClientRect();
    const byMouse = ev.type.startsWith('pointer');
    const x = byMouse ? ev.clientX : box.left + box.width / 2;
    const y = byMouse ? ev.clientY : box.top;
    const w = tip.offsetWidth, hgt = tip.offsetHeight;
    tip.style.left = Math.max(8, Math.min(innerWidth - w - 8, x - w / 2)) + 'px';
    tip.style.top = (y - hgt - 14 < 8 ? y + 18 : y - hgt - 14) + 'px';
    tip.classList.add('is-on');
}
function hideTip() { if (tip) tip.classList.remove('is-on'); }
function tipEvents(title, rows) {
    const show = ev => showTip(ev, title, rows);
    return { onPointermove: show, onPointerleave: hideTip, onFocus: show, onBlur: hideTip };
}
const said = (title, rows) => (title ? title + ': ' : '') + rows.map(r => `${r.name} ${r.text}`).join(', ');

/* A smooth curve through the given points. It never goes above or below the two real figures it joins
   (monotone cubic, Fritsch-Carlson). `d` is the path, `y(x)` is the height of the curve at x. */
function curve(pts) {
    const f = v => v.toFixed(2), n = pts.length;
    const run = [], rise = [], lean = [];
    for (let i = 0; i < n - 1; i++) {
        run[i] = pts[i + 1][0] - pts[i][0];
        rise[i] = run[i] ? (pts[i + 1][1] - pts[i][1]) / run[i] : 0;
    }
    for (let i = 0; i < n; i++) {
        const a = rise[i - 1] ?? rise[i], b = rise[i] ?? a;
        lean[i] = a * b <= 0 ? 0 : Math.sign(a) * Math.min(Math.abs(a + b) / 2, 3 * Math.abs(a), 3 * Math.abs(b));
    }
    const part = i => [pts[i][1], pts[i][1] + lean[i] * run[i] / 3, pts[i + 1][1] - lean[i + 1] * run[i] / 3, pts[i + 1][1]];
    let d = n ? `M${f(pts[0][0])} ${f(pts[0][1])}` : '';
    for (let i = 0; i < n - 1; i++) {
        const [, c1, c2, y1] = part(i), x0 = pts[i][0];
        d += `C${f(x0 + run[i] / 3)} ${f(c1)} ${f(x0 + run[i] * 2 / 3)} ${f(c2)} ${f(x0 + run[i])} ${f(y1)}`;
    }
    const y = x => {
        for (let i = 0; i < n - 1; i++) {
            const t = run[i] ? (x - pts[i][0]) / run[i] : 0;
            if (t < -1e-6 || t > 1 + 1e-6) continue;
            const [a, b, c, e] = part(i), u = 1 - t;
            return u * u * u * a + 3 * u * u * t * b + 3 * u * t * t * c + t * t * t * e;
        }
        return n ? pts[0][1] : 100;
    };
    return { d, y };
}
/* A month has 31 days, and a line that bends at each of them looks rough. Long periods are drawn through
   about ten of the real figures, first and last included. The tooltip still gives every day its exact figure. */
function knots(pts) {
    const every = Math.max(1, Math.round(pts.length / 10));
    return pts.filter((_, i) => i % every === 0 || i === pts.length - 1);
}

/* Two thin lines: this period in blue with a dot at its last point, the one before in grey. */
const RvLine = {
    props: { current: { type: Array, default: () => [] }, previous: { type: Array, default: () => [] }, names: { type: Array, default: () => ['', ''] }, format: Function, label: String, note: String },
    data: () => ({ at: null }),
    beforeUnmount: hideTip,
    methods: {
        point(i, ev) {
            this.at = i;
            const c = this.current[i], p = this.previous[i], rows = [];
            if (c) rows.push({ name: this.names[0] + ' · ' + c.name, text: this.format(c.value), c: 1 });
            if (p) rows.push({ name: this.names[1] + ' · ' + p.name, text: this.format(p.value), c: 0 });
            showTip(ev, '', rows);
        },
        leave() { this.at = null; hideTip(); }
    },
    render() {
        const cur = this.current, old = this.previous, n = Math.max(cur.length, old.length);
        const rtl = document.documentElement.dir === 'rtl';
        const top = Math.max(1, ...cur.map(p => num(p.value)), ...old.map(p => num(p.value))) * 1.06;
        const x = i => { const v = n > 1 ? i / (n - 1) * 100 : 50; return rtl ? 100 - v : v; };
        const y = v => 100 - Math.max(0, num(v)) / top * 100;
        const shape = list => curve(knots(list.map((p, i) => [x(i), y(p.value)])));
        const now = shape(cur), before = shape(old);
        const line = (list, form, cls) => list.length > 1 && h('path', { class: cls, d: form.d, 'vector-effect': 'non-scaling-stroke' });
        const dot = (p, form, i, cls) => p && h('i', { class: ['rv-line-dot', cls], style: { left: x(i) + '%', top: form.y(x(i)) + '%' } });
        const last = cur.length - 1;
        const cells = Math.min(12, Math.max(1, n - 1));
        const find = ev => {
            const b = ev.currentTarget.getBoundingClientRect();
            const k = (ev.clientX - b.left) / b.width;
            this.point(Math.max(0, Math.min(n - 1, Math.round((rtl ? 1 - k : k) * (n - 1)))), ev);
        };
        const step = ev => {
            const go = { ArrowRight: rtl ? -1 : 1, ArrowLeft: rtl ? 1 : -1 }[ev.key];
            if (!go) return;
            ev.preventDefault();
            this.point(Math.max(0, Math.min(n - 1, (this.at ?? last) + go)), ev);
        };
        const nowAt = n > 1 ? last / (n - 1) : 1;
        return h('div', { class: 'rv-chart rv-line', role: 'group', 'aria-label': this.label }, [
            h('div', {
                class: 'rv-line-plot', style: { '--cells': cells }, tabindex: 0, role: 'img', 'aria-label': `${this.label}. ${this.names[0]}: ${last >= 0 ? this.format(cur[last].value) : 0}`,
                onPointermove: n ? find : undefined, onPointerleave: this.leave, onFocus: ev => last >= 0 && this.point(last, ev), onBlur: this.leave, onKeydown: step
            }, [
                h('svg', { viewBox: '0 0 100 100', preserveAspectRatio: 'none', 'aria-hidden': 'true' }, [line(old, before, 'rv-line-old'), line(cur, now, 'rv-line-now')]),
                this.at !== null && h('i', { class: 'rv-line-cross', style: { left: x(this.at) + '%' } }),
                this.at !== null && dot(old[this.at], before, this.at, 'is-old'),
                dot(cur[this.at !== null && cur[this.at] ? this.at : last], now, this.at !== null && cur[this.at] ? this.at : last, 'is-now')
            ]),
            h('div', { class: 'rv-line-axis', 'aria-hidden': 'true' }, cur.length ? [
                h('span', cur[0].name),
                last > 0 && nowAt > 0.12 && nowAt < 0.88 && h('b', { style: { insetInlineStart: nowAt * 100 + '%' } }, cur[last].name),
                last > 0 && nowAt >= 0.88 && h('span', { class: 'is-now' }, cur[last].name)
            ] : [])
        ]);
    }
};

/* Columns stand close together; each carries its own total, so there is no scale beside them. */
const RvColumns = {
    props: { rows: { type: Array, default: () => [] }, format: Function, label: String },
    beforeUnmount: hideTip,
    render() {
        const top = Math.max(1, ...this.rows.map(r => num(r.total)));
        const brief = new Intl.NumberFormat(document.documentElement.dir === 'rtl' ? 'ar-EG' : 'en', { notation: 'compact', maximumFractionDigits: 1 }); // narrow screens
        return h('div', { class: 'rv-chart rv-cols', role: 'group', 'aria-label': this.label }, this.rows.map((r, i) => {
            const parts = r.parts.map((p, c) => ({ ...p, c: c + 1, text: this.format(num(p.value)) }));
            const shown = parts.filter(p => num(p.value) > 0);
            return h('div', { key: r.key, class: 'rv-col', tabindex: 0, role: 'img', 'aria-label': said(r.name, parts), ...tipEvents(r.name, parts) }, [
                h('div', { class: 'rv-col-slot' }, [
                    h('div', { class: 'rv-col-stack', style: { height: num(r.total) / top * 100 + '%', '--i': i } }, [
                        h('span', { class: 'rv-col-total', 'data-brief': brief.format(num(r.total)) }, [h('span', r.text)]),
                        ...shown.reverse().map(p => h('i', { key: p.name, class: 'rv-c' + p.c, style: { flexGrow: num(p.value) } }))
                    ])
                ]),
                h('span', { class: 'rv-col-name' }, r.name)
            ]);
        }));
    }
};

const RvFlow = {
    props: { steps: { type: Array, default: () => [] }, format: Function, label: String },
    beforeUnmount: hideTip,
    render() {
        let run = 0;
        const bars = this.steps.map(s => {
            const v = num(s.value);
            if (s.minus) { const from = run; run -= v; return { ...s, a: run, b: from }; }
            run = v;
            return { ...s, a: 0, b: v };
        });
        const lo = Math.min(0, ...bars.map(b => Math.min(b.a, b.b)));
        const hi = Math.max(1, ...bars.map(b => Math.max(b.a, b.b)));
        const at = v => (v - lo) / (hi - lo) * 100;
        return h('div', { class: 'rv-chart rv-flow', role: 'group', 'aria-label': this.label }, bars.map((s, i) => {
            const rows = [{ name: s.name, text: (s.minus && num(s.value) ? '− ' : '') + this.format(num(s.value)), c: s.minus ? 0 : 1 }];
            const a = at(Math.min(s.a, s.b)), b = at(Math.max(s.a, s.b));
            return h('div', { key: s.name, class: 'rv-flow-row', tabindex: 0, role: 'img', 'aria-label': said('', rows), ...tipEvents('', rows) }, [
                h('span', { class: 'rv-flow-name' }, s.name),
                h('span', { class: 'rv-flow-track' }, [
                    h('i', { class: ['rv-c' + (s.minus ? 0 : 1), !num(s.value) && 'is-zero'], style: { insetInlineStart: a + '%', width: b - a + '%', '--i': i } })
                ]),
                h('span', { class: 'rv-flow-val' }, rows[0].text)
            ]);
        }));
    }
};

const RvSplit = {
    props: { parts: { type: Array, default: () => [] }, total: Number, format: Function, label: String },
    beforeUnmount: hideTip,
    render() {
        const all = this.parts.map((p, i) => ({ ...p, c: i + 1, value: num(p.value) }));
        const known = all.reduce((a, p) => a + Math.max(0, p.value), 0);
        const sum = Math.max(known, num(this.total)); // what the parts do not cover stays an empty track
        const pct = p => (sum ? p.value / sum * 100 : 0).toFixed(1) + '%';
        return h('div', { class: 'rv-chart rv-split', role: 'group', 'aria-label': this.label }, [
            h('div', { class: 'rv-split-bar' }, all.filter(p => p.value > 0).map(p => {
                const rows = [{ name: p.name, text: this.format(p.value), c: p.c }];
                return h('i', { key: p.name, class: 'rv-c' + p.c, style: { flexGrow: p.value }, tabindex: 0, role: 'img', 'aria-label': said('', rows), ...tipEvents('', rows) });
            }).concat(sum > known ? h('i', { key: 'rest', class: 'rv-rest', style: { flexGrow: sum - known } }) : [])),
            h('div', { class: 'rv-split-key' }, all.map(p => h('span', { key: p.name }, [h('i', { class: 'rv-c' + p.c }), p.name, h('b', pct(p))])))
        ]);
    }
};

/* A rack of storage bins. Each bin is drawn once and is full or free, as it is in the warehouse.
   Above 60 bins one drawing stands for a few of them, and the note under the rack says so. */
const RvBins = {
    props: { bins: { type: Array, default: () => [] }, total: Number, occupied: Number, words: { type: Object, default: () => ({}) }, label: String },
    beforeUnmount: hideTip,
    render() {
        const total = num(this.total), used = Math.min(total, num(this.occupied));
        const w = this.words, each = Math.max(1, Math.ceil(total / 60));
        const list = each === 1 && this.bins.length === total
            ? this.bins.map(b => ({ code: b.code, place: b.plant, full: b.full }))
            : Array.from({ length: Math.ceil(total / each) }, (_, i) => ({ code: '', full: i < Math.round(used / each) }));
        const count = list.length;
        const cols = count <= 4 ? 2 : count <= 9 ? 3 : count <= 16 ? 4 : count <= 36 ? 6 : 8;
        const named = count <= 9 && list.every(b => b.code);
        const rows = [];
        for (let i = 0; i < count; i += cols) rows.push(list.slice(i, i + cols));
        const bin = (b, i) => {
            const state = b.full ? w.full : w.free, rowsTip = [{ name: b.place || '', text: state, c: b.full ? 1 : 0 }];
            return h('div', { key: i, class: ['rv-bin', b.full ? 'is-full' : 'is-free'], style: { '--i': i }, tabindex: named ? 0 : undefined, role: 'img', 'aria-label': `${b.code} ${state}`.trim(), ...tipEvents(b.code, rowsTip) }, [
                h('svg', { viewBox: '0 0 88 62', 'aria-hidden': 'true' }, [
                    h('path', { class: 'rv-bin-back', d: 'M9 15H79a3 3 0 0 1 3 3V44H6V18a3 3 0 0 1 3-3Z' }),
                    b.full && h('g', { class: 'rv-bin-load' }, [
                        h('rect', { class: 'is-a', x: 14, y: 4, width: 30, height: 40, rx: 2 }), h('rect', { class: 'is-tape', x: 26, y: 4, width: 6, height: 11 }),
                        h('rect', { class: 'is-b', x: 47, y: 13, width: 27, height: 31, rx: 2 }), h('rect', { class: 'is-tape', x: 58, y: 13, width: 5, height: 9 })
                    ]),
                    h('path', { class: 'rv-bin-front', d: 'M5 32H83a2 2 0 0 1 2 2.3L81.4 57a3 3 0 0 1-3 2.6H9.6a3 3 0 0 1-3-2.6L3 34.3a2 2 0 0 1 2-2.3Z' }),
                    h('rect', { class: 'rv-bin-tag', x: 30, y: 40, width: 28, height: 11, rx: 2 })
                ]),
                named && h('span', { class: 'rv-bin-code' }, b.code)
            ]);
        };
        return h('div', { class: ['rv-chart rv-bins', named && 'is-named'], role: 'group', 'aria-label': this.label, style: { '--cols': cols } }, [
            h('div', { class: 'rv-rack' }, count ? rows.map((r, k) => h('div', { key: k, class: 'rv-shelf' }, r.map((b, i) => bin(b, k * cols + i)))) : h('div', { class: 'rv-shelf is-empty' }, w.none)),
            each > 1 && h('p', { class: 'rv-pic-note' }, (w.each || '').replace('{n}', each))
        ]);
    }
};

/* Money as two stacks of coins: the biggest part on one side, everything else on the other. */
const RvCoins = {
    props: { parts: { type: Array, default: () => [] }, note: String, label: String },
    beforeUnmount: hideTip,
    render() {
        const coin = (k, i) => h('g', { key: i, class: 'rv-coin', style: { '--i': i }, transform: `translate(0 ${-i * 11})` }, [
            h('path', { class: 'rv-coin-side', d: 'M4 118v9c0 5 15 9 34 9s34-4 34-9v-9Z' }), h('ellipse', { class: 'rv-coin-top', cx: 38, cy: 118, rx: 34, ry: 9 }), h('ellipse', { class: 'rv-coin-in', cx: 38, cy: 118, rx: 23, ry: 5.5 })
        ]);
        return h('div', { class: 'rv-chart rv-coins', role: 'group', 'aria-label': this.label }, [
            h('div', { class: 'rv-coins-row' }, this.parts.map((p, i) => {
                const pct = num(p.pct), k = pct > 0 ? Math.max(1, Math.round(pct / 10)) : 0, rows = [{ name: p.name, text: pct + '%', c: i + 1 }];
                return h('div', { key: i, class: ['rv-stack', 'is-' + (i + 1)], tabindex: 0, role: 'img', 'aria-label': said('', rows), ...tipEvents('', rows) }, [
                    h('svg', { viewBox: '0 0 76 140', 'aria-hidden': 'true' }, [h('ellipse', { class: 'rv-coin-floor', cx: 38, cy: 129, rx: 36, ry: 9 }), ...Array.from({ length: k }, (_, j) => coin(k, j))])
                ]);
            })),
            this.note && h('p', { class: 'rv-pic-note' }, this.note)
        ]);
    }
};

/* A contract. Its ten lines are the whole value; coloured lines are the parts named beside it. */
const RvPaper = {
    props: { total: Number, parts: { type: Array, default: () => [] }, rest: String, format: Function, label: String },
    beforeUnmount: hideTip,
    render() {
        const total = num(this.total);
        const all = this.parts.map(p => ({ ...p, share: total > 0 ? Math.min(1, num(p.value) / total) : 0 }));
        const rows = [{ name: this.rest, text: this.format(total), c: 2 }, ...all.map(p => ({ name: p.name, text: this.format(num(p.value)), c: p.c }))];
        const lines = [], long = [92, 92, 70, 92, 92, 84, 92, 92, 92, 54], length = long.reduce((a, b) => a + b, 0);
        let from = 0;
        const cuts = all.filter(p => p.share > 0).map(p => { const a = from; from = Math.min(1, from + p.share); return { c: p.c, a: a * length, b: from * length }; });
        let run = 0;
        long.forEach((len, i) => {
            const y = 40 + i * 10;
            lines.push(h('rect', { key: 'l' + i, class: total > 0 ? 'rv-c2' : 'rv-c0', x: 20, y, width: len, height: 4, rx: 2 }));
            cuts.forEach((c, j) => {
                const a = Math.max(c.a, run), b = Math.min(c.b, run + len);
                if (b > a) lines.push(h('rect', { key: i + '-' + j, class: 'rv-c' + c.c, x: 20 + a - run, y, width: b - a, height: 4, rx: 2 }));
            });
            run += len;
        });
        return h('div', { class: 'rv-chart rv-paper', role: 'img', tabindex: 0, 'aria-label': said(this.label, rows), ...tipEvents('', rows) }, [
            h('svg', { viewBox: '0 0 132 172', 'aria-hidden': 'true' }, [
                h('path', { class: 'rv-paper-page', d: 'M10 4H98L128 34V162a6 6 0 0 1-6 6H10a6 6 0 0 1-6-6V10a6 6 0 0 1 6-6Z' }),
                h('path', { class: 'rv-paper-fold', d: 'M98 4V28a6 6 0 0 0 6 6H128Z' }),
                h('rect', { class: 'rv-paper-head', x: 20, y: 20, width: 46, height: 7, rx: 3.5 }),
                h('g', { class: 'rv-paper-lines' }, lines),
                h('path', { class: 'rv-paper-sign', d: 'M22 156c5-9 9-10 9-5s-3 6 1 3 7-7 8-3-1 5 3 3 8-4 13-2' }),
                h('circle', { class: 'rv-paper-seal', cx: 102, cy: 149, r: 9 }), h('path', { class: 'rv-paper-tick', d: 'm98 149 3 3 5.5-6' })
            ])
        ]);
    }
};

/* One picture per sales channel: cartons on a pallet (B2B), a cash register (POS), a phone with a cart (E-Commerce).
   All stand from y 14 to y 84, so the same share always fills to the same height. */
const box = (x, y, w, hgt, r) => `M${x + r} ${y}h${w - 2 * r}a${r} ${r} 0 0 1 ${r} ${r}v${hgt - 2 * r}a${r} ${r} 0 0 1-${r} ${r}h-${w - 2 * r}a${r} ${r} 0 0 1-${r}-${r}v-${hgt - 2 * r}a${r} ${r} 0 0 1 ${r}-${r}Z`;
const CHANNEL_ART = {
    b2b: {
        shape: box(27, 14, 34, 30, 3) + box(9, 46, 34, 30, 3) + box(45, 46, 34, 30, 3) + box(6, 78, 76, 6, 2),
        marks: 'M44 14v10M26 46v10M62 46v10M33 37h8M15 69h8M51 69h8'
    },
    pos: {
        shape: box(28, 14, 32, 16, 3) + 'M41 30h6v8h-6Z' + 'M20.300 38H67.700a3 3 0 0 1 2.900 2.200L77 62H11L17.400 40.200A3 3 0 0 1 20.300 38Z' + box(7, 62, 74, 22, 3),
        marks: 'M35 22h18M28 46h4M38 46h4M48 46h4M58 46h4M26 54h4M37 54h4M49 54h4M60 54h4M37 73h14'
    },
    ecommerce: {
        shape: box(23, 14, 42, 70, 7),
        marks: 'M40 20h8M39 78h10M33 39h3.500l4 16.500h13.500l3-11.500H38.200M41.800 62h1.400M51.800 62h1.400'
    }
};
const RvChannels = {
    props: { parts: { type: Array, default: () => [] }, format: Function, label: String },
    beforeUnmount: hideTip,
    render() {
        const all = this.parts.map((p, i) => ({ ...p, c: (i % 3) + 1, value: Math.max(0, num(p.value)) })), total = all.reduce((a, p) => a + p.value, 0);
        return h('div', { class: 'rv-chart rv-chans', role: 'group', 'aria-label': this.label }, all.map((p, i) => {
            const art = CHANNEL_ART[p.kind] || CHANNEL_ART.b2b, share = total ? p.value / total : 0, y = 84 - share * 70;
            const id = `rv-chan-${this.$.uid}-${i}`, level = { x: 0, y, width: 88, height: 85 - y }, rows = [{ name: p.name, text: this.format(p.value), c: p.c }];
            return h('div', { key: p.kind || p.name, class: 'rv-chan', tabindex: 0, role: 'img', 'aria-label': `${p.name} ${(share * 100).toFixed(1)}%`, ...tipEvents('', rows) }, [
                h('svg', { viewBox: '3 10 82 76', 'aria-hidden': 'true' }, [
                    h('clipPath', { id }, h('path', { d: art.shape })),
                    h('clipPath', { id: id + '-level' }, h('rect', level)),
                    h('path', { class: 'rv-chan-body', d: art.shape }),
                    h('path', { class: 'rv-chan-marks', d: art.marks }),
                    share > 0 && h('g', { class: ['rv-chan-fill', 'rv-c' + p.c], style: { '--i': i } }, [
                        h('g', { 'clip-path': `url(#${id})` }, h('rect', level)),
                        h('path', { class: 'rv-chan-marks', 'clip-path': `url(#${id}-level)`, d: art.marks })
                    ]),
                    h('path', { class: 'rv-chan-line', d: art.shape })
                ]),
                h('b', (share * 100).toFixed(1) + '%')
            ]);
        }));
    }
};

export const chartComponents = { RvLine, RvColumns, RvFlow, RvSplit, RvBins, RvCoins, RvPaper, RvChannels };
