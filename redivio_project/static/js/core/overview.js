// The overview at the top of a list page: a few figures, worked out from the lists the app has
// already loaded. Nothing here asks the server for anything or changes any data.
//   <rv-overview :items="overview('orders')"></rv-overview>
// An item is { label, value, tone, note }. tone: 'ok' green, 'low' yellow, 'out' red, or none.
// A colour always comes with its note in words, so nobody has to read the colour alone.
const { h } = Vue;

const n = v => Number(v) || 0;
const sum = (list, get) => list.reduce((a, x) => a + n(get(x)), 0);
const up = v => String(v || '').toUpperCase();
const past = d => !!d && new Date(d) < new Date(new Date().toDateString());

export const RvOverview = {
    props: { items: { type: Array, default: () => [] }, label: String },
    render() {
        return h('section', { class: 'rv-over', 'aria-label': this.label }, this.items.map(it => h('div', { key: it.label, class: 'rv-over-cell' }, [
            h('span', { class: 'rv-over-label' }, it.label),
            h('b', { class: 'rv-over-value' }, String(it.value)),
            it.note ? h('span', { class: ['rv-over-note', it.tone && 'rv-is-' + it.tone] }, it.note) : null
        ])));
    }
};

export const overviewMethods = {
    /* How a percentage is doing. More is better. */
    rvHealth(pct, good = 80, fair = 50) {
        const v = n(pct);
        return v >= good ? 'ok' : v >= fair ? 'low' : 'out';
    },
    /* Badge of a figure that should be zero: count > 0 needs somebody, zero is fine. */
    rvTodo(count, tone = 'low', en = 'Action required', ar = 'يتطلب إجراء') {
        return n(count) > 0 ? { tone, word: this.isArabic ? ar : en } : { tone: 'ok', word: this.isArabic ? 'لا يوجد' : 'All clear' };
    },
    /* Badge of a percentage. "has" is false while there is nothing to measure yet. */
    rvScore(pct, has = true) {
        if (!has) return { tone: '', word: this.isArabic ? 'لا توجد بيانات' : 'No data yet' };
        const tone = this.rvHealth(pct), w = { ok: ['Optimal', 'ممتاز'], low: ['Review', 'للمراجعة'], out: ['Action required', 'يتطلب إجراء'] }[tone];
        return { tone, word: w[this.isArabic ? 1 : 0] };
    },
    /* How full the warehouse is. Less is better. */
    rvBinHealth(pct) {
        const v = n(pct), ar = this.isArabic;
        if (v >= 95) return { tone: 'out', word: ar ? 'ممتلئ تقريباً' : 'Almost full' };
        if (v >= 80) return { tone: 'low', word: ar ? 'يقترب من الامتلاء' : 'Filling up' };
        return { tone: 'ok', word: ar ? 'توجد مساحة' : 'Room to spare' };
    },

    overview(page) {
        const t = (en, ar) => (this.isArabic ? ar : en);
        const money = v => this.formatCurrency(n(v));
        const item = (label, value, tone, note) => ({ label, value, tone, note });
        // A count that should be zero: green when it is, otherwise the tone given
        const zero = (label, count, tone, bad, good) => item(label, count, n(count) ? tone : 'ok', n(count) ? bad : good);
        const clear = t('All clear', 'لا يوجد');
        const list = k => (Array.isArray(this[k]) ? this[k] : []);
        const live = l => l.filter(x => up(x.status) !== 'CANCELLED');

        switch (page) {
            case 'orders': {
                const s = this.soStats;
                return [
                    item(t('Value of all orders', 'قيمة كل الأوامر'), money(s.totalValue), '', t(`${s.totalCount} orders`, `${s.totalCount} أمر`)),
                    zero(t('Waiting to be confirmed', 'بانتظار التأكيد'), s.draftCount, 'low', t('Confirm these', 'تحتاج تأكيد'), clear),
                    zero(t('Waiting to be delivered', 'بانتظار التسليم'), s.confirmedCount, 'low', money(s.confirmedValue), clear),
                    item(t('Delivered', 'تم تسليمها'), s.shippedCount, 'ok', money(s.shippedValue))
                ];
            }
            case 'invoices':
            case 'bills': {
                const buy = page === 'bills';
                const all = live(list(buy ? 'purchaseInvoices' : 'salesInvoices'));
                const total = x => (buy ? x.grand_total : x.total_amount), left = x => Math.max(0, n(total(x)) - n(x.paid_amount));
                const open = all.filter(x => up(x.status) !== 'PAID' && left(x) > 0), late = open.filter(x => past(x.due_date));
                const paid = sum(all, x => x.paid_amount), sums = sum(all, total);
                return [
                    item(buy ? t('Billed to you', 'إجمالي الفواتير') : t('Invoiced', 'إجمالي الفواتير'), money(sums), '', t(`${all.length} ${buy ? 'bills' : 'invoices'}`, `${all.length} فاتورة`)),
                    item(buy ? t('Paid', 'المدفوع') : t('Collected', 'المحصّل'), money(paid), sums ? this.rvHealth(paid / sums * 100) : '', sums ? Math.round(paid / sums * 100) + '%' : ''),
                    item(buy ? t('Still to pay', 'المتبقي للدفع') : t('Still to collect', 'المتبقي للتحصيل'), money(sum(open, left)), open.length ? 'low' : 'ok', open.length ? t(`${open.length} open`, `${open.length} مفتوحة`) : clear),
                    item(t('Past the due date', 'تجاوزت الاستحقاق'), money(sum(late, left)), late.length ? 'out' : 'ok', late.length ? t(`${late.length} overdue`, `${late.length} متأخرة`) : clear)
                ];
            }
            case 'payments': {
                const all = live(list('paymentEntries')), of = k => all.filter(p => p.payment_type === k);
                const into = sum(of('RECEIVE'), p => p.paid_amount), out = sum(of('PAY'), p => p.paid_amount);
                return [
                    item(t('Money received', 'المقبوضات'), money(into), '', t(`${of('RECEIVE').length} receipts`, `${of('RECEIVE').length} سند`)),
                    item(t('Money paid out', 'المدفوعات'), money(out), '', t(`${of('PAY').length} payments`, `${of('PAY').length} سند`)),
                    item(t('Difference', 'الفرق'), money(into - out), all.length ? (into >= out ? 'ok' : 'low') : '', all.length ? (into >= out ? t('More in than out', 'الداخل أكثر') : t('More out than in', 'الخارج أكثر')) : ''),
                    zero(t('Not posted yet', 'لم ترحّل بعد'), all.filter(p => up(p.status) === 'DRAFT').length, 'low', t('Drafts', 'مسودات'), clear)
                ];
            }
            case 'customers': {
                const all = list('customers'), owe = all.filter(c => n(c.balance) > 0), top = [...owe].sort((a, b) => n(b.balance) - n(a.balance))[0];
                const over = all.filter(c => n(c.credit_limit) > 0 && n(c.balance) > n(c.credit_limit));
                return [
                    item(t('Customers', 'العملاء'), all.length),
                    item(t('Owed to you', 'مستحق لك'), money(sum(owe, c => c.balance)), owe.length ? 'low' : 'ok', owe.length ? t(`${owe.length} customers`, `${owe.length} عميل`) : clear),
                    item(t('Largest balance', 'أكبر رصيد'), money(top ? top.balance : 0), '', top ? top.name : ''),
                    zero(t('Over their credit limit', 'تجاوزوا حد الائتمان'), over.length, 'out', t('Needs action', 'يتطلب إجراء'), clear)
                ];
            }
            case 'vendors': {
                const s = this.vendorStats, coming = list('purchase_orders').filter(p => !['DRAFT', 'CANCELLED', 'RECEIVED', 'CLOSED'].includes(up(p.status)));
                return [
                    item(t('Vendors', 'الموردون'), s.totalCount, '', t(`${s.companiesCount} companies`, `${s.companiesCount} شركة`)),
                    item(t('You owe them', 'مستحق لهم'), money(s.totalPayable), s.vendorsWithDebt ? 'low' : 'ok', s.vendorsWithDebt ? t(`${s.vendorsWithDebt} vendors`, `${s.vendorsWithDebt} مورد`) : clear),
                    item(t('Orders on the way', 'أوامر في الطريق'), coming.length),
                    item(t('Late deliveries', 'توريدات متأخرة'), this.procurementDashboardStats.lateCount, this.procurementDashboardStats.lateCount ? 'out' : 'ok', this.procurementDashboardStats.lateCount ? t('Past the date', 'تجاوزت الموعد') : clear)
                ];
            }
            case 'ledger': {
                const all = list('glEntries').filter(e => !e.is_cancelled), d = sum(all, e => e.debit), c = sum(all, e => e.credit), gap = Math.abs(d - c);
                return [
                    item(t('Entries shown', 'الحركات المعروضة'), all.length),
                    item(t('Total debit', 'إجمالي المدين'), money(d)),
                    item(t('Total credit', 'إجمالي الدائن'), money(c)),
                    item(t('Difference', 'الفرق'), money(gap), gap < 0.01 ? 'ok' : 'low', gap < 0.01 ? t('Balanced', 'متوازن') : t('Not equal', 'غير متساوٍ'))
                ];
            }
            case 'eta': {
                const all = list('etaDocuments'), of = k => all.filter(d => up(d.eta_status) === k).length, bad = of('REJECTED'), sent = of('SUBMITTED') + of('VALID') + of('ACCEPTED');
                const wait = all.length - sent - bad;
                return [
                    item(t('Invoices', 'الفواتير'), all.length),
                    item(t('Sent to the tax authority', 'أُرسلت للضرائب'), sent, sent ? 'ok' : '', sent ? t('Done', 'تم') : ''),
                    zero(t('Not sent yet', 'لم تُرسل بعد'), wait, 'low', t('Send these', 'تحتاج إرسال'), clear),
                    zero(t('Rejected', 'مرفوضة'), bad, 'out', t('Fix and resend', 'صحّح وأعد الإرسال'), clear)
                ];
            }
            case 'finance': {
                const f = this.financeHub; if (!f) return [];
                const m = v => (this.maskAmt ? this.maskAmt(v) + ' ' + this.getCurrency() : money(v)), p = f.pnl;
                return [
                    item(t('Cash and banks', 'النقدية والبنوك'), m(f.treasury.total_liquidity), n(f.treasury.total_liquidity) > 0 ? 'ok' : 'out', n(f.treasury.total_liquidity) > 0 ? t('Available now', 'متاح الآن') : t('No money left', 'لا يوجد رصيد')),
                    item(t('Sales', 'المبيعات'), m(p.revenue)),
                    item(t('Net profit', 'صافي الربح'), m(p.net_profit), n(p.net_profit) >= 0 ? 'ok' : 'out', n(p.net_profit) >= 0 ? t(`${p.profit_margin_pct}% of sales`, `${p.profit_margin_pct}% من المبيعات`) : t('Loss', 'خسارة')),
                    item(t('Customers owe you', 'مستحق على العملاء'), m(f.balances.receivables), n(f.balances.receivables) ? 'low' : 'ok', n(f.balances.receivables) ? t('To collect', 'للتحصيل') : clear)
                ];
            }
            case 'projects': {
                const all = list('projects'), on = all.filter(p => !['COMPLETED', 'CANCELLED', 'HANDED_OVER'].includes(up(p.status)));
                const avg = all.length ? Math.round(sum(all, p => Math.min(100, n(p.progress_percent))) / all.length) : 0;
                const est = sum(all, p => p.estimated_cost), act = sum(all, p => p.actual_cost);
                return [
                    item(t('Projects', 'المشاريع'), all.length, '', t(`${on.length} running`, `${on.length} جارٍ`)),
                    item(t('Value', 'القيمة'), money(sum(all, p => p.contract_value))),
                    item(t('Average progress', 'متوسط الإنجاز'), avg + '%'),
                    item(t('Spent of the planned cost', 'المنصرف من التكلفة'), (est ? Math.round(act / est * 100) : 0) + '%', est ? (act > est ? 'out' : act > est * 0.9 ? 'low' : 'ok') : '', est ? (act > est ? t('Over budget', 'تجاوز الميزانية') : act > est * 0.9 ? t('Close to budget', 'قرب الميزانية') : t('Within budget', 'ضمن الميزانية')) : '')
                ];
            }
            case 'contracts': {
                const all = live(list('jobContracts')), main = all.filter(c => c.contract_type === 'MAIN');
                return [
                    item(t('Contracts', 'العقود'), all.length),
                    item(t('With clients', 'مع العملاء'), money(sum(main, c => c.total_amount)), '', t(`${main.length} contracts`, `${main.length} عقد`)),
                    item(t('With subcontractors', 'مع مقاولي الباطن'), money(sum(all.filter(c => c.contract_type !== 'MAIN'), c => c.total_amount)), '', t(`${all.length - main.length} contracts`, `${all.length - main.length} عقد`)),
                    item(t('Running now', 'سارية الآن'), all.filter(c => up(c.status) === 'ACTIVE').length)
                ];
            }
            case 'cost_sheets': {
                const all = list('costSheets'), est = sum(all, c => c.estimated_total_cost), act = sum(all, c => c.actual_total_cost);
                return [
                    item(t('Cost sheets', 'المقايسات'), all.length),
                    item(t('Planned cost', 'التكلفة المخططة'), money(est)),
                    item(t('Spent so far', 'المنصرف حتى الآن'), money(act), est ? (act > est ? 'out' : 'ok') : '', est ? (act > est ? t('Over plan', 'تجاوز المخطط') : t('Within plan', 'ضمن المخطط')) : ''),
                    item(t('Selling price', 'سعر البيع'), money(sum(all, c => c.contract_selling_price)))
                ];
            }
            case 'fabrication': {
                const all = live(list('fabricationOrders')), done = all.filter(o => ['READY', 'DELIVERED'].includes(up(o.status)));
                const late = all.filter(o => !done.includes(o) && past(o.target_date));
                return [
                    item(t('Workshop orders', 'أوامر الورشة'), all.length, '', t(`${list('manufacturingOrders').length} production orders`, `${list('manufacturingOrders').length} أمر إنتاج`)),
                    item(t('In production', 'قيد التصنيع'), all.filter(o => up(o.status) === 'IN_PRODUCTION').length),
                    item(t('Ready or delivered', 'جاهز أو مُسلّم'), done.length, done.length ? 'ok' : '', done.length ? t('Done', 'تم') : ''),
                    zero(t('Late', 'متأخرة'), late.length, 'out', t('Past the target date', 'تجاوزت الموعد'), clear)
                ];
            }
            case 'abstracts': {
                const all = list('contractAbstracts'), of = (...k) => all.filter(a => k.includes(up(a.status))), net = l => money(sum(l, a => a.net_payable_amount));
                const wait = of('DRAFT', 'SUBMITTED'), ok = of('APPROVED', 'INVOICED');
                return [
                    item(t('Payment certificates', 'المستخلصات'), all.length, '', net(all)),
                    zero(t('Waiting for approval', 'بانتظار الاعتماد'), wait.length, 'low', net(wait), clear),
                    item(t('Approved, not paid yet', 'معتمدة ولم تُدفع'), ok.length, ok.length ? 'low' : 'ok', ok.length ? net(ok) : clear),
                    item(t('Paid', 'مدفوعة'), of('PAID').length, of('PAID').length ? 'ok' : '', of('PAID').length ? net(of('PAID')) : '')
                ];
            }
            case 'checks': {
                const all = live(list('checkTransactions')), of = (...k) => all.filter(c => k.includes(up(c.status))), amt = l => money(sum(l, c => c.amount));
                const open = of('HELD', 'DEPOSITED'), bad = of('BOUNCED');
                return [
                    item(t('Checks', 'الشيكات'), all.length, '', amt(all)),
                    zero(t('Not collected yet', 'لم تُحصّل بعد'), open.length, 'low', amt(open), clear),
                    item(t('Collected', 'تم التحصيل'), of('COLLECTED').length, of('COLLECTED').length ? 'ok' : '', of('COLLECTED').length ? amt(of('COLLECTED')) : ''),
                    zero(t('Bounced', 'مرتدة'), bad.length, 'out', amt(bad), clear)
                ];
            }
            case 'custody': {
                const all = list('siteCustodies'), given = sum(all, c => c.assigned_amount), spent = sum(all, c => c.spent_amount);
                return [
                    item(t('Site cash boxes', 'عهد المواقع'), all.length, '', t(`${all.filter(c => up(c.status) === 'ACTIVE').length} open`, `${all.filter(c => up(c.status) === 'ACTIVE').length} مفتوحة`)),
                    item(t('Given out', 'المصروف كعهد'), money(given)),
                    item(t('Spent', 'المنصرف'), money(spent), given ? (spent > given ? 'out' : 'ok') : '', given ? Math.round(spent / given * 100) + '%' : ''),
                    item(t('Left', 'المتبقي'), money(sum(all, c => c.remaining_balance)))
                ];
            }
            case 'payment_requests': {
                const all = list('paymentRequests'), of = (...k) => all.filter(r => k.includes(up(r.status))), amt = l => money(sum(l, r => r.amount));
                const wait = of('PENDING_ENGINEER', 'PENDING_PM');
                return [
                    item(t('Requests', 'الطلبات'), all.length, '', amt(all)),
                    zero(t('Waiting for approval', 'بانتظار الاعتماد'), wait.length, 'low', amt(wait), clear),
                    item(t('Approved, not paid yet', 'معتمدة ولم تُصرف'), of('APPROVED').length, of('APPROVED').length ? 'low' : 'ok', of('APPROVED').length ? amt(of('APPROVED')) : clear),
                    item(t('Paid', 'تم صرفها'), of('DISBURSED').length, of('DISBURSED').length ? 'ok' : '', of('DISBURSED').length ? amt(of('DISBURSED')) : '')
                ];
            }
            case 'moves': {
                const inb = list('purchase_orders').filter(p => ['CONFIRMED', 'APPROVED', 'RELEASED', 'PARTIAL_RECEIVED'].includes(up(p.status))), out = this.soStats.confirmedCount;
                return [
                    zero(t('Waiting to come in', 'بانتظار الاستلام'), inb.length, 'low', t('Purchase orders', 'أوامر شراء'), clear),
                    zero(t('Waiting to go out', 'بانتظار الصرف'), out, 'low', t('Sales orders', 'أوامر بيع'), clear),
                    zero(t('Items below reorder point', 'أصناف تحت حد الطلب'), this.brandOverviewStats.belowReorderCount, 'out', t('Order more', 'اطلب المزيد'), clear),
                    item(t('Items in stock list', 'الأصناف المسجلة'), list('materials_list').length)
                ];
            }
            case 'stock':
            case 'opening': {
                const all = list('materials_list'), has = all.filter(m => n(m.on_hand) > 0);
                return [
                    item(page === 'stock' ? t('Items', 'الأصناف') : t('Items to count', 'أصناف للجرد'), all.length),
                    item(t('With stock now', 'لها رصيد الآن'), has.length, all.length ? (has.length === all.length ? 'ok' : 'low') : '', all.length ? t(`${all.length - has.length} without stock`, `${all.length - has.length} بدون رصيد`) : ''),
                    item(t('Stock value at cost', 'قيمة المخزون بالتكلفة'), money(sum(all, m => n(m.on_hand) * n(m.standard_price)))),
                    zero(t('Items below reorder point', 'أصناف تحت حد الطلب'), this.brandOverviewStats.belowReorderCount, 'out', t('Order more', 'اطلب المزيد'), clear)
                ];
            }
            case 'shifts': {
                const all = list('posSessionsHistory'), open = all.filter(s => !s.is_closed), sales = sum(all, s => s.total_sales), orders = sum(all, s => s.order_count);
                return [
                    item(t('Sales in these shifts', 'مبيعات هذه الورديات'), money(sales)),
                    item(t('Orders', 'الطلبات'), orders),
                    item(t('Average order', 'متوسط الطلب'), money(orders ? sales / orders : 0)),
                    item(t('Shifts', 'الورديات'), all.length, open.length ? 'ok' : '', open.length ? t(`${open.length} open now`, `${open.length} مفتوحة الآن`) : '')
                ];
            }
            case 'terminals': {
                const all = list('posTerminals'), on = all.filter(x => x.is_active !== false);
                return [
                    item(t('POS terminals', 'نقاط البيع'), all.length),
                    item(t('Working', 'تعمل'), on.length, on.length ? 'ok' : 'out', on.length ? t('Active', 'نشطة') : t('None active', 'لا يوجد نشط')),
                    zero(t('Switched off', 'متوقفة'), all.length - on.length, 'low', t('Not active', 'غير نشطة'), clear)
                ];
            }
            case 'floors': {
                const all = list('posTables'), of = k => all.filter(x => String(x.status).toLowerCase() === k).length, busy = of('occupied');
                return [
                    item(t('Tables', 'الطاولات'), all.length, '', t(`${sum(all, x => x.seats_limit)} seats`, `${sum(all, x => x.seats_limit)} مقعد`)),
                    item(t('Free', 'متاحة'), of('available'), all.length ? (of('available') ? 'ok' : 'out') : '', all.length ? (of('available') ? t('Ready for guests', 'جاهزة للضيوف') : t('Full house', 'لا توجد طاولة')) : ''),
                    item(t('In use', 'مشغولة'), busy, '', t(`${sum(all, x => x.current_guests)} guests`, `${sum(all, x => x.current_guests)} ضيف`)),
                    item(t('Reserved', 'محجوزة'), of('reserved'))
                ];
            }
            case 'channels':
            case 'online_orders': {
                const s = this.ecommerceStats || {}, off = n(s.total_channels) - n(s.connected_channels);
                const first = page === 'channels'
                    ? item(t('Channels connected', 'قنوات متصلة'), `${n(s.connected_channels)} / ${n(s.total_channels)}`, n(s.total_channels) ? (off ? 'out' : 'ok') : '', n(s.total_channels) ? (off ? t(`${off} not connected`, `${off} غير متصلة`) : t('All connected', 'كلها متصلة')) : '')
                    : zero(t('Waiting', 'بانتظار التنفيذ'), n(s.pending_orders), 'low', t('Prepare these', 'تحتاج تجهيز'), clear);
                return [
                    first,
                    item(t('Online orders', 'طلبات الأونلاين'), n(s.total_orders)),
                    item(t('Online sales', 'مبيعات الأونلاين'), money(s.total_gmv)),
                    item(t('Cash on delivery to collect', 'تحصيل عند الاستلام معلّق'), money(s.cod_pending), n(s.cod_pending) ? 'low' : 'ok', n(s.cod_pending) ? t('To collect', 'للتحصيل') : clear)
                ];
            }
            case 'mapping': {
                const sold = list('materials_list').filter(m => m.is_ecommerce_item), done = new Set(list('ecommerceMappings').map(m => m.material)), left = sold.filter(m => !done.has(m.id)).length;
                return [
                    item(t('Linked products', 'منتجات مرتبطة'), list('ecommerceMappings').length),
                    item(t('Items sold online', 'أصناف تباع أونلاين'), sold.length),
                    zero(t('Sold online, not linked', 'أونلاين وغير مرتبطة'), left, 'low', t('Link these', 'تحتاج ربط'), clear)
                ];
            }
            case 'sync': {
                const all = list('ecommerceLogs'), bad = all.filter(l => !['SUCCESS', 'OK'].includes(up(l.status)));
                return [
                    item(t('Updates', 'عمليات المزامنة'), all.length),
                    item(t('Worked', 'ناجحة'), all.length - bad.length, all.length ? 'ok' : '', all.length ? Math.round((all.length - bad.length) / all.length * 100) + '%' : ''),
                    zero(t('Failed', 'فشلت'), bad.length, 'out', t('Check these', 'تحتاج مراجعة'), clear),
                    item(t('Items updated', 'عناصر محدثة'), sum(all, l => l.items_processed))
                ];
            }
            case 'users': {
                const all = list('companyUsers'), role = u => up(u.role);
                return [
                    item(t('Users', 'المستخدمون'), all.length),
                    item(t('Admins and owners', 'مديرو النظام'), all.filter(u => /ADMIN|OWNER/.test(role(u))).length),
                    item(t('Other roles', 'أدوار أخرى'), all.filter(u => !/ADMIN|OWNER/.test(role(u))).length)
                ];
            }
        }
        return [];
    }
};
