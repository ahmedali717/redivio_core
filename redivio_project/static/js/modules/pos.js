// Redivio Restaurant POS & KDS Module Methods

export const posMethods = {
    async fetchFloorsAndTables() {
        try {
            this.loading = true;
            const [floorsRes, tablesRes] = await Promise.all([
                fetch('/api/pos/floors/?opco=' + this.activeOpcoId),
                fetch('/api/pos/tables/?opco=' + this.activeOpcoId)
            ]);
            if (floorsRes.ok) this.posFloors = await floorsRes.json();
            if (tablesRes.ok) this.posTables = await tablesRes.json();
            
            if (this.posFloors.length > 0 && !this.activeFloorId) {
                this.activeFloorId = this.posFloors[0].id;
            }
        } catch (e) {
            console.error("Error fetching floors/tables:", e);
            this.showToast(this.isArabic ? "خطأ في تحميل الطوابق والترابيزات" : "Error loading floors/tables", "error");
        } finally {
            this.loading = false;
        }
    },

    selectFloor(floorId) {
        this.activeFloorId = floorId;
    },

    toggleLayoutEditMode() {
        this.isLayoutEditMode = !this.isLayoutEditMode;
        if (!this.isLayoutEditMode) {
            this.showToast(this.isArabic ? "تم حفظ تخطيط الصالة" : "Floor layout saved", "success");
        }
    },

    getChairStyle(index, total, shape) {
        // Distribute seats around the table shape
        const angle = (2 * Math.PI * index) / total - Math.PI / 2;
        const radius = shape === 'round' ? 52 : 55; // distance from center of table in px
        const x = Math.round(Math.cos(angle) * radius);
        const y = Math.round(Math.sin(angle) * radius);
        return {
            position: 'absolute',
            left: `calc(50% + ${x}px)`,
            top: `calc(50% + ${y}px)`,
            transform: 'translate(-50%, -50%)',
            width: '12px',
            height: '12px'
        };
    },

    startTableDrag(table, event) {
        if (!this.isLayoutEditMode) return;
        this.draggedTable = table;
        
        const rect = event.currentTarget.getBoundingClientRect();
        const parentRect = document.getElementById('layout-canvas').getBoundingClientRect();
        
        // Calculate mouse offset inside the table card
        this.dragOffset = {
            x: event.clientX - rect.left,
            y: event.clientY - rect.top
        };
        event.preventDefault();
    },

    dragTable(event) {
        if (!this.draggedTable) return;
        const canvas = document.getElementById('layout-canvas');
        const rect = canvas.getBoundingClientRect();
        
        // Calculate absolute position relative to canvas
        const x = event.clientX - rect.left - this.dragOffset.x;
        const y = event.clientY - rect.top - this.dragOffset.y;
        
        // Translate to percentage (0 to 100)
        let pctX = Math.round((x / rect.width) * 100);
        let pctY = Math.round((y / rect.height) * 100);
        
        // Clamp coordinates inside canvas boundaries
        pctX = Math.max(0, Math.min(90, pctX));
        pctY = Math.max(0, Math.min(88, pctY));
        
        this.draggedTable.position_x = pctX;
        this.draggedTable.position_y = pctY;
    },

    async endTableDrag() {
        if (!this.draggedTable) return;
        const table = this.draggedTable;
        this.draggedTable = null;
        
        // Save coordinates via API
        try {
            await fetch(`/api/pos/tables/${table.id}/`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                body: JSON.stringify({
                    position_x: table.position_x,
                    position_y: table.position_y
                })
            });
        } catch (e) {
            console.error("Error saving drag coordinates:", e);
        }
    },

    handleTableClick(table) {
        if (this.isLayoutEditMode) {
            this.openTableModal(table);
        } else {
            this.openTableActions(table);
        }
    },

    openTableActions(table) {
        this.selectedLayoutTable = table;
        this.tableForm.current_guests = table.current_guests || 1;
        this.showTableActionModal = true;
    },

    async changeTableStatusAPI(tableId, status) {
        try {
            this.loading = true;
            const endpoint = status === 'available' ? 'release_table' : (status === 'cleaning' ? 'release_table' : 'assign_order');
            
            let res;
            if (status === 'available' || status === 'cleaning') {
                res = await fetch(`/api/pos/tables/${tableId}/release_table/`, {
                    method: 'POST',
                    headers: { 'X-CSRFToken': this.getCookie('csrftoken') }
                });
            } else {
                res = await fetch(`/api/pos/tables/${tableId}/`, {
                    method: 'PATCH',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify({ status })
                });
            }

            if (res.ok) {
                if (status === 'cleaning') {
                    // explicitly keep table status as cleaning
                    await fetch(`/api/pos/tables/${tableId}/`, {
                        method: 'PATCH',
                        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                        body: JSON.stringify({ status: 'cleaning' })
                    });
                }
                this.showToast(this.isArabic ? "تم تحديث حالة الترابيزة" : "Table status updated", "success");
                this.showTableActionModal = false;
                await this.fetchFloorsAndTables();
            }
        } catch (e) {
            console.error(e);
        } finally {
            this.loading = false;
        }
    },

    async startOrderFromLayout(table, guests) {
        try {
            this.loading = true;
            // Mark table as occupied in the DB
            const res = await fetch(`/api/pos/tables/${table.id}/`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                body: JSON.stringify({
                    status: 'occupied',
                    current_guests: guests
                })
            });
            
            if (res.ok) {
                this.posTableNumber = table.number;
                this.posTableId = table.id;  // Track table ID for order linking
                this.posGuestCount = guests;
                this.posOrderType = 'DINE_IN';
                this.posCart = [];
                this.posTab = 'cashier';
                this.showTableActionModal = false;
                this.showToast(this.isArabic ? "بدء طلب محلي جديد" : "Dine-in order started", "success");
                await this.fetchFloorsAndTables();
            }
        } catch (e) {
            console.error(e);
        } finally {
            this.loading = false;
        }
    },

    viewActiveTableOrder(table) {
        this.posTableNumber = table.number;
        this.posTableId = table.id;  // Track table ID for order linking
        this.posGuestCount = table.current_guests || 1;
        this.posOrderType = 'DINE_IN';

        // ✅ Load existing order items into cart so cashier can continue / checkout
        if (table.active_order_detail && table.active_order_detail.lines && table.active_order_detail.lines.length > 0) {
            this.posCart = table.active_order_detail.lines.map(line => ({
                id: line.material,
                name: line.material_name,
                qty: line.qty,
                price: parseFloat(line.unit_price),
                subtotal: parseFloat(line.subtotal),
                kitchen_notes: line.kitchen_notes || ''
            }));
            // Store the existing order ID so we update instead of creating new
            this.posExistingOrderId = table.active_order_detail.id;
        } else {
            this.posCart = [];
            this.posExistingOrderId = null;
        }

        this.posTab = 'cashier';
        this.showTableActionModal = false;
        this.showToast(this.isArabic ? "متابعة طلب الترابيزة" : "Viewing table order", "info");
    },

    recallTableOrder(table) {
        this.viewActiveTableOrder(table);
    },

    discardOrderEdits() {
        this.posCart = [];
        this.posTableNumber = '';
        this.posTableId = null;
        this.posExistingOrderId = null;
        this.posGuestCount = 1;
        this.posTab = 'floor_layout';
        this.showToast(this.isArabic ? "تم إلغاء تعديل الطلب" : "Order edit discarded", "info");
    },

    async payExistingOrder() {
        if (!this.posExistingOrderId) return;
        if (this.posCart.length === 0) {
            this.showToast(this.isArabic ? "الطلب فارغ!" : "Cart is empty!", "error");
            return;
        }

        try {
            this.loading = true;
            // 1. Save any pending changes to the dine-in order draft
            const saveRes = await fetch('/api/pos/orders/save_dine_in/', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                body: JSON.stringify({
                    opco: this.activeOpcoId,
                    session: this.activePOSSession.id,
                    table_number: this.posTableNumber,
                    guest_count: this.posGuestCount,
                    existing_order_id: this.posExistingOrderId,
                    lines: this.posCart.map(i => ({
                        material: i.id,
                        qty: i.qty,
                        unit_price: parseFloat(i.price.toFixed(2)),
                        subtotal: parseFloat((i.price * i.qty).toFixed(2)),
                        kitchen_notes: i.kitchen_notes || ''
                    }))
                })
            });

            if (!saveRes.ok) {
                const err = await saveRes.json();
                this.showToast(err.error || "Error saving order", "error");
                return;
            }

            const order = await saveRes.json();
            const orderId = order.id;
            const subtotal = this.cartSubtotal;
            const tax = this.cartTax;
            const discountAmt = this.cartDiscountAmount;
            const netTotal = this.cartTotal;

            this.loading = false;

            // 2. شاشة الدفع الموحدة
            const payResult = await this.showPaymentDialog({
                title: this.isArabic ? `طلب شيك — ترابيزة ${this.posTableNumber}` : `Bill — Table ${this.posTableNumber}`,
                subtotal,
                vatAmount: this.cartVAT,
                serviceCharge: this.cartServiceCharge,
                discountAmount: discountAmt,
                promoLabel: this.posDiscount.promoCodeText || '',
                orderType: 'DINE_IN'
            });

            if (!payResult) return;

            this.loading = true;
            // 3. Process payment with net total and discount info
            const payRes = await fetch(`/api/pos/orders/${orderId}/process_payment/`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                body: JSON.stringify({
                    payment_method: payResult.method,
                    discount_amount: discountAmt,
                    net_total: netTotal,
                    split_payments: payResult.splitPayments || null
                })
            });

            if (payRes.ok) {
                this.showToast(
                    this.isArabic ? `✅ تم الدفع! ترابيزة ${this.posTableNumber} — ${this.formatCurrency(netTotal)}` : `✅ Paid! Table ${this.posTableNumber} — ${this.formatCurrency(netTotal)}`,
                    "success"
                );
                this.printReceipt(order, this.posCart);
                this.posCart = [];
                this.clearDiscount();
                this.posExistingOrderId = null;
                this.posTableNumber = '';
                this.posGuestCount = 1;
                this.posTab = 'floor_layout';
                this.refreshAllData();
            } else {
                const err = await payRes.json();
                this.showToast(err.error || "Payment Failed", "error");
            }
        } catch (e) {
            console.error("Pay Existing Order Error:", e);
            this.showToast("Network Error", "error");
        } finally {
            this.loading = false;
        }
    },

    onTerminalTableChange() {
        if (!this.posTableNumber) return;
        const table = this.posTables.find(t => t.number === this.posTableNumber);
        if (table) {
            // Adjust guest count if it exceeds seats capacity
            if (this.posGuestCount > table.seats_limit) {
                this.posGuestCount = table.seats_limit;
            }
        }
    },

    getSelectedTableOccupancyWarning() {
        if (this.posOrderType !== 'DINE_IN' || !this.posTableNumber) return '';
        const table = this.posTables.find(t => t.number === this.posTableNumber);
        if (table && this.posGuestCount > table.seats_limit) {
            return this.isArabic 
                ? `تنبيه: عدد الأفراد يتجاوز سعة الترابيزة (${table.seats_limit} كراسي)!` 
                : `Warning: Guests count exceeds table capacity (${table.seats_limit} seats)!`;
        }
        return '';
    },

    openFloorModal(floorId = null) {
        if (floorId) {
            const floor = this.posFloors.find(f => f.id === floorId);
            this.floorForm = {
                id: floor.id,
                name: floor.name,
                number: floor.number
            };
        } else {
            this.floorForm = {
                id: null,
                name: '',
                number: this.posFloors.length + 1
            };
        }
        this.showFloorModal = true;
    },

    async saveFloor() {
        if (!this.floorForm.name) {
            this.showToast(this.isArabic ? "اسم الدور مطلوب" : "Floor name is required", "error");
            return;
        }
        
        try {
            this.loading = true;
            const method = this.floorForm.id ? 'PUT' : 'POST';
            const url = this.floorForm.id ? `/api/pos/floors/${this.floorForm.id}/` : '/api/pos/floors/';
            
            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                body: JSON.stringify({
                    opco: this.activeOpcoId,
                    name: this.floorForm.name,
                    number: this.floorForm.number
                })
            });

            if (res.ok) {
                this.showToast(this.isArabic ? "تم حفظ بيانات الدور" : "Floor details saved", "success");
                this.showFloorModal = false;
                await this.fetchFloorsAndTables();
            }
        } catch (e) {
            console.error(e);
        } finally {
            this.loading = false;
        }
    },

    async deleteFloor(floorId) {
        const { isConfirmed } = await Swal.fire({
            title: this.isArabic ? 'هل أنت متأكد؟' : 'Are you sure?',
            text: this.isArabic ? 'سيتم حذف الدور وجميع الترابيزات الملحقة به!' : 'This will delete the floor and all its tables!',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: this.isArabic ? 'نعم، احذف' : 'Yes, delete',
            cancelButtonText: this.isArabic ? 'إلغاء' : 'Cancel'
        });

        if (!isConfirmed) return;

        try {
            this.loading = true;
            const res = await fetch(`/api/pos/floors/${floorId}/`, {
                method: 'DELETE',
                headers: { 'X-CSRFToken': this.getCookie('csrftoken') }
            });

            if (res.ok) {
                this.showToast(this.isArabic ? "تم حذف الدور بنجاح" : "Floor deleted successfully", "success");
                this.activeFloorId = null;
                await this.fetchFloorsAndTables();
            }
        } catch (e) {
            console.error(e);
        } finally {
            this.loading = false;
        }
    },

    openTableModal(table = null) {
        if (table) {
            this.tableForm = {
                id: table.id,
                number: table.number,
                seats_limit: table.seats_limit,
                shape: table.shape,
                position_x: table.position_x,
                position_y: table.position_y
            };
        } else {
            // ERP-170: Auto-place new tables on a non-overlapping grid instead of stacking at (50, 50)
            const idx = (this.posTables || []).length;
            const col = idx % 5;
            const row = Math.floor(idx / 5);
            this.tableForm = {
                id: null,
                number: '',
                seats_limit: 4,
                shape: 'square',
                position_x: 40 + (col * 150),
                position_y: 40 + (row * 140)
            };
        }
        this.showTableModal = true;
    },

    async saveTable() {
        if (!this.tableForm.number) {
            this.showToast(this.isArabic ? "رقم الترابيزة مطلوب" : "Table number is required", "error");
            return;
        }
        
        try {
            this.loading = true;
            const method = this.tableForm.id ? 'PUT' : 'POST';
            const url = this.tableForm.id ? `/api/pos/tables/${this.tableForm.id}/` : '/api/pos/tables/';
            
            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                body: JSON.stringify({
                    opco: this.activeOpcoId,
                    floor: this.activeFloorId,
                    number: this.tableForm.number,
                    seats_limit: this.tableForm.seats_limit,
                    shape: this.tableForm.shape,
                    position_x: this.tableForm.position_x,
                    position_y: this.tableForm.position_y
                })
            });

            if (res.ok) {
                this.showToast(this.isArabic ? "تم حفظ الترابيزة بنجاح" : "Table saved successfully", "success");
                this.showTableModal = false;
                await this.fetchFloorsAndTables();
            }
        } catch (e) {
            console.error(e);
        } finally {
            this.loading = false;
        }
    },

    async deleteTable(tableId) {
        const { isConfirmed } = await Swal.fire({
            title: this.isArabic ? 'هل أنت متأكد؟' : 'Are you sure?',
            text: this.isArabic ? 'هل تريد حذف هذه الترابيزة؟' : 'Do you want to delete this table?',
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: this.isArabic ? 'نعم، احذف' : 'Yes, delete',
            cancelButtonText: this.isArabic ? 'إلغاء' : 'Cancel'
        });

        if (!isConfirmed) return;

        try {
            this.loading = true;
            const res = await fetch(`/api/pos/tables/${tableId}/`, {
                method: 'DELETE',
                headers: { 'X-CSRFToken': this.getCookie('csrftoken') }
            });

            if (res.ok) {
                this.showToast(this.isArabic ? "تم حذف الترابيزة" : "Table deleted", "success");
                this.showTableModal = false;
                this.showTableActionModal = false;
                await this.fetchFloorsAndTables();
            }
        } catch (e) {
            console.error(e);
        } finally {
            this.loading = false;
        }
    },

    isDeliveryService(item) {
        return item && (
            item.sku === 'DELIVERY' || 
            (item.sku && item.sku.toLowerCase() === 'delivery') ||
            (item.name && item.name.toLowerCase().includes('delivery')) || 
            (item.name && item.name.includes('توصيل'))
        );
    },

    isItemOutofStock(item) {
        if (this.isDeliveryService(item)) return false;

        if (!item.recipe_lines || item.recipe_lines.length === 0) {
            return parseFloat(item.on_hand || 0) <= 0;
        }
        const unavailable = item.recipe_lines.filter(ing => parseFloat(ing.on_hand || 0) <= 0);
        return unavailable.length === item.recipe_lines.length;
    },

    hasMissingIngredients(item) {
        if (!item.recipe_lines || item.recipe_lines.length === 0) return false;
        const unavailable = item.recipe_lines.filter(ing => parseFloat(ing.on_hand || 0) <= 0);
        return unavailable.length > 0 && unavailable.length < item.recipe_lines.length;
    },

    getMissingIngredientsList(item) {
        if (!item.recipe_lines || item.recipe_lines.length === 0) return [];
        return item.recipe_lines.filter(ing => parseFloat(ing.on_hand || 0) <= 0).map(ing => ing.ingredient_name);
    },

    addToCart(item) {
        // 🚀 إذا كان الصنف رئيساً وله متغيرات، افتح النافذة المنبثقة لاختيار المتغير بدلاً من إضافته مباشرة
        if (item.has_variants || (item.variants && item.variants.length > 0)) {
            this.selectedPosItemForVariants = item;
            this.showPosVariantModal = true;
            return;
        }

        // Check BOM ingredients stock availability
        let autoNotes = '';
        if (item.recipe_lines && item.recipe_lines.length > 0) {
            const unavailable = item.recipe_lines.filter(ing => parseFloat(ing.on_hand || 0) <= 0);
            if (unavailable.length === item.recipe_lines.length) {
                this.showToast(this.isArabic ? "عفواً، هذا الصنف غير متاح مؤقتاً لنفاد جميع المكونات" : "Sorry, this item is temporarily unavailable (all ingredients out of stock)", "error");
                return;
            }
            if (unavailable.length > 0) {
                autoNotes = this.isArabic 
                    ? `بدون: ${unavailable.map(ing => ing.ingredient_name).join('، ')}` 
                    : `Without: ${unavailable.map(ing => ing.ingredient_name).join(', ')}`;
            }
        }

        const isDeliveryService = item.sku === 'DELIVERY' || 
                                 (item.sku && item.sku.toLowerCase() === 'delivery') ||
                                 (item.name && item.name.toLowerCase().includes('delivery')) || 
                                 (item.name && item.name.includes('توصيل'));
        const price = parseFloat(item.sales_price || item.standard_price || 0);
        const onHand = isDeliveryService ? 999999 : parseFloat(item.on_hand || 0);
        const hasNoBOM = !item.recipe_lines || item.recipe_lines.length === 0;

        const existing = this.posCart.find(i => i.id === item.id);
        if (existing) {
            if (hasNoBOM && existing.qty + 1 > onHand) {
                this.showToast(this.isArabic ? `عفواً، الرصيد المتاح ${onHand} فقط` : `Sorry, only ${onHand} available in stock`, "error");
                return;
            }
            existing.qty++;
            if (autoNotes && !existing.kitchen_notes) {
                existing.kitchen_notes = autoNotes;
            }
        } else {
            if (hasNoBOM && onHand <= 0) {
                this.showToast(this.isArabic ? "عفواً، الصنف غير متوفر في المخزن" : "Sorry, item is out of stock", "error");
                return;
            }
            const displayName = item.variant_name 
                ? `${this.selectedPosItemForVariants ? this.selectedPosItemForVariants.name : item.name} (${item.variant_name})`
                : item.name;
            this.posCart.push({
                id: item.id,
                sku: item.sku,
                name: displayName,
                price: price,
                tax_rate: (item.tax_rate !== undefined && item.tax_rate !== null && item.tax_rate !== '') ? parseFloat(item.tax_rate) : 14,
                qty: 1,
                on_hand: onHand,
                has_no_bom: hasNoBOM,
                kitchen_notes: autoNotes
            });
        }
        this.posSelectedCartIndex = this.posCart.findIndex(i => i.id === item.id);
        this.posNumpadBuffer = '';
        this.posShowNumpad = true;
    },

    handleNumpadInput(val) {
        if (this.posSelectedCartIndex === null || this.posSelectedCartIndex >= this.posCart.length) return;
        const item = this.posCart[this.posSelectedCartIndex];
        
        let currentBuffer = this.posNumpadBuffer;
        if (val === 'BS') {
            currentBuffer = currentBuffer.slice(0, -1);
        } else if (val === 'C') {
            currentBuffer = '';
        } else if (val === '.') {
            if (!currentBuffer.includes('.')) currentBuffer += '.';
        } else {
            if (currentBuffer.length < 5) currentBuffer += val;
        }
        
        const newQty = parseFloat(currentBuffer) || 0;
        
        // 🚀 Stock Validation
        if (item.has_no_bom && newQty > item.on_hand) {
            this.showToast(this.isArabic ? `عفواً، أقصى كمية متاحة هي ${item.on_hand}` : `Max available stock is ${item.on_hand}`, "error");
            return;
        }

        this.posNumpadBuffer = currentBuffer;
        if (newQty > 0) {
            item.qty = newQty;
        } else if (this.posNumpadBuffer === '') {
            item.qty = 1;
        }
    },

    async editItemNotes(idx) {
        const line = this.posCart[idx];
        const { value: notes } = await Swal.fire({
            title: this.isArabic ? 'ملاحظات الطلب' : 'Item Notes',
            input: 'textarea',
            inputValue: line.kitchen_notes || '',
            inputPlaceholder: this.isArabic ? 'مثلاً: بدون بصل، فلفل زيادة...' : 'e.g. No onions, extra spicy...',
            showCancelButton: true,
            confirmButtonText: this.isArabic ? 'حفظ' : 'Save',
            cancelButtonText: this.isArabic ? 'إلغاء' : 'Cancel'
        });
        if (notes !== undefined) {
            line.kitchen_notes = notes;
            this.showToast(this.isArabic ? "تم حفظ الملاحظات" : "Notes saved", "success");
        }
    },

    // ==================== 🏷️ DISCOUNT METHODS ====================
    clearDiscount() {
        this.posDiscount = { type: 'none', value: 0, amount: 0, promoCodeText: '', approvedBy: '' };
    },

    async applyManualDiscount() {
        if (this.posCart.length === 0) {
            this.showToast(this.isArabic ? "الكارت فارغ!" : "Cart is empty!", "error");
            return;
        }

        // 🔐 التحقق من صلاحية المدير
        const managerUser = this.companyUsers.find(u =>
            ['administrator', 'admin', 'manager'].includes((u.role || '').toLowerCase())
        );
        if (!managerUser) {
            this.showToast(this.isArabic ? "لا يوجد مدير مسجل في النظام" : "No manager found", "error");
            return;
        }

        const { value: pin } = await Swal.fire({
            title: this.isArabic ? '🔐 صلاحية المدير مطلوبة' : '🔐 Manager Authorization',
            html: `<div style="text-align:right;direction:rtl;margin-bottom:8px;font-size:13px;color:#64748b;">${this.isArabic ? 'أدخل كلمة مرور المدير لتطبيق الخصم:' : 'Enter manager password to apply discount:'}</div>`,
            input: 'password',
            inputPlaceholder: '********',
            showCancelButton: true,
            confirmButtonText: this.isArabic ? 'تحقق' : 'Verify',
            cancelButtonText: this.isArabic ? 'إلغاء' : 'Cancel',
            confirmButtonColor: '#6366f1',
        });

        if (!pin) return;

        // التحقق من كلمة المرور
        try {
            this.loading = true;
            const verifyRes = await fetch('/api/company-users/verify_password/', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                body: JSON.stringify({ user_id: managerUser.id, password: pin })
            });
            if (!verifyRes.ok) {
                this.showToast(this.isArabic ? "كلمة مرور المدير غير صحيحة" : "Invalid manager password", "error");
                return;
            }
        } catch (e) {
            this.showToast("Connection error", "error");
            return;
        } finally {
            this.loading = false;
        }

        // إدخال الخصم
        const { value: formValues } = await Swal.fire({
            title: this.isArabic ? '🏷️ تطبيق خصم يدوي' : '🏷️ Apply Manual Discount',
            html: `
                <div style="text-align:right;direction:rtl;" class="space-y-4">
                    <div style="margin-bottom:12px;">
                        <label style="font-weight:bold;font-size:12px;color:#64748b;display:block;margin-bottom:5px;">${this.isArabic ? 'نوع الخصم' : 'Discount Type'}</label>
                        <select id="swal-discount-type" class="swal2-input" style="margin:0;width:100%;">
                            <option value="percentage">${this.isArabic ? 'نسبة مئوية (%)' : 'Percentage (%)'}</option>
                            <option value="fixed">${this.isArabic ? 'قيمة ثابتة (جنيه)' : 'Fixed Amount'}</option>
                        </select>
                    </div>
                    <div>
                        <label style="font-weight:bold;font-size:12px;color:#64748b;display:block;margin-bottom:5px;">${this.isArabic ? 'قيمة الخصم' : 'Discount Value'}</label>
                        <input id="swal-discount-value" class="swal2-input" type="number" min="0" step="0.01" placeholder="0" style="margin:0;width:100%;">
                    </div>
                </div>
            `,
            showCancelButton: true,
            confirmButtonText: this.isArabic ? 'تطبيق الخصم' : 'Apply Discount',
            cancelButtonText: this.isArabic ? 'إلغاء' : 'Cancel',
            confirmButtonColor: '#10b981',
            preConfirm: () => {
                const dtype = document.getElementById('swal-discount-type').value;
                const dval = parseFloat(document.getElementById('swal-discount-value').value || 0);
                if (!dval || dval <= 0) { Swal.showValidationMessage(this.isArabic ? 'أدخل قيمة خصم صحيحة' : 'Enter a valid discount value'); return false; }
                if (dtype === 'percentage' && dval > 100) { Swal.showValidationMessage(this.isArabic ? 'النسبة لا تتجاوز 100%' : 'Percentage cannot exceed 100%'); return false; }
                return { type: dtype, value: dval };
            }
        });

        if (!formValues) return;

        this.posDiscount = {
            type: formValues.type,
            value: formValues.value,
            amount: this.cartDiscountAmount,
            promoCodeText: '',
            approvedBy: managerUser.user_details?.email || 'Manager'
        };
        this.showToast(
            this.isArabic
                ? `✅ تم تطبيق خصم ${formValues.type === 'percentage' ? formValues.value + '%' : this.formatCurrency(formValues.value)}`
                : `✅ Discount applied: ${formValues.type === 'percentage' ? formValues.value + '%' : this.formatCurrency(formValues.value)}`,
            "success"
        );
    },

    async applyPromoCode() {
        if (this.posCart.length === 0) {
            this.showToast(this.isArabic ? "الكارت فارغ!" : "Cart is empty!", "error");
            return;
        }
        const { value: code } = await Swal.fire({
            title: this.isArabic ? '🎟️ كود العرض' : '🎟️ Promo Code',
            input: 'text',
            inputPlaceholder: this.isArabic ? 'أدخل كود العرض...' : 'Enter promo code...',
            showCancelButton: true,
            confirmButtonText: this.isArabic ? 'تطبيق' : 'Apply',
            cancelButtonText: this.isArabic ? 'إلغاء' : 'Cancel',
            inputAttributes: { style: 'text-transform: uppercase;' }
        });
        if (!code) return;

        try {
            this.loading = true;
            const subtotalPlusTax = Math.round((this.cartSubtotal + this.cartTax) * 100) / 100;
            const res = await fetch('/api/pos/promos/validate_code/', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                body: JSON.stringify({ opco: this.activeOpcoId, code: code.trim().toUpperCase(), order_total: subtotalPlusTax })
            });
            const data = await res.json();
            if (!res.ok) {
                this.showToast(data.error || (this.isArabic ? "كود غير صحيح" : "Invalid code"), "error");
                return;
            }
            this.posDiscount = {
                type: data.discount_type,
                value: data.discount_value,
                amount: data.discount_amount,
                promoCodeText: data.code,
                approvedBy: `Promo: ${data.code}`
            };
            this.showToast(
                `✅ ${data.description || data.code} — ${this.formatCurrency(data.discount_amount)} ${this.isArabic ? 'خصم' : 'discount'}`,
                "success"
            );
        } catch (e) {
            this.showToast("Error validating promo code", "error");
        } finally {
            this.loading = false;
        }
    },
    // ==================== END DISCOUNT METHODS ====================

    // ===================================================================
    // 💳 showPaymentDialog — شاشة دفع موحدة وجميلة لكل أنواع الطلبات
    // ===================================================================
    async showPaymentDialog({ title, subtotal, vatAmount, serviceCharge, tax, discountAmount = 0, promoLabel = '', orderType = 'TAKEAWAY' }) {
        // دعم التوافق مع الاستدعاءات القديمة اللي بتبعت tax واحدة
        const vat  = vatAmount  !== undefined ? vatAmount  : Math.round(subtotal * 0.14 * 100) / 100;
        const sc   = serviceCharge !== undefined ? serviceCharge : (orderType === 'DINE_IN' ? Math.round(subtotal * 0.12 * 100) / 100 : 0);
        const netTotal = Math.max(0, subtotal + vat + sc - discountAmount);
        // ERP-108 & ERP-75: Define total & currency used by Cash Tendered / Change Due UI and preConfirm
        const total = netTotal;
        const currency = this.activeOpcoCurrency || 'EGP';
        const isAr = this.isArabic;
        const fc = (v) => this.formatCurrency(v);

        // HTML ملخص المبالغ
        const summaryHtml = `
            <div style="background:linear-gradient(135deg,#0f172a,#1e293b);border-radius:18px;padding:20px;margin-bottom:20px;text-align:${isAr?'right':'left'};direction:${isAr?'rtl':'ltr'}">
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                    <span style="font-size:12px;color:#94a3b8;font-weight:700;">${isAr?'المجموع الفرعي':'Subtotal'}</span>
                    <span style="font-size:14px;color:#e2e8f0;font-family:monospace;font-weight:700;">${fc(subtotal)}</span>
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:8px;">
                    <span style="font-size:12px;color:#94a3b8;font-weight:700;">${isAr?'ضريبة القيمة المضافة':'VAT'}</span>
                    <span style="font-size:14px;color:#e2e8f0;font-family:monospace;font-weight:700;">${fc(vat)}</span>
                </div>
                ${sc > 0 ? `<div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:${discountAmount > 0 ? '8px' : '14px'}">
                    <span style="font-size:12px;color:#94a3b8;font-weight:700;">${isAr?'رسوم خدمة (12%)':'Service Charge (12%)'}</span>
                    <span style="font-size:14px;color:#e2e8f0;font-family:monospace;font-weight:700;">${fc(sc)}</span>
                </div>` : ''}
                ${discountAmount > 0 ? `
                <div style="display:flex;justify-content:space-between;align-items:center;margin-bottom:14px;">
                    <span style="font-size:12px;color:#fbbf24;font-weight:700;">🏷️ ${promoLabel || (isAr?'خصم':'Discount')}</span>
                    <span style="font-size:14px;color:#fbbf24;font-family:monospace;font-weight:700;">- ${fc(discountAmount)}</span>
                </div>` : ''}
                <div style="border-top:1px solid #334155;padding-top:14px;display:flex;justify-content:space-between;align-items:center;">
                    <span style="font-size:13px;color:#fff;font-weight:900;text-transform:uppercase;letter-spacing:2px;">${isAr?'الإجمالي الصافي':'NET TOTAL'}</span>
                    <span style="font-size:32px;color:#10b981;font-family:monospace;font-weight:900;line-height:1;">${fc(netTotal)}</span>
                </div>
            </div>`;

        // Style for payment methods buttons dynamic states
        const styleHtml = `
            <style>
                .pay-method-btn {
                    padding: 14px 6px !important;
                    border: 2px solid #e2e8f0 !important;
                    border-radius: 14px !important;
                    background: #f8fafc !important;
                    color: #475569 !important;
                    font-weight: 900 !important;
                    font-size: 12px !important;
                    cursor: pointer !important;
                    transition: all .2s !important;
                    display: flex !important;
                    flex-direction: column !important;
                    align-items: center !important;
                    gap: 4px !important;
                }
                .pay-method-btn:hover {
                    border-color: #cbd5e1 !important;
                    background: #f1f5f9 !important;
                }
                .pay-method-btn.active[data-method="cash"] {
                    border-color: #10b981 !important;
                    background: #e6f4ea !important;
                    color: #10b981 !important;
                }
                .pay-method-btn.active[data-method="instapay"] {
                    border-color: #6366f1 !important;
                    background: #e0e7ff !important;
                    color: #6366f1 !important;
                }
                .pay-method-btn.active[data-method="credit"] {
                    border-color: #f59e0b !important;
                    background: #fef3c7 !important;
                    color: #d97706 !important;
                }
            </style>
        `;

        // HTML طرق الدفع كـ cards (Cash, InstaPay, Credit, Split) + حقل المبلغ المدفوع والباقي (ERP-75 + Phase 3 Split)
        const halfSplit = Math.round((total / 2) * 100) / 100;
        const restSplit = Math.round((total - halfSplit) * 100) / 100;
        const methodsHtml = `
            <div style="margin-bottom:14px;${isAr?'direction:rtl;text-align:right':''}">
                <div style="font-size:11px;color:#64748b;font-weight:700;margin-bottom:10px;">${isAr?'اختر طريقة الدفع:':'Select payment method:'}</div>
                <div style="display:grid;grid-template-columns:repeat(4,1fr);gap:8px;" id="pay-method-grid">
                    <button type="button" data-method="cash"
                        onclick="document.querySelectorAll('.pay-method-btn').forEach(b=>b.classList.remove('active'));this.classList.add('active');window._selectedPayMethod='cash';var c=document.getElementById('pos-cash-tendered-box');if(c)c.style.display='block';var s=document.getElementById('pos-split-box');if(s)s.style.display='none';"
                        class="pay-method-btn active">
                        <span style="font-size:18px;">💵</span>
                        <span>${isAr?'نقداً':'Cash'}</span>
                    </button>
                    <button type="button" data-method="instapay"
                        onclick="document.querySelectorAll('.pay-method-btn').forEach(b=>b.classList.remove('active'));this.classList.add('active');window._selectedPayMethod='instapay';var c=document.getElementById('pos-cash-tendered-box');if(c)c.style.display='none';var s=document.getElementById('pos-split-box');if(s)s.style.display='none';"
                        class="pay-method-btn">
                        <span style="font-size:18px;">📱</span>
                        <span>InstaPay</span>
                    </button>
                    <button type="button" data-method="credit"
                        onclick="document.querySelectorAll('.pay-method-btn').forEach(b=>b.classList.remove('active'));this.classList.add('active');window._selectedPayMethod='credit';var c=document.getElementById('pos-cash-tendered-box');if(c)c.style.display='none';var s=document.getElementById('pos-split-box');if(s)s.style.display='none';"
                        class="pay-method-btn">
                        <span style="font-size:18px;">📋</span>
                        <span>${isAr?'آجل':'Credit'}</span>
                    </button>
                    <button type="button" data-method="split"
                        onclick="document.querySelectorAll('.pay-method-btn').forEach(b=>b.classList.remove('active'));this.classList.add('active');window._selectedPayMethod='split';var c=document.getElementById('pos-cash-tendered-box');if(c)c.style.display='none';var s=document.getElementById('pos-split-box');if(s)s.style.display='block';"
                        class="pay-method-btn">
                        <span style="font-size:18px;">🔀</span>
                        <span>${isAr?'مقسّم':'Split'}</span>
                    </button>
                </div>
            </div>
            <div id="pos-cash-tendered-box" style="background:#f0fdf4;border:1px solid #bbf7d0;border-radius:12px;padding:12px 14px;margin-bottom:14px;${isAr?'direction:rtl;text-align:right':''}">
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:6px;">
                    <label for="pos-cash-tendered" style="font-size:12px;font-weight:800;color:#166534;">${isAr?'المبلغ المستلم (نقداً):':'Cash Tendered:'}</label>
                    <input id="pos-cash-tendered" type="number" step="0.01" min="0" value="${total.toFixed(2)}"
                        oninput="(function(el){var t=parseFloat(el.value)||0;var ch=t-${total.toFixed(2)};var out=document.getElementById('pos-change-due');if(out){out.textContent=(ch>=0?ch:0).toFixed(2)+' ${currency}';out.style.color=ch<0?'#dc2626':'#059669';}})(this)"
                        style="width:140px;padding:6px 10px;border:1.5px solid #86efac;border-radius:8px;font-size:14px;font-weight:900;text-align:center;background:#fff;color:#0f172a;">
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;font-size:13px;font-weight:800;color:#0f172a;">
                    <span>${isAr?'الباقي للعميل:':'Change Due:'}</span>
                    <span id="pos-change-due" style="font-size:16px;font-weight:900;color:#059669;">0.00 ${currency}</span>
                </div>
            </div>
            <div id="pos-split-box" style="display:none;background:#eff6ff;border:1px solid #bfdbfe;border-radius:12px;padding:12px 14px;margin-bottom:14px;${isAr?'direction:rtl;text-align:right':''}">
                <div style="font-size:12px;font-weight:800;color:#1d4ed8;margin-bottom:8px;">${isAr?'توزيع الدفع المقسّم:':'Split Payment Breakdown:'}</div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;margin-bottom:8px;">
                    <label for="pos-split-cash" style="font-size:12px;font-weight:700;color:#334155;">${isAr?'نقداً (Cash):':'Cash:'}</label>
                    <input id="pos-split-cash" type="number" step="0.01" min="0" value="${halfSplit.toFixed(2)}"
                        oninput="(function(el){var c=parseFloat(el.value)||0;var rem=Math.max(0,${total.toFixed(2)}-c);var cardEl=document.getElementById('pos-split-card');if(cardEl)cardEl.value=rem.toFixed(2);})(this)"
                        style="width:140px;padding:6px 10px;border:1.5px solid #93c5fd;border-radius:8px;font-size:14px;font-weight:800;text-align:center;background:#fff;color:#0f172a;">
                </div>
                <div style="display:flex;justify-content:space-between;align-items:center;gap:10px;">
                    <label for="pos-split-card" style="font-size:12px;font-weight:700;color:#334155;">${isAr?'بطاقة / InstaPay:':'Card / InstaPay:'}</label>
                    <input id="pos-split-card" type="number" step="0.01" min="0" value="${restSplit.toFixed(2)}"
                        style="width:140px;padding:6px 10px;border:1.5px solid #93c5fd;border-radius:8px;font-size:14px;font-weight:800;text-align:center;background:#fff;color:#0f172a;">
                </div>
            </div>`;

        // فورم بيانات عميل التوصيل مع الداتا ليست
        const deliveryHtml = orderType === 'DELIVERY' ? `
            <div style="background:#fff7ed;border:1px solid #fed7aa;border-radius:14px;padding:16px;margin-top:16px;${isAr?'direction:rtl;text-align:right':''}">
                <div style="font-size:12px;color:#c2410c;font-weight:900;margin-bottom:12px;">🚚 ${isAr?'بيانات التوصيل (مطلوبة)':'Delivery Info (Required)'}</div>
                <input id="del-name" list="customer-list" placeholder="${isAr?'اسم العميل *':'Customer Name *'}" value="${this.posDeliveryCustomer.name || ''}"
                    style="width:100%;padding:10px 12px;border:1.5px solid #fed7aa;border-radius:10px;font-size:13px;margin-bottom:8px;box-sizing:border-box;${isAr?'direction:rtl;text-align:right':''}">
                <datalist id="customer-list"></datalist>
                
                <input id="del-phone" list="customer-phone-list" placeholder="${isAr?'رقم التليفون *':'Phone Number *'}" value="${this.posDeliveryCustomer.phone || ''}" type="tel"
                    style="width:100%;padding:10px 12px;border:1.5px solid #fed7aa;border-radius:10px;font-size:13px;margin-bottom:8px;box-sizing:border-box;${isAr?'direction:rtl;text-align:right':''}">
                <datalist id="customer-phone-list"></datalist>
                
                <input id="del-address" placeholder="${isAr?'العنوان *':'Address *'}" value="${this.posDeliveryCustomer.address || ''}"
                    style="width:100%;padding:10px 12px;border:1.5px solid #fed7aa;border-radius:10px;font-size:13px;margin-bottom:8px;box-sizing:border-box;${isAr?'direction:rtl;text-align:right':''}">
                
                <input id="del-notes" placeholder="${isAr?'ملاحظات (اختياري)':'Notes (optional)'}" value="${this.posDeliveryCustomer.notes || ''}"
                    style="width:100%;padding:10px 12px;border:1.5px solid #fed7aa;border-radius:10px;font-size:13px;box-sizing:border-box;${isAr?'direction:rtl;text-align:right':''}">
            </div>` : '';

        // إعداد window._selectedPayMethod
        window._selectedPayMethod = 'cash';

        const result = await Swal.fire({
            title: `<span style="font-size:16px;font-weight:900;">${title}</span>`,
            html: styleHtml + summaryHtml + methodsHtml + deliveryHtml,
            showCancelButton: true,
            confirmButtonText: `<i class="fas fa-check-circle"></i> ${isAr ? '✅ تأكيد الدفع' : '✅ Confirm Payment'}`,
            cancelButtonText: isAr ? 'إلغاء' : 'Cancel',
            confirmButtonColor: '#10b981',
            cancelButtonColor: '#64748b',
            width: 480,
            customClass: { popup: 'swal-payment-popup' },
            didOpen: () => {
                if (orderType === 'DELIVERY') {
                    const nameInput = document.getElementById('del-name');
                    const phoneInput = document.getElementById('del-phone');
                    const addrInput = document.getElementById('del-address');
                    
                    let currentMatches = [];
                    
                    const updateDatalists = async (query) => {
                        if (query.trim().length < 3) return;
                        try {
                            const res = await fetch(`/api/customers/?opco=${this.activeOpcoId}&search=${encodeURIComponent(query)}`);
                            if (res.ok) {
                                currentMatches = await res.json();
                                
                                // Update name datalist
                                const datalist = document.getElementById('customer-list');
                                if (datalist) {
                                    datalist.innerHTML = currentMatches.map(c => {
                                        const label = `${c.phone || ''} - ${c.address || ''}`.trim();
                                        return `<option value="${c.name}">${label}</option>`;
                                    }).join('');
                                }
                                
                                // Update phone datalist
                                const phoneDatalist = document.getElementById('customer-phone-list');
                                if (phoneDatalist) {
                                    phoneDatalist.innerHTML = currentMatches.map(c => {
                                        const label = `${c.name || ''} - ${c.address || ''}`.trim();
                                        return `<option value="${c.phone}">${label}</option>`;
                                    }).join('');
                                }
                            }
                        } catch (err) {
                            console.error("Error fetching customer info:", err);
                        }
                    };
                    
                    if (nameInput) {
                        nameInput.addEventListener('input', async (e) => {
                            const val = e.target.value;
                            await updateDatalists(val);
                            
                            // Auto-fill if exact match is selected
                            const match = currentMatches.find(c => c.name === val.trim());
                            if (match) {
                                if (phoneInput) phoneInput.value = match.phone || '';
                                if (addrInput) addrInput.value = match.address || '';
                            }
                        });
                    }
                    
                    if (phoneInput) {
                        phoneInput.addEventListener('input', async (e) => {
                            const val = e.target.value;
                            await updateDatalists(val);
                            
                            // Auto-fill if exact match is selected
                            const match = currentMatches.find(c => c.phone === val.trim());
                            if (match) {
                                if (nameInput) nameInput.value = match.name || '';
                                if (addrInput) addrInput.value = match.address || '';
                            }
                        });
                    }
                }
            },
            preConfirm: () => {
                const method = window._selectedPayMethod || 'cash';
                // ERP-75: Reject cash payment if cash tendered is less than total due
                if (method === 'cash') {
                    const tenderedEl = document.getElementById('pos-cash-tendered');
                    const tendered = tenderedEl ? parseFloat(tenderedEl.value) : total;
                    if (isNaN(tendered) || tendered < (total - 0.01)) {
                        Swal.showValidationMessage(
                            isAr
                                ? `المبلغ المستلم (${isNaN(tendered) ? 0 : tendered.toFixed(2)}) أقل من الإجمالي المطلوب (${total.toFixed(2)})!`
                                : `Cash tendered (${isNaN(tendered) ? '0.00' : tendered.toFixed(2)}) cannot be less than total due (${total.toFixed(2)})!`
                        );
                        return false;
                    }
                }
                let splitPayments = null;
                if (method === 'split') {
                    const cAmt = parseFloat(document.getElementById('pos-split-cash')?.value || 0);
                    const kAmt = parseFloat(document.getElementById('pos-split-card')?.value || 0);
                    if (isNaN(cAmt) || isNaN(kAmt) || cAmt < 0 || kAmt < 0 || Math.abs((cAmt + kAmt) - total) > 0.05) {
                        Swal.showValidationMessage(
                            isAr
                                ? `مجموع الدفع المقسّم (${(cAmt + kAmt).toFixed(2)}) يجب أن يساوي الإجمالي (${total.toFixed(2)})!`
                                : `Split amounts (${(cAmt + kAmt).toFixed(2)}) must equal total due (${total.toFixed(2)})!`
                        );
                        return false;
                    }
                    splitPayments = [
                        { method: 'cash', amount: Math.round(cAmt * 100) / 100 },
                        { method: 'instapay', amount: Math.round(kAmt * 100) / 100 }
                    ];
                }
                if (orderType === 'DELIVERY') {
                    const name = document.getElementById('del-name')?.value?.trim();
                    const phone = document.getElementById('del-phone')?.value?.trim();
                    const address = document.getElementById('del-address')?.value?.trim();
                    const notes = document.getElementById('del-notes')?.value?.trim();
                    if (!name) { Swal.showValidationMessage(isAr ? 'اسم العميل مطلوب' : 'Customer name is required'); return false; }
                    if (!phone) { Swal.showValidationMessage(isAr ? 'رقم التليفون مطلوب' : 'Phone number is required'); return false; }
                    if (!address) { Swal.showValidationMessage(isAr ? 'العنوان مطلوب' : 'Address is required'); return false; }
                    return { method, splitPayments, deliveryInfo: { name, phone, address, notes } };
                }
                return { method, splitPayments };
            }
        });

        if (!result.isConfirmed) return null;
        // حفظ بيانات التوصيل في الـ state
        if (result.value?.deliveryInfo) {
            this.posDeliveryCustomer = { ...result.value.deliveryInfo };
        }
        return result.value; // { method, deliveryInfo? }
    },

    selectCartItem(index) {
        this.posSelectedCartIndex = index;
        this.posNumpadBuffer = '';
        this.posShowNumpad = true;
    },
    updateCartQty(idx, delta) {
        const item = this.posCart[idx];
        
        // 🚀 Stock Validation for increment
        if (delta > 0 && item.has_no_bom && item.qty + delta > item.on_hand) {
            this.showToast(this.isArabic ? `عفواً، الرصيد المتاح ${item.on_hand} فقط` : `Sorry, only ${item.on_hand} available in stock`, "error");
            return;
        }

        item.qty += delta;
        if (item.qty <= 0) {
            this.posCart.splice(idx, 1);
            if (this.posSelectedCartIndex === idx) this.posSelectedCartIndex = null;
        }
    },
    // 🍽️ DINE-IN: Save order as draft & send to kitchen (no payment yet)
    async sendDineInToKitchen() {
        if (!this.activePOSSession) {
            this.showToast(this.isArabic ? "برجاء فتح وردية أولاً!" : "Please start a session first!", "error");
            return;
        }
        if (this.posCart.length === 0) {
            this.showToast(this.isArabic ? "الطلب فارغ!" : "Cart is empty!", "error");
            return;
        }
        if (!this.posTableNumber) {
            this.showToast(this.isArabic ? "اختر ترابيزة أولاً!" : "Please select a table first!", "error");
            return;
        }

        try {
            this.loading = true;
            const res = await fetch('/api/pos/orders/save_dine_in/', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                body: JSON.stringify({
                    opco: this.activeOpcoId,
                    session: this.activePOSSession.id,
                    table_number: this.posTableNumber,
                    guest_count: this.posGuestCount,
                    existing_order_id: this.posExistingOrderId || null,
                    lines: this.posCart.map(i => ({
                        material: i.id,
                        qty: i.qty,
                        unit_price: parseFloat(i.price.toFixed(2)),
                        subtotal: parseFloat((i.price * i.qty).toFixed(2)),
                        kitchen_notes: i.kitchen_notes || ''
                    }))
                })
            });

            if (res.ok) {
                const order = await res.json();
                this.posExistingOrderId = order.id;  // Track for future updates
                this.showToast(
                    this.isArabic ? `✅ تم إرسال الطلب للمطبخ! الطاولة ${this.posTableNumber}` : `✅ Order sent to kitchen! Table ${this.posTableNumber}`,
                    "success"
                );
                // Clear cart and go back to floor view
                this.posCart = [];
                this.posExistingOrderId = null;
                this.posTableNumber = '';
                this.posGuestCount = 1;
                this.posTab = 'floor_layout';
                await this.fetchFloorsAndTables();
            } else {
                const err = await res.json();
                this.showToast(err.error || "Error saving order", "error");
            }
        } catch (e) {
            console.error("Send to Kitchen Error:", e);
            this.showToast("Network Error", "error");
        } finally {
            this.loading = false;
        }
    },

    // 💳 REQUEST BILL: Pay existing Dine-In draft order from Floor Layout
    async requestTableBill(table) {
        if (!table.active_order_detail) {
            this.showToast(this.isArabic ? "لا يوجد طلب مرتبط بهذه الترابيزة" : "No order linked to this table", "error");
            return;
        }

        const orderId = table.active_order_detail.id;
        const orderTotal = parseFloat(table.active_order_total || table.active_order_detail.total_amount || 0);
        const discountAmt = parseFloat(table.active_order_detail.discount_amount || 0);
        const lines = table.active_order_detail.lines || [];
        const linesSub = lines.reduce((acc, l) => acc + parseFloat(l.subtotal || 0), 0);
        const storedSubtotal = linesSub > 0 ? Math.round(linesSub * 100) / 100 : Math.round(orderTotal / 1.26 * 100) / 100;
        const storedVAT = Math.round(storedSubtotal * 0.14 * 100) / 100;
        const storedSC  = Math.round(storedSubtotal * 0.12 * 100) / 100;

        const payResult = await this.showPaymentDialog({
            title: this.isArabic ? `شيك الحساب — ترابيزة ${table.number}` : `Bill — Table ${table.number}`,
            subtotal: storedSubtotal,
            vatAmount: storedVAT,
            serviceCharge: storedSC,
            discountAmount: discountAmt,
            promoLabel: table.active_order_detail.promo_code_text || '',
            orderType: 'DINE_IN'
        });

        if (!payResult) return;

        try {
            this.loading = true;
            const netTotal = Math.max(0, Math.round((storedSubtotal + storedVAT + storedSC - discountAmt) * 100) / 100);
            const payRes = await fetch(`/api/pos/orders/${orderId}/process_payment/`, {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                body: JSON.stringify({
                    payment_method: payResult.method,
                    net_total: netTotal,
                    split_payments: payResult.splitPayments || null
                })
            });

            if (payRes.ok) {
                this.showToast(
                    this.isArabic ? `✅ تم الدفع! ترابيزة ${table.number} — ${this.formatCurrency(netTotal)}` : `✅ Paid! Table ${table.number} — ${this.formatCurrency(netTotal)}`,
                    "success"
                );
                if (table.active_order_detail) {
                    this.printReceipt(table.active_order_detail, table.active_order_detail.lines);
                }
                this.showTableActionModal = false;
                this.refreshAllData();
            } else {
                const err = await payRes.json();
                this.showToast(err.error || "Payment Failed", "error");
            }
        } catch (e) {
            console.error("Request Bill Error:", e);
            this.showToast("Network Error", "error");
        } finally {
            this.loading = false;
        }
    },

    async checkoutOrder() {
        if (!this.activePOSSession) {
            this.showToast(this.isArabic ? "برجاء فتح وردية أولاً!" : "Please start a session first!", "error");
            return;
        }
        if (this.posCart.length === 0) {
            this.showToast(this.isArabic ? "العربة فارغة!" : "Cart is empty!", "error");
            return;
        }

        // 💳 شاشة الدفع الموحدة
        const orderTypeLabel = {
            'TAKEAWAY': this.isArabic ? 'تيك اواي' : 'Takeaway',
            'DELIVERY': this.isArabic ? 'توصيل' : 'Delivery',
            'DINE_IN':  this.isArabic ? 'محلي' : 'Dine-In',
        }[this.posOrderType] || this.posOrderType;

        const payResult = await this.showPaymentDialog({
            title: this.isArabic ? `تأكيد الطلب — ${orderTypeLabel}` : `Confirm Order — ${orderTypeLabel}`,
            subtotal: this.cartSubtotal,
            vatAmount: this.cartVAT,
            serviceCharge: this.cartServiceCharge,
            discountAmount: this.cartDiscountAmount,
            promoLabel: this.posDiscount.promoCodeText || '',
            orderType: this.posOrderType
        });

        if (!payResult) return;
        this.posPaymentMethod = payResult.method;

        const orderPayload = {
            opco: this.activeOpcoId,
            session: this.activePOSSession.id,
            order_type: this.posOrderType,
            payment_method: this.posPaymentMethod === 'split' ? 'cash' : this.posPaymentMethod,
            table_number: this.posTableNumber,
            guest_count: this.posGuestCount,
            total_amount: parseFloat(this.cartTotal.toFixed(2)),
            discount_type: this.posDiscount.type,
            discount_value: this.posDiscount.value,
            discount_amount: parseFloat(this.cartDiscountAmount.toFixed(2)),
            promo_code_text: this.posDiscount.promoCodeText || '',
            discount_approved_by: this.posDiscount.approvedBy || '',
            customer_name: payResult.deliveryInfo?.name || '',
            customer_phone: payResult.deliveryInfo?.phone || '',
            customer_address: payResult.deliveryInfo?.address || '',
            delivery_notes: payResult.deliveryInfo?.notes || '',
            lines: this.posCart.map(i => ({
                material: i.id,
                qty: i.qty,
                unit_price: parseFloat(i.price.toFixed(2)),
                subtotal: parseFloat((i.price * i.qty).toFixed(2)),
                kitchen_notes: i.kitchen_notes || ''
            }))
        };
        const paymentPayload = {
            payment_method: payResult.method,
            split_payments: payResult.splitPayments || null,
            customer_name: payResult.deliveryInfo?.name || '',
            customer_phone: payResult.deliveryInfo?.phone || '',
            customer_address: payResult.deliveryInfo?.address || '',
            delivery_notes: payResult.deliveryInfo?.notes || ''
        };

        // 📶 Offline POS Queue fallback when browser is offline
        if (typeof navigator !== 'undefined' && navigator.onLine === false) {
            this.queueOfflinePOSOrder(orderPayload, paymentPayload);
            return;
        }

        let createdOrderId = null;
        try {
            this.loading = true;
            const res = await fetch('/api/pos/orders/', {
                method: 'POST',
                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                body: JSON.stringify(orderPayload)
            });

            if (res.ok) {
                const order = await res.json();
                createdOrderId = order.id;

                // Link Dine-In order to table
                if (this.posOrderType === 'DINE_IN' && this.posTableNumber) {
                    const tableObj = this.posTables.find(t => t.number === this.posTableNumber);
                    if (tableObj) {
                        try {
                            await fetch(`/api/pos/tables/${tableObj.id}/assign_order/`, {
                                method: 'POST',
                                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                                body: JSON.stringify({ order_id: order.id, current_guests: this.posGuestCount })
                            });
                        } catch (e) {
                            console.error("Error assigning table during checkout:", e);
                        }
                    }
                }

                // Process Payment & register delivery customer if needed (supports Split Payment)
                const payBody = { ...paymentPayload };

                const payRes = await fetch(`/api/pos/orders/${order.id}/process_payment/`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify(payBody)
                });

                if (payRes.ok) {
                    this.showToast(this.isArabic ? "تم تأكيد الطلب بنجاح!" : "Order Confirmed!", "success");
                    if (payResult.deliveryInfo) {
                        order.customer_name = payResult.deliveryInfo.name || '';
                        order.customer_phone = payResult.deliveryInfo.phone || '';
                        order.customer_address = payResult.deliveryInfo.address || '';
                        order.delivery_notes = payResult.deliveryInfo.notes || '';
                    }
                    this.printReceipt(order, this.posCart);
                    // ERP-74: Increment ticket counter by updating posOrdersHistory immediately
                    if (!Array.isArray(this.posOrdersHistory)) this.posOrdersHistory = [];
                    this.posOrdersHistory.unshift(order);
                    if (typeof this.fetchOrdersHistory === 'function') this.fetchOrdersHistory();
                    this.posCart = [];
                    this.clearDiscount();
                    this.posTableNumber = '';
                    this.posGuestCount = 1;
                    // إعادة تعيين بيانات التوصيل
                    this.posDeliveryCustomer = { name: '', phone: '', address: '', notes: '' };
                    if (this.posMode === 'direct') {
                        this.posOrderType = 'TAKEAWAY';
                    } else {
                        this.posOrderType = 'DINE_IN';
                    }
                    this.refreshAllData();
                } else {
                    const err = await payRes.json().catch(() => ({}));
                    this.showToast(this.formatApiError(err, "Payment Failed"), "error");
                }
            } else {
                const err = await res.json().catch(() => ({}));
                this.showToast(this.formatApiError(err, "Order Failed"), "error");
            }
        } catch (e) {
            console.error("POS Checkout Error (queuing offline):", e);
            // ERP-157: Preserve createdOrderId if order was already saved before network drop so sync won't duplicate it
            this.queueOfflinePOSOrder(orderPayload, paymentPayload, createdOrderId);
        } finally {
            this.loading = false;
        }
    },

    queueOfflinePOSOrder(orderPayload, paymentPayload, createdOrderId = null) {
        try {
            const key = 'redivio_pos_offline_queue';
            const queue = JSON.parse(localStorage.getItem(key) || '[]');
            const localRef = `OFFLINE-${Date.now().toString().slice(-6)}`;
            queue.push({ localRef, createdOrderId, createdAt: new Date().toISOString(), orderPayload, paymentPayload });
            localStorage.setItem(key, JSON.stringify(queue));
            this.posOfflineQueueCount = queue.length;
            this.printReceipt({ order_ref: localRef, total_amount: orderPayload.total_amount, payment_method: paymentPayload.payment_method }, this.posCart);
            this.posCart = [];
            this.clearDiscount();
            this.showToast(
                this.isArabic
                    ? `لا يوجد اتصال — تم حفظ الطلب (${localRef}) محلياً وسيتم رفعه تلقائياً عند عودة الإنترنت.`
                    : `Offline mode: order ${localRef} queued locally and will sync automatically when back online.`,
                'warning'
            );
        } catch (err) {
            this.showToast(this.isArabic ? 'تعذر حفظ الطلب محلياً' : 'Could not queue offline order', 'error');
        }
    },

    async syncOfflinePOSOrders() {
        const key = 'redivio_pos_offline_queue';
        let queue = [];
        try { queue = JSON.parse(localStorage.getItem(key) || '[]'); } catch (e) { queue = []; }
        if (!queue.length) { this.posOfflineQueueCount = 0; return; }
        const remaining = [];
        let synced = 0;
        let lastError = '';
        for (const item of queue) {
            try {
                let orderId = item.createdOrderId || null;
                if (!orderId) {
                    const res = await fetch('/api/pos/orders/', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                        body: JSON.stringify(item.orderPayload)
                    });
                    if (!res.ok) {
                        const err = await res.json().catch(() => ({}));
                        lastError = this.formatApiError(err, 'Order sync failed');
                        remaining.push({ ...item, lastError });
                        continue;
                    }
                    const order = await res.json();
                    orderId = order.id;
                    item.createdOrderId = orderId;
                }
                const payRes = await fetch(`/api/pos/orders/${orderId}/process_payment/`, {
                    method: 'POST',
                    headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                    body: JSON.stringify(item.paymentPayload)
                });
                // ERP-157: Never silently drop an offline order whose payment was refused!
                if (!payRes.ok) {
                    const err = await payRes.json().catch(() => ({}));
                    lastError = this.formatApiError(err, 'Payment refused during sync');
                    remaining.push({ ...item, createdOrderId: orderId, lastError });
                    continue;
                }
                synced++;
            } catch (e) {
                remaining.push(item);
            }
        }
        localStorage.setItem(key, JSON.stringify(remaining));
        this.posOfflineQueueCount = remaining.length;
        if (synced > 0) {
            this.showToast(
                this.isArabic ? `تمت مزامنة ${synced} طلب معلق بنجاح!` : `Synced ${synced} offline POS order(s) successfully!`,
                'success'
            );
            this.refreshAllData();
        }
        if (remaining.length > 0 && lastError) {
            this.showToast(
                this.isArabic
                    ? `تعذرت مزامنة ${remaining.length} طلب: ${lastError}`
                    : `${remaining.length} offline order(s) could not be synced: ${lastError}`,
                'error'
            );
        }
    },
    printReceipt(order, cart) {
        const date = new Date().toLocaleString();

        // ===== حساب المبالغ بشكل صحيح =====
        // السعر المُدخل دائماً غير شامل الضرائب
        
        // البحث عن صنف خدمة التوصيل
        const deliveryItem = cart.find(i => {
            const sku = (i.sku || i.material_sku || '').toUpperCase();
            const name = (i.name || i.material_name || '').toLowerCase();
            return sku === 'DELIVERY' || name.includes('delivery') || name.includes('توصيل');
        });
        const deliveryFee = deliveryItem ? (Number(deliveryItem.price || deliveryItem.unit_price) * deliveryItem.qty) : 0;
        
        // سلة الأصناف بدون التوصيل لكي لا يظهر في القائمة
        const filteredCart = cart.filter(i => i !== deliveryItem);

        const foodSubtotal = Math.round(
            filteredCart.reduce((s, i) => s + (Number(i.price || i.unit_price) * Number(i.qty)), 0) * 100
        ) / 100;

        const subtotal = Math.round((foodSubtotal + deliveryFee) * 100) / 100;
        const vatAmount = Math.round(
            cart.reduce((s, i) => {
                const lineSub = Number(i.price || i.unit_price || 0) * Number(i.qty || 0);
                const rate = (i.tax_rate !== undefined && i.tax_rate !== null && i.tax_rate !== '') ? Number(i.tax_rate) : 14;
                return s + (lineSub * rate / 100);
            }, 0) * 100
        ) / 100;
        // رسوم الخدمة 12% — فقط للمحلي (Dine-In)
        const serviceCharge = order.order_type === 'DINE_IN'
            ? Math.round(subtotal * 0.12 * 100) / 100
            : 0;
        const grossTotal     = Math.round((subtotal + vatAmount + serviceCharge) * 100) / 100;
        const discountAmount = Math.round((Number(order.discount_amount) || this.cartDiscountAmount || 0) * 100) / 100;
        const total          = Math.round(Math.max(0, grossTotal - discountAmount) * 100) / 100;

        const brandColor = this.activeOpco && this.activeOpco.brand_color ? this.activeOpco.brand_color : '#1e293b';
        const currency = this.activeOpco ? this.activeOpco.currency : 'EGP';
        const orderRef = order.order_ref || 'DRAFT-POS';
        const cashierName = this.companyUsers.find(u => u.id === this.posActiveCashierId)?.user_details.email || this.user.email || 'Admin';
        const customerName = order.customer_name || '';
        const customerPhone = order.customer_phone || '';
        const customerAddress = order.customer_address || '';
        const deliveryNotes = order.delivery_notes || order.notes || '';
        
        // Corporate Logo (with SVG Fallback)
        let logoUrl = '';
        if (this.activeOpco && this.activeOpco.logo) {
            logoUrl = this.activeOpco.logo;
            if (logoUrl.startsWith('/')) {
                logoUrl = window.location.origin + logoUrl;
            }
        } else {
            const logoSvg = `<svg width="100" height="100" viewBox="0 0 100 100" xmlns="http://www.w3.org/2000/svg">
                <circle cx="50" cy="50" r="48" fill="none" stroke="${brandColor}" stroke-width="2"/>
                <text x="50" y="55" font-family="Arial" font-size="14" font-weight="bold" fill="${brandColor}" text-anchor="middle">LOGO</text>
            </svg>`;
            logoUrl = `data:image/svg+xml;base64,${btoa(logoSvg)}`;
        }
        
        // Barcode and QR APIs
        const barcodeUrl = `https://barcode.tec-it.com/barcode.ashx?data=${orderRef}&code=Code128&translate-esc=true`;
        const qrData = `REDIVIO-POS|${orderRef}|${total}|${this.activeOpco?.name || 'Restaurant'}`;
        const qrUrl = `https://api.qrserver.com/v1/create-qr-code/?size=120x120&data=${encodeURIComponent(qrData)}`;

        const html = `
            <html>
            <head>
                <title>Receipt - ${orderRef}</title>
                <style>
                    @import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;700;900&display=swap');
                    body { 
                        font-family: 'Inter', sans-serif; 
                        padding: 30px 20px; 
                        color: #1e293b; 
                        max-width: 380px; 
                        margin: 0 auto; 
                        background: #fff; 
                        line-height: 1.4; 
                    }
                    .header { text-align: center; margin-bottom: 25px; border-bottom: 3px solid ${brandColor}; padding-bottom: 20px; }
                    .logo-img { width: 80px; height: 80px; object-fit: contain; margin-bottom: 15px; }
                    .company-name { font-size: 24px; font-weight: 900; text-transform: uppercase; letter-spacing: -0.02em; color: ${brandColor}; }
                    .order-info { 
                        background: #f8fafc; 
                        padding: 15px; 
                        border-radius: 12px; 
                        margin: 20px 0; 
                        text-align: center;
                        border: 1px solid #e2e8f0;
                    }
                    .order-ref { font-weight: 900; font-size: 16px; color: ${brandColor}; margin-bottom: 5px; }
                    .order-meta { font-size: 11px; font-weight: 700; color: #64748b; text-transform: uppercase; }
                    .cashier-meta { font-size: 10px; font-weight: 900; color: #1e293b; margin-top: 8px; padding-top: 8px; border-top: 1px solid #e2e8f0; text-transform: uppercase; }
                    
                    .items { margin: 20px 0; }
                    .item-row { display: flex; justify-content: space-between; margin-bottom: 12px; }
                    .item-info { flex: 1; }
                    .item-name { font-weight: 800; font-size: 14px; color: #0f172a; }
                    .item-details { font-size: 11px; color: #64748b; font-weight: 600; }
                    .item-price { font-weight: 800; font-size: 14px; color: #0f172a; }
                    
                    .divider { border-top: 1px dashed #e2e8f0; margin: 15px 0; }
                    
                    .summary { margin-top: 20px; background: #f1f5f9; padding: 15px; border-radius: 12px; }
                    .summary-line { display: flex; justify-content: space-between; font-size: 13px; font-weight: 600; color: #475569; margin-bottom: 5px; }
                    .total-line { 
                        display: flex; 
                        justify-content: space-between; 
                        font-size: 22px; 
                        font-weight: 900; 
                        margin-top: 10px; 
                        padding-top: 10px; 
                        border-top: 2px solid ${brandColor}; 
                        color: ${brandColor};
                    }
                    
                    .barcodes { margin-top: 30px; text-align: center; }
                    .footer { text-align: center; margin-top: 30px; font-size: 10px; color: #94a3b8; font-weight: 600; }
                    
                    @media print {
                        body { padding: 10px; }
                    }
                </style>
            </head>
            <body>
                <div class="header">
                    <img src="${logoUrl}" class="logo-img">
                    <div class="company-name">${this.activeOpco ? this.activeOpco.name : 'REDIVIO ERP'}</div>
                    <div style="font-size: 11px; font-weight: 700; color: #64748b; margin-top: 5px;">${date}</div>
                </div>

                <div class="order-info">
                    <div class="order-ref"># ${orderRef}</div>
                    <div class="order-meta">
                        ${this.isArabic ? 'النوع' : 'Type'}: ${order.order_type} | 
                        ${this.isArabic ? 'الدفع' : 'Pay'}: ${order.payment_method}
                    </div>
                    ${(order.order_type === 'DINE_IN' || order.table_number) ? `
                    <div class="order-meta" style="margin-top: 5px; font-weight: 800; color: #1e293b;">
                        ${this.isArabic ? 'الترابيزة' : 'Table'}: ${order.table_number || '---'} | 
                        ${this.isArabic ? 'عدد الأفراد' : 'Guests'}: ${order.guest_count || 1}
                    </div>
                    ` : ''}
                    <div class="cashier-meta">
                        ${this.isArabic ? 'الكاشير' : 'Cashier'}: ${cashierName}
                    </div>
                    ${order.order_type === 'DELIVERY' ? `
                    <div class="order-meta" style="margin-top: 10px; padding-top: 8px; border-top: 1px dashed #e2e8f0; text-align: ${this.isArabic ? 'right' : 'left'}; direction: ${this.isArabic ? 'rtl' : 'ltr'};">
                        <div style="font-weight: 900; color: ${brandColor}; margin-bottom: 6px; font-size: 13px;">
                            🚚 ${this.isArabic ? 'بيانات التوصيل' : 'DELIVERY DETAILS'}
                        </div>
                        ${customerName ? `
                        <div style="font-size: 12px; color: #0f172a; font-weight: 800;">
                            👤 ${customerName}
                        </div>
                        ` : ''}
                        ${customerPhone ? `
                        <div style="font-size: 12px; color: #0f172a; font-weight: 800; margin-top: 2px;">
                            📞 ${customerPhone}
                        </div>
                        ` : ''}
                        ${customerAddress ? `
                        <div style="font-size: 11px; color: #475569; margin-top: 2px; font-weight: 700; white-space: pre-line;">
                            📍 ${customerAddress}
                        </div>
                        ` : ''}
                        ${deliveryNotes ? `
                        <div style="font-size: 11px; color: #ef4444; margin-top: 4px; font-weight: 700; font-style: italic; border-${this.isArabic ? 'right' : 'left'}: 2px solid #ef4444; padding-${this.isArabic ? 'right' : 'left'}: 5px;">
                            📝 ${deliveryNotes}
                        </div>
                        ` : ''}
                    </div>
                    ` : ''}
                </div>

                <div class="items">
                    ${filteredCart.map(i => {
                        const note = (i.kitchen_notes || i.notes || "").trim();
                        return `
                            <div class="item-row">
                                <div class="item-info">
                                    <div class="item-name">${i.name || i.material_name}</div>
                                    ${note ? `<div style="font-size:10px; color: #2563eb; font-weight: 800; margin: 3px 0; border-left: 2px solid #2563eb; padding-left: 5px; font-style: italic;">* ${note}</div>` : ''}
                                    <div class="item-details">${i.qty} x ${Number(i.price || i.unit_price).toFixed(2)}</div>
                                </div>
                                <div class="item-price">${((i.price || i.unit_price) * i.qty).toFixed(2)}</div>
                            </div>
                        `;
                    }).join('')}
                </div>

                <div class="summary">
                    <div class="summary-line">
                        <span>${this.isArabic ? 'المجموع الفرعي' : 'Subtotal'}</span>
                        <span>${foodSubtotal.toFixed(2)}</span>
                    </div>
                    ${deliveryFee > 0 ? `
                    <div class="summary-line">
                        <span>${this.isArabic ? 'خدمة التوصيل' : 'Delivery Service'}</span>
                        <span>${deliveryFee.toFixed(2)}</span>
                    </div>` : ''}
                    <div class="summary-line">
                        <span>${this.isArabic ? 'ضريبة القيمة المضافة' : 'VAT'}</span>
                        <span>${vatAmount.toFixed(2)}</span>
                    </div>
                    ${serviceCharge > 0 ? `
                    <div class="summary-line">
                        <span>${this.isArabic ? 'رسوم الخدمة (12%)' : 'Service Charge (12%)'}</span>
                        <span>${serviceCharge.toFixed(2)}</span>
                    </div>` : ''}
                    ${discountAmount > 0 ? `
                    <div class="summary-line" style="color:#d97706;">
                        <span>🏷️ ${this.isArabic ? 'خصم' : 'Discount'}${order.promo_code_text ? ' — ' + order.promo_code_text : ''}</span>
                        <span>- ${discountAmount.toFixed(2)}</span>
                    </div>` : ''}
                    <div style="border-top: 1px dashed #cbd5e1; margin: 10px 0;"></div>
                    <div class="total-line">
                        <span>${this.isArabic ? 'الإجمالي الصافي' : 'NET TOTAL'}</span>
                        <span>${total.toFixed(2)} <small style="font-size: 14px;">${currency}</small></span>
                    </div>
                </div>

                <div class="barcodes">
                    <img src="${barcodeUrl}" style="height: 45px; width: auto; margin-bottom: 15px; filter: grayscale(1);">
                    <br>
                    <img src="${qrUrl}" style="width: 120px; height: 120px; border: 4px solid #fff; box-shadow: 0 4px 12px rgba(0,0,0,0.1); border-radius: 8px;">
                    <div style="font-size: 10px; margin-top: 8px; font-weight: 800; letter-spacing: 0.1em; color: #94a3b8;">SCAN TO VERIFY</div>
                </div>

                <div class="footer">
                    <p>${this.isArabic ? 'شكراً لزيارتكم ونتمنى رؤيتكم قريباً' : 'THANK YOU FOR YOUR VISIT! SEE YOU AGAIN.'}</p>
                    <p style="font-size: 9px; margin-top: 8px;">${this.activeOpco?.tax_id ? 'Tax ID: ' + this.activeOpco.tax_id : ''}</p>
                    <p style="font-size: 8px; margin-top: 15px; opacity: 0.5;">Tax Invoice Generated by REDIVIO CLOUD POS</p>
                </div>
                <div class="no-print" style="margin-top:16px;text-align:center;">
                    <button onclick="window.print()" style="background:#3360BC;color:#fff;border:none;padding:8px 20px;border-radius:8px;font-weight:700;cursor:pointer;">${this.isArabic ? 'طباعة الإيصال' : 'Print Receipt'}</button>
                    <button onclick="window.close()" style="background:#e2e8f0;color:#0f172a;border:none;padding:8px 16px;border-radius:8px;font-weight:700;cursor:pointer;margin-left:8px;">${this.isArabic ? 'إغلاق' : 'Close'}</button>
                </div>
            </body>
            </html>
        `;
        
        // ERP-65: Use a hidden iframe for printing so cancelling print never freezes the POS tab
        const existingFrame = document.getElementById('redivio-pos-print-frame');
        if (existingFrame) existingFrame.remove();
        const iframe = document.createElement('iframe');
        iframe.id = 'redivio-pos-print-frame';
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        document.body.appendChild(iframe);
        const doc = iframe.contentWindow.document;
        doc.open();
        doc.write(html);
        doc.close();
        setTimeout(() => {
            try {
                iframe.contentWindow.focus();
                iframe.contentWindow.print();
            } catch (e) {}
            setTimeout(() => { iframe.remove(); }, 1000);
        }, 250);
    },

    async endSession() {
        // 1. Show Preview First
        try {
            this.loading = true;
            const termParam = this.selectedTerminalId ? '&terminal=' + this.selectedTerminalId : '';
            const prevRes = await fetch('/api/pos/orders/session_preview/?opco=' + this.activeOpcoId + termParam);
            if (prevRes.ok) {
                const summary = await prevRes.json();
                const ar = this.isArabic;
                const expectedCash = Number(summary.expected_cash || 0);
                const { value: actualBalance } = await Swal.fire({
                    title: ar ? 'إغلاق الوردية وتصفية الحساب' : 'Close Shift & Settlement',
                    html: `
                        <div style="text-align:${ar ? 'right' : 'left'}; font-size: 14px;" dir="${ar ? 'rtl' : 'ltr'}">
                            <p>${ar ? 'رصيد البداية' : 'Opening Balance'}: <b>${Number(summary.opening_balance).toFixed(2)}</b></p>
                            <div style="margin: 10px 0; padding: 10px; background:#f8fafc; border-radius: 10px; border: 1px solid #e2e8f0;">
                                <p style="color:#059669">${ar ? 'مبيعات كاش (+)' : 'Cash Sales (+)'}: <b>${Number(summary.cash_sales).toFixed(2)}</b></p>
                                <p style="color:#6366f1">${ar ? 'مبيعات إلكترونية (InstaPay)' : 'Electronic Sales (InstaPay)'}: <b>${Number(summary.instapay_sales).toFixed(2)}</b></p>
                                <p style="color:#f43f5e">${ar ? 'مبيعات آجلة (Credit)' : 'Credit Sales'}: <b>${Number(summary.credit_sales).toFixed(2)}</b></p>
                            </div>
                            <p>${ar ? 'إجمالي المصاريف (-)' : 'Total Cash Out (-)'}: <b style="color:#dc2626">${Number(summary.total_expenses).toFixed(2)}</b></p>
                            <hr style="margin:10px 0;">
                            <p style="font-size:17px">${ar ? 'الرصيد النقدي المتوقع' : 'Expected Cash in Drawer'}: <b style="color:#0f172a">${expectedCash.toFixed(2)}</b></p>
                            <p style="font-size:11px; color:#64748b">${ar ? '*(لا يشمل البطاقات أو التحويل الإلكتروني)*' : '*(Excludes card and electronic transfers)*'}</p>
                            <br>
                            <label style="font-weight:700;">${ar ? 'أدخل المبلغ الفعلي الموجود في الدرج الآن:' : 'Enter actual counted cash in drawer:'}</label>
                        </div>
                    `,
                    input: 'number',
                    inputAttributes: { step: '0.01', min: '0', placeholder: '0.00' },
                    inputValue: '',
                    inputValidator: (val) => {
                        if (val === '' || val === null || isNaN(parseFloat(val)) || parseFloat(val) < 0) {
                            return ar ? 'برجاء إدخال المبلغ الفعلي المعدود في الدرج' : 'Please enter the actual counted cash amount';
                        }
                    },
                    showCancelButton: true,
                    cancelButtonText: ar ? 'إلغاء' : 'Cancel',
                    confirmButtonText: ar ? 'تأكيد الإغلاق' : 'Confirm Close'
                });

                if (actualBalance === undefined || actualBalance === null) return;
                const diff = Number((parseFloat(actualBalance || 0) - expectedCash).toFixed(2));
                let varianceReason = '';
                if (Math.abs(diff) >= 0.01) {
                    const confirmDiff = await Swal.fire({
                        icon: 'warning',
                        title: ar ? 'يوجد فرق نقدي بالدرج' : 'Cash Variance Detected',
                        text: ar
                            ? `الفرق بين الفعلي والمتوقع هو ${diff.toFixed(2)}. يرجى إدخال سبب الفرق للمتابعة:`
                            : `Difference between counted and expected cash is ${diff.toFixed(2)}. Enter variance reason to proceed:`,
                        input: 'text',
                        inputPlaceholder: ar ? 'سبب العجز أو الزيادة...' : 'Reason for shortage / overage...',
                        inputValidator: (v) => {
                            if (!v || !v.trim()) return ar ? 'يرجى ذكر سبب الفرق النقدي' : 'Please provide a reason for the cash variance';
                        },
                        showCancelButton: true,
                        confirmButtonText: ar ? 'متابعة الإغلاق' : 'Proceed & Close',
                        cancelButtonText: ar ? 'مراجعة العد' : 'Recount'
                    });
                    if (!confirmDiff.isConfirmed) return;
                    varianceReason = (confirmDiff.value || '').trim();
                }
                
                const res = await fetch('/api/pos/orders/close_session/', {
                    method: 'POST',
                    headers: {
                        'Content-Type': 'application/json',
                        'X-CSRFToken': this.getCookie('csrftoken')
                    },
                    body: JSON.stringify({ 
                        opco: this.activeOpcoId,
                        actual_balance: actualBalance,
                        variance_reason: varianceReason,
                        terminal: this.selectedTerminalId
                    })
                });

                if (res.ok) {
                    const data = await res.json();
                    this.activePOSSession = null;
                    this.showToast(this.isArabic ? "تم إغلاق الوردية" : "Shift closed");
                } else {
                    const errData = await res.json().catch(() => ({}));
                    const errMsg = errData.error || (this.isArabic ? "حدث خطأ أثناء إغلاق الوردية" : "Error closing session");
                    Swal.fire({
                        icon: 'error',
                        title: this.isArabic ? 'لا يمكن إغلاق الوردية' : 'Cannot Close Shift',
                        text: errMsg,
                        confirmButtonText: this.isArabic ? 'حسناً' : 'OK',
                        confirmButtonColor: '#ef4444'
                    });
                }
            }
        } catch (e) {
            this.showToast(this.isArabic ? "حدث خطأ أثناء إغلاق الوردية" : "Error closing session", "error");
        } finally {
            this.loading = false;
        }
    },

    async addCashTransaction(defaultType = 'OUT') {
        if (!this.activePOSSession) {
            this.showToast(this.isArabic ? "برجاء فتح وردية أولاً!" : "Please start a session first!", "error");
            return;
        }
        const ar = this.isArabic;
        const initialType = (defaultType === 'IN') ? 'IN' : 'OUT';

        const { value: formValues } = await Swal.fire({
            title: ar ? 'إدارة النقدية بالخزينة' : 'Cash Drawer Management',
            html: `
                <div style="text-align:${ar ? 'right' : 'left'}" dir="${ar ? 'rtl' : 'ltr'}" class="space-y-4">
                    <div class="mb-3">
                        <label style="font-weight:bold; font-size:12px; color:#666; display:block; margin-bottom:5px;">${ar ? 'نوع العملية' : 'Transaction Type'}</label>
                        <select id="swal-type" class="swal2-input" style="margin: 0; width: 100%;">
                            <option value="OUT" ${initialType === 'OUT' ? 'selected' : ''}>${ar ? 'صرف / سحب نقدي' : 'Cash Out'}</option>
                            <option value="IN" ${initialType === 'IN' ? 'selected' : ''}>${ar ? 'إيداع / توريد نقدي' : 'Cash In'}</option>
                        </select>
                    </div>
                    <div class="mb-3">
                        <label style="font-weight:bold; font-size:12px; color:#666; display:block; margin-bottom:5px;">${ar ? 'المبلغ' : 'Amount'}</label>
                        <input id="swal-amount" class="swal2-input" type="number" step="0.01" min="0.01" placeholder="0.00" style="margin: 0; width: 100%;">
                    </div>
                    <div class="mb-3">
                        <label style="font-weight:bold; font-size:12px; color:#666; display:block; margin-bottom:5px;">${ar ? 'السبب / البيان' : 'Reason / Notes'}</label>
                        <input id="swal-reason" class="swal2-input" type="text" placeholder="${ar ? 'مثلاً: مصاريف تشغيل، توريد عهدة...' : 'e.g. Operating expense, drawer top-up...'}" style="margin: 0; width: 100%;">
                    </div>
                </div>
            `,
            focusConfirm: false,
            showCancelButton: true,
            showLoaderOnConfirm: true,
            confirmButtonText: this.isArabic ? 'تأكيد وحفظ' : 'Confirm & Save',
            cancelButtonText: this.isArabic ? 'إلغاء' : 'Cancel',
            preConfirm: async () => {
                const type = document.getElementById('swal-type').value;
                const amount = document.getElementById('swal-amount').value;
                const reason = document.getElementById('swal-reason').value;
                if (!amount || Number(amount) <= 0) {
                    Swal.showValidationMessage(this.isArabic ? 'برجاء إدخال مبلغ صحيح' : 'Please enter a valid amount');
                    return false;
                }
                if (!reason || !reason.trim()) {
                    Swal.showValidationMessage(this.isArabic ? 'برجاء إدخال سبب العملية' : 'Please enter a reason');
                    return false;
                }
                // ERP-93: Submit inside preConfirm so rejected cash-out keeps modal open with typed values
                try {
                    const res = await fetch('/api/pos/orders/add_transaction/', {
                        method: 'POST',
                        headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                        body: JSON.stringify({
                            opco: this.activeOpcoId,
                            type,
                            amount,
                            reason,
                            terminal: this.selectedTerminalId
                        })
                    });
                    if (!res.ok) {
                        const err = await res.json().catch(() => ({}));
                        Swal.showValidationMessage(this.formatApiError(err, this.isArabic ? 'تم رفض العملية' : 'Transaction refused'));
                        return false;
                    }
                    return { type, amount, reason };
                } catch (e) {
                    Swal.showValidationMessage(this.isArabic ? 'خطأ في الاتصال بالسيرفر' : 'Network Error');
                    return false;
                }
            }
        });

        if (!formValues) return;

        this.showToast(this.isArabic ? "تم تسجيل العملية وطباعة الإيصال" : "Transaction recorded & Receipt printed", "success");
        this.printExpenseReceipt({
            type: formValues.type,
            amount: formValues.amount,
            reason: formValues.reason,
            cashier: this.user.name || 'Admin',
            session_id: this.activePOSSession.id
        });
        this.refreshAllData();
    },

    printExpenseReceipt(data) {
        const date = new Date().toLocaleString();
        const currency = this.activeOpco ? this.activeOpco.currency : 'EGP';
        const companyName = this.activeOpco ? this.activeOpco.name : 'REDIVIO POS';

        const html = `
            <html>
            <head>
                <title>${data.type === 'IN' ? 'Receipt Voucher' : 'Expense Voucher'}</title>
                <style>
                    body { font-family: 'Courier New', Courier, monospace; padding: 20px; text-align: center; line-height: 1.4; }
                    .header { border-bottom: 2px solid #000; padding-bottom: 10px; margin-bottom: 20px; }
                    .title { font-size: 20px; font-weight: bold; text-transform: uppercase; margin: 10px 0; }
                    .detail-row { display: flex; justify-content: space-between; margin: 8px 0; font-size: 14px; }
                    .amount-box { border: 2px solid #000; padding: 15px; font-size: 24px; font-weight: bold; margin: 20px 0; }
                    .footer { margin-top: 30px; font-size: 12px; border-top: 1px dashed #000; padding-top: 10px; }
                    .signature { margin-top: 40px; display: flex; justify-content: space-between; }
                    .sig-line { border-top: 1px solid #000; width: 100px; padding-top: 5px; }
                </style>
            </head>
            <body>
                <div class="header">
                    <div class="title">${data.type === 'IN' ? (this.isArabic ? 'إيصال إيداع نقدية' : 'CASH IN VOUCHER') : (this.isArabic ? 'إيصال صرف نقدية' : 'CASH OUT VOUCHER')}</div>
                    <div>${companyName}</div>
                </div>
                
                <div class="detail-row">
                    <span>Date / الوقت:</span>
                    <span>${date}</span>
                </div>
                <div class="detail-row">
                    <span>Session ID / الوردية:</span>
                    <span>#${data.session_id}</span>
                </div>
                <div class="detail-row">
                    <span>Cashier / الكاشير:</span>
                    <span>${data.cashier}</span>
                </div>
                
                <div class="divider" style="border-top:1px dashed #000; margin:15px 0;"></div>
                
                <div style="text-align:left; margin-bottom:10px; font-weight:bold;">Reason / البيان:</div>
                <div style="text-align:left; font-size:16px; margin-bottom:20px; padding:10px; background:#f9f9f9;">${data.reason}</div>
                
                <div class="amount-box">
                    ${Number(data.amount).toFixed(2)} ${currency}
                </div>
                
                <div class="signature">
                    <div>
                        <div class="sig-line">Cashier</div>
                    </div>
                    <div>
                        <div class="sig-line">Supervisor</div>
                    </div>
                </div>
                
                <div class="footer">
                    <p>REDIVIO POS System - Printed on ${date}</p>
                </div>
            </body>
            </html>
        `;
        // ERP-65: Non-blocking hidden iframe print for expense voucher
        const existingFrame = document.getElementById('redivio-pos-voucher-frame');
        if (existingFrame) existingFrame.remove();
        const iframe = document.createElement('iframe');
        iframe.id = 'redivio-pos-voucher-frame';
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        document.body.appendChild(iframe);
        const doc = iframe.contentWindow.document;
        doc.open();
        doc.write(html);
        doc.close();
        setTimeout(() => {
            try {
                iframe.contentWindow.focus();
                iframe.contentWindow.print();
            } catch (e) {}
            setTimeout(() => { iframe.remove(); }, 1000);
        }, 200);
    },

    exportReportToExcel(reportType) {
        let filename = '';
        let headers = [];
        let rows = [];
        
        const currency = this.activeOpco ? this.activeOpco.currency : 'EGP';

        if (reportType === 'detailed_sales') {
            filename = `Detailed_Sales_Report_${Date.now()}.csv`;
            headers = [
                this.isArabic ? 'الاسم' : 'Item Name',
                this.isArabic ? 'المجموعة' : 'Category',
                this.isArabic ? 'الكمية المباعة' : 'Qty Sold',
                this.isArabic ? 'إجمالي المبيعات' : 'Total Revenue',
                this.isArabic ? 'إجمالي التكلفة' : 'Total Cost',
                this.isArabic ? 'مجمل الربح' : 'Gross Profit'
            ];
            (this.posStats.top_items || []).forEach(item => {
                const gross = item.total_sales - item.total_cost;
                rows.push([
                    item.name,
                    item.category,
                    item.qty,
                    `${item.total_sales.toFixed(2)} ${currency}`,
                    `${item.total_cost.toFixed(2)} ${currency}`,
                    `${gross.toFixed(2)} ${currency}`
                ]);
            });
        } else if (reportType === 'cash_log') {
            filename = `Cash_Drawer_Log_${Date.now()}.csv`;
            headers = [
                this.isArabic ? 'التاريخ والوقت' : 'Date & Time',
                this.isArabic ? 'نوع العملية' : 'Type',
                this.isArabic ? 'المبلغ' : 'Amount',
                this.isArabic ? 'السبب والبيان' : 'Reason / Description',
                this.isArabic ? 'الكاشير' : 'Cashier'
            ];
            (this.posStats.cash_transactions || []).forEach(t => {
                rows.push([
                    t.created_at,
                    t.type === 'IN' ? (this.isArabic ? 'إيداع' : 'Deposit') : (this.isArabic ? 'سحب / مصروفات' : 'Withdrawal'),
                    `${t.amount.toFixed(2)} ${currency}`,
                    t.reason,
                    t.cashier
                ]);
            });
        } else if (reportType === 'pl_summary') {
            filename = `Profit_Loss_Summary_${Date.now()}.csv`;
            headers = [
                this.isArabic ? 'البند' : 'Account Description',
                this.isArabic ? 'المبلغ' : 'Amount'
            ];
            const stats = this.posStats;
            rows = [
                [this.isArabic ? 'إجمالي الإيرادات مبيعات' : 'Total Sales Revenue', `${stats.total_revenue.toFixed(2)} ${currency}`],
                [this.isArabic ? 'تكلفة البضاعة المباعة (COGS)' : 'Cost of Goods Sold (COGS)', `-${stats.total_cogs.toFixed(2)} ${currency}`],
                [this.isArabic ? 'مجمل الربح' : 'Gross Profit', `${stats.gross_profit.toFixed(2)} ${currency}`],
                [this.isArabic ? 'مشتريات مخزنية (-)' : 'Inventory Purchases (-)', `-${stats.total_purchases.toFixed(2)} ${currency}`],
                [this.isArabic ? 'المصروفات التشغيلية والعمومية (-)' : 'Operational Expenses (-)', `-${stats.total_expenses.toFixed(2)} ${currency}`],
                [this.isArabic ? 'التدفقات والمقبوضات النقدية (+)' : 'Cash Inflows (+)', `+${(stats.total_inflows || 0).toFixed(2)} ${currency}`],
                [this.isArabic ? 'صافي الربح النهائي' : 'Final Net Profit', `${stats.net_profit.toFixed(2)} ${currency}`]
            ];
        }

        // Export to CSV with UTF-8 BOM
        let csvContent = "\uFEFF"; // UTF-8 BOM for Excel Arabic support
        csvContent += headers.join(",") + "\n";
        rows.forEach(row => {
            csvContent += row.map(val => {
                const str = String(val === null || val === undefined ? '' : val).replace(/"/g, '""');
                return `"${str}"`;
            }).join(",") + "\n";
        });
        const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
        const link = document.createElement("a");
        if (link.download !== undefined) {
            const url = URL.createObjectURL(blob);
            link.setAttribute("href", url);
            link.setAttribute("download", filename);
            link.style.visibility = 'hidden';
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
        }
    },

    printReportPDF(reportType) {
        const dateStr = new Date().toLocaleString();
        const currency = this.activeOpco ? this.activeOpco.currency : 'EGP';
        const companyName = this.activeOpco ? this.activeOpco.name : 'REDIVIO POS';
        
        let reportTitle = '';
        let contentHtml = '';

        if (reportType === 'detailed_sales') {
            reportTitle = this.isArabic ? 'تقرير مبيعات الأصناف بالتفصيل' : 'Detailed Item Sales Report';
            let rowsHtml = '';
            (this.posStats.top_items || []).forEach(item => {
                const gross = item.total_sales - item.total_cost;
                rowsHtml += `
                    <tr>
                        <td>${item.name}</td>
                        <td>${item.category}</td>
                        <td class="text-center">${item.qty}</td>
                        <td class="text-right">${item.total_sales.toFixed(2)} ${currency}</td>
                        <td class="text-right">${item.total_cost.toFixed(2)} ${currency}</td>
                        <td class="text-right ${gross >= 0 ? 'text-green' : 'text-red'}">${gross.toFixed(2)} ${currency}</td>
                    </tr>
                `;
            });
            
            contentHtml = `
                <table>
                    <thead>
                        <tr>
                            <th>${this.isArabic ? 'اسم الصنف' : 'Item Name'}</th>
                            <th>${this.isArabic ? 'المجموعة' : 'Category'}</th>
                            <th class="text-center">${this.isArabic ? 'الكمية' : 'Qty'}</th>
                            <th class="text-right">${this.isArabic ? 'الإيراد' : 'Revenue'}</th>
                            <th class="text-right">${this.isArabic ? 'التكلفة' : 'Cost'}</th>
                            <th class="text-right">${this.isArabic ? 'مجمل الربح' : 'Gross Profit'}</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHtml || `<tr><td colspan="6" class="text-center">${this.isArabic ? 'لا توجد بيانات' : 'No data available'}</td></tr>`}
                    </tbody>
                </table>
            `;
        } else if (reportType === 'cash_log') {
            reportTitle = this.isArabic ? 'سجل التدفق النقدي وحركة الخزينة' : 'Cash Drawer Transactions Log';
            let rowsHtml = '';
            (this.posStats.cash_transactions || []).forEach(t => {
                rowsHtml += `
                    <tr>
                        <td>${t.created_at}</td>
                        <td>${t.type === 'IN' ? `<span class="badge badge-green">${this.isArabic ? 'إيداع نقدية' : 'Cash In'}</span>` : `<span class="badge badge-red">${this.isArabic ? 'صرف مصروفات' : 'Cash Out'}</span>`}</td>
                        <td class="text-right font-bold">${t.amount.toFixed(2)} ${currency}</td>
                        <td>${t.reason}</td>
                        <td>${t.cashier}</td>
                    </tr>
                `;
            });

            contentHtml = `
                <table>
                    <thead>
                        <tr>
                            <th>${this.isArabic ? 'التاريخ والوقت' : 'Date & Time'}</th>
                            <th>${this.isArabic ? 'نوع الحركة' : 'Type'}</th>
                            <th class="text-right">${this.isArabic ? 'المبلغ' : 'Amount'}</th>
                            <th>${this.isArabic ? 'السبب والبيان' : 'Reason / Description'}</th>
                            <th>${this.isArabic ? 'الكاشير' : 'Cashier'}</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${rowsHtml || `<tr><td colspan="5" class="text-center">${this.isArabic ? 'لا توجد بيانات' : 'No data available'}</td></tr>`}
                    </tbody>
                </table>
            `;
        } else if (reportType === 'pl_summary') {
            reportTitle = this.isArabic ? 'قائمة الدخل وتلخيص الأرباح والخسائر' : 'Income Statement Summary';
            const stats = this.posStats;
            contentHtml = `
                <div style="max-width: 500px; margin: 0 auto;">
                    <div class="pl-line">
                        <span>${this.isArabic ? 'إجمالي الإيرادات المبيعات (+)' : 'Total Sales Revenue (+)'}</span>
                        <span class="font-bold">${stats.total_revenue.toFixed(2)} ${currency}</span>
                    </div>
                    <div class="pl-line" style="border-bottom: 1px solid #ddd; padding-bottom: 8px;">
                        <span>${this.isArabic ? 'تكلفة البضاعة المباعة COGS (-)' : 'Cost of Goods Sold COGS (-)'}</span>
                        <span class="text-red font-bold">-${stats.total_cogs.toFixed(2)} ${currency}</span>
                    </div>
                    <div class="pl-line" style="font-size: 18px; font-weight: bold; margin: 10px 0;">
                        <span>${this.isArabic ? 'مجمل الربح (Gross Profit)' : 'Gross Profit'}</span>
                        <span class="text-green">${stats.gross_profit.toFixed(2)} ${currency}</span>
                    </div>
                    <div class="pl-line">
                        <span>${this.isArabic ? 'مشتريات مخزنية (-)' : 'Inventory Purchases (-)'}</span>
                        <span class="text-red">-${stats.total_purchases.toFixed(2)} ${currency}</span>
                    </div>
                    <div class="pl-line">
                        <span>${this.isArabic ? 'المصروفات التشغيلية والعمومية (-)' : 'Operational Expenses (-)'}</span>
                        <span class="text-red">-${stats.total_expenses.toFixed(2)} ${currency}</span>
                    </div>
                    <div class="pl-line" style="border-bottom: 2px double #333; padding-bottom: 12px; margin-bottom: 10px;">
                        <span>${this.isArabic ? 'التدفقات والمقبوضات النقدية (+)' : 'Cash Inflows (+)'}</span>
                        <span class="text-green">+${(stats.total_inflows || 0).toFixed(2)} ${currency}</span>
                    </div>
                    <div class="pl-line font-bold" style="font-size: 22px; color: #1e3a8a;">
                        <span>${this.isArabic ? 'صافي الربح النهائي (Net Profit)' : 'Final Net Profit'}</span>
                        <span class="${stats.net_profit >= 0 ? 'text-green' : 'text-red'}">${stats.net_profit.toFixed(2)} ${currency}</span>
                    </div>
                </div>
            `;
        }

        const printWindow = window.open('', '_blank', 'width=800,height=700');
        const isRtl = this.isArabic;
        const html = `
            <html>
            <head>
                <title>${reportTitle}</title>
                <style>
                    @import url('https://fonts.googleapis.com/css2?family=Cairo:wght@400;700;900&display=swap');
                    body { 
                        font-family: 'Cairo', sans-serif; 
                        padding: 40px; 
                        color: #334155; 
                        direction: ${isRtl ? 'rtl' : 'ltr'}; 
                        text-align: ${isRtl ? 'right' : 'left'};
                    }
                    .header { text-align: center; border-bottom: 2px solid #cbd5e1; padding-bottom: 20px; margin-bottom: 30px; }
                    .company { font-size: 20px; font-weight: bold; color: #1e293b; }
                    .title { font-size: 24px; font-weight: 900; color: #dc2626; margin: 10px 0; }
                    .date { font-size: 12px; color: #64748b; }
                    
                    table { width: 100%; border-collapse: collapse; margin-top: 20px; }
                    th, td { padding: 12px 15px; border-bottom: 1px solid #e2e8f0; font-size: 13px; }
                    th { background-color: #f8fafc; font-weight: bold; color: #0f172a; text-align: ${isRtl ? 'right' : 'left'}; }
                    tr:hover { background-color: #f8fafc; }
                    
                    .text-right { text-align: right; }
                    .text-center { text-align: center; }
                    .font-bold { font-weight: bold; }
                    
                    .text-green { color: #10b981; }
                    .text-red { color: #ef4444; }
                    
                    .badge { padding: 4px 8px; border-radius: 6px; font-size: 11px; font-weight: bold; }
                    .badge-green { background-color: #d1fae5; color: #065f46; }
                    .badge-red { background-color: #fee2e2; color: #991b1b; }
                    
                    .pl-line { display: flex; justify-content: space-between; margin: 12px 0; font-size: 14px; }
                    
                    .footer { margin-top: 50px; text-align: center; font-size: 11px; color: #94a3b8; border-top: 1px solid #cbd5e1; padding-top: 20px; }
                    @media print {
                        body { padding: 0; }
                        button { display: none; }
                    }
                </style>
            </head>
            <body onload="window.print();">
                <div class="header">
                    <div class="company">${companyName}</div>
                    <div class="title">${reportTitle}</div>
                    <div class="date">${this.isArabic ? 'تاريخ استخراج التقرير' : 'Generated on'}: ${dateStr}</div>
                </div>
                
                <div class="content">
                    ${contentHtml}
                </div>
                
                <div class="footer">
                    REDIVIO ERP • Restaurant Management & Intelligence System
                </div>
            </body>
            </html>
        `;
        // ERP-65: Non-blocking hidden iframe print for expense voucher
        const existingFrame = document.getElementById('redivio-pos-voucher-frame');
        if (existingFrame) existingFrame.remove();
        const iframe = document.createElement('iframe');
        iframe.id = 'redivio-pos-voucher-frame';
        iframe.style.position = 'fixed';
        iframe.style.right = '0';
        iframe.style.bottom = '0';
        iframe.style.width = '0';
        iframe.style.height = '0';
        iframe.style.border = '0';
        document.body.appendChild(iframe);
        const doc = iframe.contentWindow.document;
        doc.open();
        doc.write(html);
        doc.close();
        setTimeout(() => {
            try {
                iframe.contentWindow.focus();
                iframe.contentWindow.print();
            } catch (e) {}
            setTimeout(() => { iframe.remove(); }, 1000);
        }, 200);
    },

    async fetchPOSDashboard() {
        try {
            this.loading = true;
            let url = `/api/pos/orders/dashboard_stats/?opco=${this.activeOpcoId}`;
            if (this.posDashboardFilters.from) url += `&from=${this.posDashboardFilters.from}`;
            if (this.posDashboardFilters.to) url += `&to=${this.posDashboardFilters.to}`;
            if (this.posDashboardFilters.terminal) url += `&terminal=${this.posDashboardFilters.terminal}`;
            
            const res = await fetch(url);
            if (res.ok) {
                this.posStats = await res.json();
            }
        } catch (e) {
            this.showToast("Error fetching stats", "error");
        } finally {
            this.loading = false;
        }
    },

    async selectPOSDateRange() {
        const { value: formValues } = await Swal.fire({
            title: this.isArabic ? 'اختر الفترة الزمنية' : 'Select Date Range',
            html: `
                <div style="text-align:right" dir="rtl">
                    <label>من تاريخ:</label>
                    <input id="swal-from" class="swal2-input" type="date" value="${this.posDashboardFilters.from}">
                    <label>إلى تاريخ:</label>
                    <input id="swal-to" class="swal2-input" type="date" value="${this.posDashboardFilters.to}">
                </div>
            `,
            focusConfirm: false,
            showCancelButton: true,
            confirmButtonText: this.isArabic ? 'تطبيق الفلتر' : 'Apply Filter',
            cancelButtonText: this.isArabic ? 'إلغاء' : 'Cancel',
            preConfirm: () => {
                return {
                    from: document.getElementById('swal-from').value,
                    to: document.getElementById('swal-to').value
                }
            }
        });

        if (formValues) {
            this.posDashboardFilters.from = formValues.from;
            this.posDashboardFilters.to = formValues.to;
            this.fetchPOSDashboard();
        }
    },

    async fetchSessionsHistory() {
        try {
            this.loading = true;
            let url = '/api/pos/orders/session_history/?opco=' + this.activeOpcoId;
            if (this.posSessionsFilters.terminal) url += '&terminal=' + this.posSessionsFilters.terminal;
            if (this.posSessionsFilters.from) url += '&from=' + this.posSessionsFilters.from;
            if (this.posSessionsFilters.to) url += '&to=' + this.posSessionsFilters.to;
            
            const res = await fetch(url);
            if (res.ok) {
                this.posSessionsHistory = await res.json();
            }
        } catch (e) {
            console.error("Fetch Sessions Error:", e);
        } finally {
            this.loading = false;
        }
    },

    async viewSessionDetails(session) {
        this.selectedSession = session;
        try {
            this.loading = true;
            // جلب الطلبات والمصروفات لنفس الجلسة
            const [ordersRes, transRes] = await Promise.all([
                fetch(`/api/pos/orders/?opco=${this.activeOpcoId}&session=${session.id}`),
                fetch(`/api/pos/orders/cash_transactions/?opco=${this.activeOpcoId}&session=${session.id}`)
            ]);

            let orders = [];
            let trans = [];

            if (ordersRes.ok) orders = await ordersRes.json();
            if (transRes.ok) trans = await transRes.json();

            // دمج القائمتين مع تمييز النوع
            this.posOrdersHistory = [
                ...orders.map(o => ({ ...o, is_order: true })),
                ...trans.map(t => ({ ...t, is_transaction: true, order_ref: t.type === 'IN' ? 'CASH-IN' : 'CASH-OUT', total_amount: t.amount, status: 'paid', customer_name: t.reason }))
            ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

        } catch (e) {
            console.error("Fetch Session Details Error:", e);
        } finally {
            this.loading = false;
        }
    },

    async refundOrder(order) {
        const { isConfirmed } = await Swal.fire({
            title: this.isArabic ? 'هل أنت متأكد؟' : 'Are you sure?',
            text: this.isArabic ? `سيتم إرجاع مبلغ ${order.total_amount} وخصمه من الدرج` : `Amount of ${order.total_amount} will be refunded and deducted from drawer`,
            icon: 'warning',
            showCancelButton: true,
            confirmButtonText: this.isArabic ? 'تأكيد الإرجاع' : 'Confirm Refund'
        });

        if (!isConfirmed) return;

        try {
            this.loading = true;
            const res = await fetch(`/api/pos/orders/${order.id}/refund_order/`, {
                method: 'POST',
                headers: { 'X-CSRFToken': this.getCookie('csrftoken') }
            });
            if (res.ok) {
                this.showToast(this.isArabic ? "تم إرجاع الطلب بنجاح" : "Order refunded successfully", "success");
                this.fetchOrdersHistory();
            }
        } catch (e) {
            this.showToast("Error refunding order", "error");
        } finally {
            this.loading = false;
        }
    },

    async fetchOrdersHistory() {
        try {
            this.loading = true;
            const [ordersRes, transRes] = await Promise.all([
                fetch('/api/pos/orders/?opco=' + this.activeOpcoId),
                fetch('/api/pos/orders/cash_transactions/?opco=' + this.activeOpcoId)
            ]);

            let orders = [];
            let trans = [];

            if (ordersRes.ok) orders = await ordersRes.json();
            if (transRes.ok) trans = await transRes.json();

            this.posOrdersHistory = [
                ...orders.map(o => ({ ...o, is_order: true })),
                ...trans.map(t => ({ ...t, is_transaction: true, order_ref: t.type === 'IN' ? 'CASH-IN' : 'CASH-OUT', total_amount: t.amount, status: 'paid', customer_name: t.reason }))
            ].sort((a, b) => new Date(b.created_at) - new Date(a.created_at));

        } catch (e) {
            console.error("Fetch Orders Error:", e);
        } finally {
            this.loading = false;
        }
    },

    async checkActivePOSSession() {
        try {
            let url = '/api/pos/orders/active_session/?opco=' + this.activeOpcoId;
            if (this.selectedTerminalId) {
                url += '&terminal=' + this.selectedTerminalId;
            }
            const res = await fetch(url);
            if (res.ok) {
                const data = await res.json();
                if (data && data.id) {
                    this.activePOSSession = data;
                    this.posMode = data.terminal_type === 'DIRECT' ? 'direct' : 'restaurant';
                } else {
                    this.activePOSSession = null;
                }
            } else if (res.status === 403) {
                const data = await res.json().catch(() => ({}));
                this.showToast(data.error || (this.isArabic ? "ليس لديك صلاحية للدخول لنقطة البيع هذه" : "Unauthorized for this terminal"), "error");
                this.activePOSSession = null;
                this.selectedTerminalId = '';
                localStorage.removeItem('selected_terminal_id');
            }
        } catch (e) { console.error("Session Check Error", e); }
    },

    async startPOSSession() {
        if (!this.selectedTerminalId) {
            this.showToast(this.isArabic ? "برجاء اختيار جهاز نقطة البيع" : "Please select a POS Terminal", "warning");
            return;
        }
        if (!this.posActiveCashierId) {
            this.showToast(this.isArabic ? "برجاء اختيار الكاشير" : "Please select a cashier", "warning");
            return;
        }
        // ERP-66: Validate non-negative opening balance before password prompt
        const preCheckBalance = parseFloat(this.posOpeningBalance);
        if (!isNaN(preCheckBalance) && preCheckBalance < 0) {
            const msg = this.isArabic ? "الرصيد الافتتاحي للدرج لا يمكن أن يكون سالباً." : "Opening drawer balance cannot be negative.";
            this.showToast(msg, "error");
            Swal.fire({ icon: 'error', title: this.isArabic ? 'رصيد افتتاحي غير صالح' : 'Invalid Opening Balance', text: msg });
            return;
        }

        // --- Password Verification Logic ---
        const selectedUser = this.companyUsers.find(u => u.id === this.posActiveCashierId) || (this.posActiveCashierId === 'OWNER' ? { user_details: { email: this.user.email } } : null);
        
        const { value: password } = await Swal.fire({
            title: this.isArabic ? 'التحقق من الهوية' : 'Security Check',
            input: 'password',
            inputLabel: (this.isArabic ? 'كلمة المرور لـ ' : 'Password for ') + (selectedUser?.user_details.email || selectedUser?.user_details.username || 'Admin'),
            inputPlaceholder: '********',
            showCancelButton: true,
            confirmButtonText: this.isArabic ? 'تأكيد' : 'Verify'
        });

        if (!password) return;

        try {
            this.loading = true;
            const verifyRes = await fetch('/api/company-users/verify_password/', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': this.getCookie('csrftoken')
                },
                body: JSON.stringify({
                    user_id: this.posActiveCashierId,
                    password: password
                })
            });

            if (!verifyRes.ok) {
                this.showToast(this.isArabic ? "كلمة المرور غير صحيحة" : "Invalid Password", "error");
                return;
            }
        } catch (e) {
            this.showToast("Connection Error", "error");
            return;
        } finally {
            this.loading = false;
        }
        // --- End Password Verification ---

        const openingBalance = parseFloat(this.posOpeningBalance) || 0;

        try {
            this.loading = true;
            const res = await fetch('/api/pos/orders/start_session/', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': this.getCookie('csrftoken')
                },
                body: JSON.stringify({
                    opco: this.activeOpcoId,
                    cashier_name: this.companyUsers.find(u => u.id === this.posActiveCashierId)?.user_details.email || this.user.email || 'Admin',
                    cashier_id: this.posActiveCashierId,
                    opening_balance: openingBalance,
                    terminal: this.selectedTerminalId
                })
            });
            
            if (res.ok) {
                const session = await res.json();
                this.activePOSSession = session;
                this.posMode = session.terminal_type === 'DIRECT' ? 'direct' : 'restaurant';
                this.showToast(this.isArabic ? "تم فتح الوردية بنجاح" : "Session started successfully", "success");
            } else {
                const err = await res.json();
                this.showToast(err.error || (this.isArabic ? "خطأ في بدء الوردية" : "Error starting session"), "error");
            }
        } catch (e) {
            this.showToast("Error starting session", "error");
        } finally {
            this.loading = false;
        }
    },

    async fetchPOSTerminals() {
        try {
            this.loading = true;
            // Fetch company users in parallel to ensure lock screen lists load correctly
            this.fetchCompanyUsers();
            const res = await fetch(`/api/pos/terminals/?opco=${this.activeOpcoId}`);
            if (res.ok) {
                this.posTerminals = await res.json();
                
                if (this.posTerminals.length > 0 && (!this.selectedTerminalId || !this.posTerminals.some(t => t.id == this.selectedTerminalId))) {
                    this.selectedTerminalId = this.posTerminals[0].id;
                    localStorage.setItem('selected_terminal_id', this.selectedTerminalId);
                }
                
                if (this.selectedTerminalId) {
                    this.onTerminalSelectionChange();
                }
            }
        } catch (e) {
            console.error("Error fetching terminals:", e);
        } finally {
            this.loading = false;
        }
    },

    async onTerminalSelectionChange() {
        if (!this.selectedTerminalId) return;
        localStorage.setItem('selected_terminal_id', this.selectedTerminalId);
        
        try {
            this.loading = true;
            const res = await fetch(`/api/pos/orders/active_session/?opco=${this.activeOpcoId}&terminal=${this.selectedTerminalId}`);
            if (res.ok) {
                const session = await res.json();
                if (session && session.id) {
                    this.activePOSSession = session;
                    this.posMode = session.terminal_type === 'DIRECT' ? 'direct' : 'restaurant';
                } else {
                    this.activePOSSession = null;
                    const term = this.posTerminals.find(t => t.id === parseInt(this.selectedTerminalId));
                    if (term) {
                        this.posMode = term.terminal_type === 'DIRECT' ? 'direct' : 'restaurant';
                    }
                    // 💰 Auto-fill opening balance from last closed session FOR THIS TERMINAL
                    try {
                        const termParam = this.selectedTerminalId ? `&terminal=${this.selectedTerminalId}` : '';
                        const balRes = await fetch(`/api/pos/orders/last_session_balance/?opco=${this.activeOpcoId}${termParam}`);
                        if (balRes.ok) {
                            const balData = await balRes.json();
                            if (balData.last_balance !== undefined) {
                                this.posOpeningBalance = parseFloat(balData.last_balance) || 0;
                            }
                        }
                    } catch (e) {
                        console.warn('Could not fetch last session balance:', e);
                    }
                }
            } else if (res.status === 403) {
                const data = await res.json().catch(() => ({}));
                this.showToast(data.error || (this.isArabic ? "ليس لديك صلاحية للدخول لنقطة البيع هذه" : "Unauthorized for this terminal"), "error");
                this.activePOSSession = null;
                this.selectedTerminalId = '';
                localStorage.removeItem('selected_terminal_id');
            } else {
                this.activePOSSession = null;
            }
        } catch (e) {
            console.error("Error checking terminal session:", e);
            this.activePOSSession = null;
        } finally {
            this.loading = false;
        }
    },

    addDeliveryServiceItem() {
        // Find delivery item in materials list
        const deliveryItem = (this.materials_list || []).find(item => 
            item.sku === 'DELIVERY' || 
            (item.sku && item.sku.toLowerCase() === 'delivery') ||
            (item.name && item.name.toLowerCase().includes('delivery')) || 
            (item.name && item.name.includes('توصيل'))
        );
        if (deliveryItem) {
            // Check if it's already in the cart
            const exists = this.posCart.some(line => line.id === deliveryItem.id);
            if (!exists) {
                this.addToCart(deliveryItem);
            }
        } else {
            this.showToast(this.isArabic ? 
                "تنبيه: لم يتم العثور على صنف خدمة التوصيل في قائمة الأصناف. يرجى إضافة صنف خدمة التوصيل أولاً بسكيو DELIVERY." : 
                "Warning: Delivery service product not found in the materials list. Please create a product with SKU 'DELIVERY' first.", 
                "warning"
            );
        }
    },

    removeDeliveryServiceItem() {
        // Find delivery item in cart and remove it
        this.posCart = this.posCart.filter(line => {
            const isDelivery = line.sku === 'DELIVERY' || 
                               (line.sku && line.sku.toLowerCase() === 'delivery') ||
                               (line.name && line.name.toLowerCase().includes('delivery')) || 
                               (line.name && line.name.includes('توصيل'));
            return !isDelivery;
        });
    },

    clearCart() {
        this.posCart = [];
        if (this.posOrderType === 'DELIVERY') {
            this.addDeliveryServiceItem();
        }
    },

    getAllowedCashiers() {
        return this.companyUsers.filter(u => {
            const isCurrentUser = this.user && u.user_details && u.user_details.id === this.user.id;
            const isAdmin = ['administrator', 'admin'].includes(u.role.toLowerCase());
            return isCurrentUser || isAdmin;
        });
    },

    openTerminalModal(term = null) {
        this.fetchCompanyUsers();
        if (term) {
            this.terminalForm = {
                id: term.id,
                code: term.code,
                name: term.name,
                terminal_type: term.terminal_type,
                is_active: term.is_active,
                allowed_users: term.allowed_users ? [...term.allowed_users] : []
            };
        } else {
            this.terminalForm = {
                id: null,
                code: 'POS-' + String(this.posTerminals.length + 1).padStart(2, '0'),
                name: '',
                terminal_type: 'DIRECT',
                is_active: true,
                allowed_users: []
            };
        }
        this.showTerminalFormModal = true;
    },

    async savePOSTerminal() {
        if (!this.terminalForm.code || !this.terminalForm.name) {
            this.showToast(this.isArabic ? "الكود والاسم مطلوبان" : "Code and Name are required", "error");
            return;
        }
        try {
            this.loading = true;
            const method = this.terminalForm.id ? 'PUT' : 'POST';
            const url = this.terminalForm.id ? `/api/pos/terminals/${this.terminalForm.id}/` : '/api/pos/terminals/';
            const res = await fetch(url, {
                method,
                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                body: JSON.stringify({
                    opco: this.activeOpcoId,
                    code: this.terminalForm.code,
                    name: this.terminalForm.name,
                    terminal_type: this.terminalForm.terminal_type,
                    is_active: this.terminalForm.is_active,
                    allowed_users: (this.terminalForm.allowed_users || []).filter(u => u && u !== 'None')
                })
            });
            if (res.ok) {
                this.showToast(this.isArabic ? "تم حفظ جهاز نقطة البيع" : "POS terminal saved successfully", "success");
                this.showTerminalFormModal = false;
                await this.fetchPOSTerminals();
            } else {
                const err = await res.json();
                this.showToast(JSON.stringify(err), "error");
            }
        } catch (e) {
            console.error("Error saving terminal:", e);
        } finally {
            this.loading = false;
        }
    },

    async toggleTerminalActive(term) {
        try {
            this.loading = true;
            const res = await fetch(`/api/pos/terminals/${term.id}/`, {
                method: 'PATCH',
                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                body: JSON.stringify({ is_active: !term.is_active })
            });
            if (res.ok) {
                this.showToast(this.isArabic ? "تم تحديث حالة جهاز نقطة البيع" : "Terminal status updated", "success");
                await this.fetchPOSTerminals();
            }
        } catch (e) {
            console.error("Error toggling terminal:", e);
        } finally {
            this.loading = false;
        }
    },


    // --- Kitchen Display System (KDS) Methods ---
    async fetchKDSOrders() {
        try {
            const res = await fetch(`/api/pos/orders/kds_orders/?opco=${this.activeOpcoId}`);
            if (res.ok) {
                const data = await res.json();
                if (data.length > this.kdsOrders.length) {
                    // Notify kitchen of new orders
                    const newOrdersCount = data.length - this.kdsOrders.length;
                    this.showToast(this.isArabic ? `وصل ${newOrdersCount} طلب جديد للمطبخ!` : `${newOrdersCount} New Orders Received!`, "success");
                    
                    const sound = this.$refs.notificationSound;
                    if (sound) {
                        sound.currentTime = 0;
                        sound.play().catch(e => console.log("Sound blocked"));
                    }
                }
                this.kdsOrders = data;
            }
        } catch (e) { console.error("KDS Fetch Error", e); }
    },

    onKDSDragStart(event, order) {
        this.draggedOrder = order;
        event.dataTransfer.effectAllowed = 'move';
        event.target.classList.add('opacity-50');
    },

    async onKDSDrop(event, targetStatus) {
        if (!this.draggedOrder) return;
        const order = this.draggedOrder;
        if (order.status === targetStatus) return;
        try {
            const res = await fetch(`/api/pos/orders/${order.id}/update_kitchen_status/`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': this.getCookie('csrftoken')
                },
                body: JSON.stringify({ status: targetStatus })
            });
            if (res.ok) {
                order.status = targetStatus;
                if (targetStatus === 'inprogress') order.started_at = new Date().toISOString();
                this.showToast(this.isArabic ? "تم تحديث حالة الطلب" : "Order status updated", "success");
                await this.fetchKDSOrders();
            }
        } catch (e) {
            this.showToast("KDS Update Error", "error");
        } finally {
            this.draggedOrder = null;
        }
    },

    async updateOrderStatus(orderId, targetStatus) {
        try {
            this.loading = true;
            const res = await fetch(`/api/pos/orders/${orderId}/update_kitchen_status/`, {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': this.getCookie('csrftoken')
                },
                body: JSON.stringify({ status: targetStatus })
            });
            if (res.ok) {
                this.showToast(this.isArabic ? "تم تحديث حالة الطلب" : "Order status updated", "success");
                await this.fetchKDSOrders();
            }
        } catch (e) {
            this.showToast("KDS Update Error", "error");
        } finally {
            this.loading = false;
        }
    },

    getWaitTime(timestamp) {
        if (!timestamp) return '0m';
        const start = new Date(timestamp);
        const now = this.kdsCurrentTime;
        const diff = Math.floor((now - start) / 1000);
        if (diff < 60) return `${diff}s`;
        const mins = Math.floor(diff / 60);
        const secs = diff % 60;
        return `${mins}m ${secs}s`;
    },

    canAccess(module) {
        const role = (this.user.role || '').toLowerCase();
        if (role === 'admin' || this.user.is_superuser) return true;
        
        // Mapping roles to permissions
        const permissions = {
            'dashboard': ['manager', 'admin'],
            'inventory_module': ['warehouse', 'manager', 'admin'],
            'procurement_module': ['warehouse', 'manager', 'admin'],
            'sales_module': ['manager', 'admin'],
            'accounting_module': ['manager', 'admin'],
            'contracting_module': ['manager', 'admin', 'warehouse'],
            'users': ['manager', 'admin'],
            'global_config': ['manager', 'admin'],
            'org_builder': ['manager', 'admin'],
            
            // Restaurant POS Internal Tabs
            'pos_cashier': ['cashier', 'manager', 'admin'],
            'pos_kitchen': ['kitchen', 'manager', 'admin'],
            'pos_dashboard': ['manager', 'admin'],
            'pos_recipes': ['warehouse', 'manager', 'admin'],
            'pos_history': ['manager', 'admin']
        };

        if (permissions[module]) {
            return permissions[module].includes(role);
        }
        return true; // Default Allow
    },

    async fetchCompanyUsers() {
        if (!this.activeOpcoId || this.activeOpcoId === 'null') return;
        try {
            const res = await fetch(`/api/company-users/?opco=${this.activeOpcoId}`);
            if (res.ok) {
                this.companyUsers = await res.json();
            } else {
                const errorText = await res.text();
                console.error("Fetch Users Error Response:", errorText);
            }
        } catch (e) { console.error("Fetch Users Error", e); }
    },

    async saveCompanyUser() {
        try {
            const isNew = !this.forms.user.id;
            const url = isNew ? '/api/company-users/' : `/api/company-users/${this.forms.user.id}/`;
            const method = isNew ? 'POST' : 'PUT';
            
            const res = await fetch(url, {
                method: method,
                headers: { 'Content-Type': 'application/json', 'X-CSRFToken': this.getCookie('csrftoken') },
                body: JSON.stringify({
                    full_name: this.forms.user.full_name || '',
                    email: this.forms.user.email,
                    role: this.forms.user.role,
                    company: this.forms.user.company || this.activeOpcoId,
                    password: this.forms.user.password
                })
            });

            if (res.ok) {
                this.showToast(this.isArabic ? "تم حفظ المستخدم" : "User saved successfully", "success");
                this.showModal = false;
                this.forms.user.password = '';
                await this.fetchCompanyUsers();
            } else {
                const err = await res.json();
                this.showToast(err.error || "Error saving user", "error");
            }
        } catch (e) { console.error("Save User Error", e); }
    },

    async deleteCompanyUser(id) {
        const targetUser = (this.companyUsers || []).find(u => u.id === id);
        
        // 🚀 Item 04: فحص إذا كان المستخدم أدمن والأدمن الوحيد
        if (targetUser && targetUser.role === 'admin') {
            const adminCount = (this.companyUsers || []).filter(u => u.role === 'admin').length;
            if (adminCount <= 1) {
                await Swal.fire({
                    title: this.isArabic ? 'تنبيه: تعذر حذف المسؤول' : 'Cannot Delete Administrator',
                    html: this.isArabic 
                        ? '<strong>لا يمكن حذف المسؤول (Administrator) الوحيد للنظام.</strong><br/><br/>يجب إنشاء وتعيين مسؤول آخر أولاً قبل حذف الحساب الحالي.'
                        : '<strong>It is not possible to delete the only administrator.</strong><br/><br/>Another administrator should be created before deleting the original administrator.',
                    icon: 'error',
                    confirmButtonText: this.isArabic ? 'فهمت ذلك' : 'Understood',
                    confirmButtonColor: '#4f46e5'
                });
                return;
            }
        }

        const { isConfirmed } = await Swal.fire({
            title: this.isArabic ? 'تأكيد الحذف' : 'Confirm Delete',
            text: this.isArabic ? "هل أنت متأكد من حذف هذا المستخدم؟" : "Are you sure you want to delete this user?",
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#dc3545',
            cancelButtonColor: '#6c757d',
            confirmButtonText: this.isArabic ? 'نعم، حذف' : 'Yes, delete',
            cancelButtonText: this.isArabic ? 'إلغاء' : 'Cancel'
        });
        if (!isConfirmed) return;
        try {
            const res = await fetch(`/api/company-users/${id}/`, {
                method: 'DELETE',
                headers: { 'X-CSRFToken': this.getCookie('csrftoken') }
            });
            if (res.ok) {
                this.showToast(this.isArabic ? "تم الحذف" : "Deleted successfully", "success");
                await this.fetchCompanyUsers();
            } else {
                const errData = await res.json().catch(() => ({}));
                await Swal.fire({
                    title: this.isArabic ? 'تعذر الحذف' : 'Deletion Failed',
                    text: errData.detail || errData.error || (this.isArabic ? 'حدث خطأ أثناء عملية الحذف' : 'Error deleting user'),
                    icon: 'error',
                    confirmButtonText: this.isArabic ? 'موافق' : 'OK'
                });
            }
        } catch (e) { console.error("Delete User Error", e); }
    },

    formatTime(isoString) {
        if (!isoString) return '--:--';
        const date = new Date(isoString);
        return date.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    },

    handleNotificationAction(action, idx) {
        if (action === 'delete' || action === 'done') {
            this.notifications.splice(idx, 1);
        } else if (action === 'postpone') {
            const notif = this.notifications[idx];
            this.notifications.splice(idx, 1);
            // Re-add after 1 minute (simplified postpone)
            setTimeout(() => {
                this.notifications.push(notif);
                this.showToast(this.isArabic ? "تذكير: " + notif.title : "Reminder: " + notif.title, "info");
            }, 60000);
        }
    },

    async checkPOSStatusUpdates() {
        try {
            const res = await fetch(`/api/pos/orders/?opco=${this.activeOpcoId}`);
            if (res.ok) {
                const data = await res.json();
                data.forEach(order => {
                    const oldStatus = this.posOrdersState[order.id];
                    if (oldStatus && oldStatus !== order.status) {
                        // Status changed! Notify cashier
                        let msg = this.isArabic ? 
                            `تغيرت حالة الطلب ${order.order_ref} إلى ${order.status}` : 
                            `Order ${order.order_ref} status changed to ${order.status}`;
                        
                        this.notifications.unshift({
                            type: 'pos_ready',
                            title: this.isArabic ? 'تحديث طلب' : 'Order Update',
                            message: msg,
                            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
                        });

                        if (order.status === 'done' || order.status === 'paid') {
                            this.showToast(msg, "success");
                        }
                    }
                    this.posOrdersState[order.id] = order.status;
                });
            }
        } catch (e) { console.error("POS Update Check Error", e); }
    },

    async checkInventoryFreezeStatus() {
        if (!this.activeOpcoId) return;
        try {
            const res = await fetch(`/api/wms/opening-inventory/?opco=${this.activeOpcoId}&action=status`);
            if (res.ok) {
                const data = await res.json();
                this.isInventoryCountActive = !!data.is_inventory_active;
            }
        } catch (e) {
            console.error("Error checking inventory status:", e);
        }
    },

    async startInventoryCount() {
        if (!this.activeOpcoId) return;
        this.loading = true;
        try {
            const res = await fetch('/api/wms/opening-inventory/', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': this.getCookie('csrftoken')
                },
                body: JSON.stringify({
                    opco: this.activeOpcoId,
                    action: 'start'
                })
            });
            if (res.ok) {
                const data = await res.json();
                this.isInventoryCountActive = !!data.is_inventory_active;
                this.showToast(
                    this.isArabic ? "تم بدء جرد الرصيد الافتتاحي وتجميد الحركات بنجاح." : "Opening Inventory Count started and transactions frozen successfully.",
                    "success"
                );
            } else {
                const err = await res.json();
                this.showToast(err.error || "Failed to start count", "error");
            }
        } catch (e) {
            console.error("Error starting inventory count:", e);
            this.showToast("Connection error", "error");
        } finally {
            this.loading = false;
        }
    },

    async cancelInventoryCount() {
        if (!this.activeOpcoId) return;
        const { isConfirmed } = await Swal.fire({
            title: this.isArabic ? 'تنبيه' : 'Warning',
            text: this.isArabic ? "هل أنت متأكد من إلغاء عملية الجرد؟ سيتم إلغاء تجميد الحركات فوراً." : "Are you sure you want to cancel the count? Transactions will be unfrozen immediately.",
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#dc3545',
            cancelButtonColor: '#6c757d',
            confirmButtonText: this.isArabic ? 'نعم، إلغاء الجرد' : 'Yes, cancel count',
            cancelButtonText: this.isArabic ? 'تراجع' : 'Cancel'
        });
        if (!isConfirmed) return;
        this.loading = true;
        try {
            const res = await fetch('/api/wms/opening-inventory/', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': this.getCookie('csrftoken')
                },
                body: JSON.stringify({
                    opco: this.activeOpcoId,
                    action: 'cancel'
                })
            });
            if (res.ok) {
                const data = await res.json();
                this.isInventoryCountActive = !!data.is_inventory_active;
                this.openingCountReviewItems = [];
                this.openingCountErrors = [];
                this.openingCountSortKey = '';
                this.openingCountSortAsc = true;
                this.showToast(
                    this.isArabic ? "تم إلغاء الجرد وإلغاء تجميد حركة العمليات بنجاح." : "Inventory count cancelled and system unfrozen successfully.",
                    "success"
                );
            } else {
                const err = await res.json();
                this.showToast(err.error || "Failed to cancel count", "error");
            }
        } catch (e) {
            console.error("Error cancelling inventory count:", e);
            this.showToast("Connection error", "error");
        } finally {
            this.loading = false;
        }
    },

    printInventorySheet() {
        if (!this.activeOpcoId) return;
        const url = `/api/wms/opening-inventory/?opco=${this.activeOpcoId}&action=print_sheet`;
        window.open(url, '_blank');
    },

    exportInventoryExcel() {
        if (!this.activeOpcoId) return;
        const url = `/api/wms/opening-inventory/?opco=${this.activeOpcoId}&action=export_excel`;
        window.open(url, '_blank');
    },

    async uploadInventoryFile(event) {
        if (!this.activeOpcoId) return;
        const file = event.target.files[0];
        if (!file) return;
        this.loading = true;
        try {
            const formData = new FormData();
            formData.append('file', file);
            formData.append('opco', this.activeOpcoId);
            formData.append('action', 'upload');

            const res = await fetch('/api/wms/opening-inventory/', {
                method: 'POST',
                headers: {
                    'X-CSRFToken': this.getCookie('csrftoken')
                },
                body: formData
            });
            if (res.ok) {
                const data = await res.json();
                this.openingCountReviewItems = data.items || [];
                this.openingCountErrors = data.errors || [];
                this.showToast(
                    this.isArabic ? "تم رفع وتدقيق الملف بنجاح. يرجى مراجعة فروقات الجرد أدناه." : "File uploaded and audited successfully. Please review discrepancy table below.",
                    "success"
                );
            } else {
                const err = await res.json();
                this.showToast(err.error || "Failed to upload file", "error");
            }
        } catch (e) {
            console.error("Error uploading file:", e);
            this.showToast("Connection error", "error");
        } finally {
            this.loading = false;
            event.target.value = '';
        }
    },

    sortReviewItems(key) {
        if (this.openingCountSortKey === key) {
            this.openingCountSortAsc = !this.openingCountSortAsc;
        } else {
            this.openingCountSortKey = key;
            this.openingCountSortAsc = true;
        }
    },

    async commitInventoryCount() {
        if (!this.activeOpcoId) return;
        if (!this.openingCountReviewItems || this.openingCountReviewItems.length === 0) {
            this.showToast(this.isArabic ? "لا توجد كميات تم رفعها لاعتمادها." : "No uploaded quantities to commit.", "warning");
            return;
        }
        const { isConfirmed } = await Swal.fire({
            title: this.isArabic ? 'تأكيد اعتماد الجرد' : 'Confirm Save',
            text: this.isArabic ? "تنبيه: هل أنت متأكد من اعتماد وحفظ الجرد؟ سيتم تعديل أرصدة الكميات الدفترية لتطابق الجرد الفعلي فوراً." : "Warning: Are you sure you want to commit the count? System stock balances will be adjusted to match physical counts immediately.",
            icon: 'warning',
            showCancelButton: true,
            confirmButtonColor: '#10b981',
            cancelButtonColor: '#6c757d',
            confirmButtonText: this.isArabic ? 'نعم، اعتماد وحفظ' : 'Yes, commit and save',
            cancelButtonText: this.isArabic ? 'تراجع' : 'Cancel'
        });
        if (!isConfirmed) return;
        this.loading = true;
        try {
            const res = await fetch('/api/wms/opening-inventory/', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                    'X-CSRFToken': this.getCookie('csrftoken')
                },
                body: JSON.stringify({
                    opco: this.activeOpcoId,
                    action: 'commit',
                    items: this.openingCountReviewItems
                })
            });
            if (res.ok) {
                const data = await res.json();
                this.isInventoryCountActive = false;
                this.openingCountReviewItems = [];
                this.openingCountErrors = [];
                this.openingCountSortKey = '';
                this.openingCountSortAsc = true;
                this.showToast(
                    this.isArabic ? "تم اعتماد وحفظ الجرد الافتتاحي وتعديل المخازن بنجاح." : "Opening inventory count committed and stock adjusted successfully.",
                    "success"
                );
                await this.refreshAllData();
            } else {
                const err = await res.json();
                this.showToast(err.error || "Failed to commit count", "error");
            }
        } catch (e) {
            console.error("Error committing inventory count:", e);
            this.showToast("Connection error", "error");
        } finally {
            this.loading = false;
        }
    },

    printReviewTable() {
        if (!this.openingCountReviewItems || this.openingCountReviewItems.length === 0) return;
        
        const printWindow = window.open('', '_blank');
        const opcoName = this.activeOpcoName || (this.opcos.find(o => o.id === this.activeOpcoId) || {}).name || '';
        const reportDate = new Date().toLocaleString(this.isArabic ? 'ar-EG' : 'en-US');
        
        let tableRows = '';
        
        // Add Summary Row at the top of table rows in print layout
        const totals = this.openingCountTotals;
        const totDiffClass = totals.difference > 0 ? 'text-emerald-600' : (totals.difference < 0 ? 'text-rose-600' : 'text-slate-400');
        const totDiffSign = totals.difference > 0 ? '+' : '';
        const totDiffValSign = totals.differenceValue > 0 ? '+' : '';
        
        tableRows += `
            <tr style="background: #f1f5f9; font-weight: bold; border-bottom: 2px solid #cbd5e1;">
                <td style="text-align: center;">-</td>
                <td colspan="3" style="text-align: center;"><strong>${this.isArabic ? 'الإجمالي العام (الملخص)' : 'Grand Totals (Summary)'}</strong></td>
                <td style="text-align: center; font-family: monospace;">${totals.systemQty}</td>
                <td style="text-align: center; font-family: monospace;">${totals.countedQty}</td>
                <td style="text-align: center; font-family: monospace;" class="${totDiffClass}">${totDiffSign}${totals.difference}</td>
                <td style="text-align: center; font-family: monospace;">-</td>
                <td style="text-align: center; font-family: monospace;">${Number(totals.systemValue).toFixed(2)}</td>
                <td style="text-align: center; font-family: monospace;">${Number(totals.countedValue).toFixed(2)}</td>
                <td style="text-align: center; font-family: monospace;" class="${totDiffClass}">${totDiffValSign}${Number(totals.differenceValue).toFixed(2)}</td>
                <td style="text-align: center; font-size: 10px; color: #64748b;">${this.isArabic ? 'ملخص' : 'SUMMARY'}</td>
            </tr>
        `;

        this.filteredReviewItems.forEach((item, idx) => {
            const diffClass = item.difference > 0 ? 'text-emerald-600' : (item.difference < 0 ? 'text-rose-600' : 'text-slate-400');
            const diffSign = item.difference > 0 ? '+' : '';
            const diffValSign = item.difference_value > 0 ? '+' : '';
            const statusLabel = item.difference === 0 
                ? (this.isArabic ? 'متطابق' : 'Matched') 
                : (item.difference > 0 ? (this.isArabic ? 'فائض (+)' : 'Surplus (+)') : (this.isArabic ? 'عجز (-)' : 'Deficit (-)'));
            
            tableRows += `
                <tr>
                    <td style="text-align: center;">${idx + 1}</td>
                    <td style="font-family: monospace;">${item.sku}</td>
                    <td>
                        <strong>${item.material_name}</strong>
                        ${item.has_recipe ? `<span style="font-size: 9px; color: #6366f1; background: #eef2ff; padding: 2px 5px; border-radius: 4px; margin-left: 5px;">${this.isArabic ? 'منتج نهائي' : 'Finished Good'}</span>` : ''}
                    </td>
                    <td>${item.bin_code}</td>
                    <td style="text-align: center; font-family: monospace;">${item.system_qty}</td>
                    <td style="text-align: center; font-family: monospace; font-weight: bold;">${item.counted_qty}</td>
                    <td style="text-align: center; font-family: monospace; font-weight: bold;" class="${diffClass}">${diffSign}${item.difference}</td>
                    <td style="text-align: center; font-family: monospace;">${Number(item.standard_price).toFixed(2)}</td>
                    <td style="text-align: center; font-family: monospace; font-weight: bold;">${Number(item.system_value).toFixed(2)}</td>
                    <td style="text-align: center; font-family: monospace; font-weight: bold;">${Number(item.counted_value).toFixed(2)}</td>
                    <td style="text-align: center; font-family: monospace; font-weight: bold;" class="${diffClass}">${diffValSign}${Number(item.difference_value).toFixed(2)}</td>
                    <td style="text-align: center;">${statusLabel}</td>
                </tr>
            `;
        });
        
        const isRtl = this.isArabic ? 'dir="rtl"' : '';
        const htmlContent = `
            <!DOCTYPE html>
            <html lang="${this.isArabic ? 'ar' : 'en'}" ${isRtl}>
            <head>
                <meta charset="UTF-8">
                <title>${this.isArabic ? 'تقرير فروقات الجرد' : 'Inventory Discrepancy Report'}</title>
                <style>
                    body { font-family: 'Arial', sans-serif; color: #333; line-height: 1.6; padding: 20px; }
                    .header-table { width: 100%; border-bottom: 2px solid #10b981; padding-bottom: 10px; margin-bottom: 20px; }
                    .report-title { color: #10b981; font-size: 22px; font-weight: bold; }
                    .items-table { width: 100%; border-collapse: collapse; margin-top: 20px; }
                    .items-table th { background: #f8fafc; border-bottom: 2px solid #cbd5e1; padding: 10px; text-align: ${this.isArabic ? 'right' : 'left'}; font-size: 11px; }
                    .items-table td { border-bottom: 1px solid #e2e8f0; padding: 10px; font-size: 12px; }
                    .text-emerald-600 { color: #10b981; }
                    .text-rose-600 { color: #f43f5e; }
                    .text-slate-400 { color: #94a3b8; }
                    @media print {
                        body { -webkit-print-color-adjust: exact; }
                    }
                </style>
            </head>
            <body>
                <table class="header-table">
                    <tr>
                        <td>
                            <h1 style="color: #10b981; margin: 0; font-size: 20px;">${opcoName}</h1>
                            <div style="font-size: 10px; color: #666; margin-top: 5px;">نظام جرد الرصيد الافتتاحي</div>
                        </td>
                        <td style="text-align: ${this.isArabic ? 'left' : 'right'}; vertical-align: top;">
                            <div class="report-title">${this.isArabic ? 'تقرير فروقات جرد الرصيد الافتتاحي' : 'Opening Stock Discrepancy Report'}</div>
                            <div style="font-size: 10px; color: #666; margin-top: 5px;">${this.isArabic ? 'تاريخ التقرير' : 'Report Date'}: ${reportDate}</div>
                        </td>
                    </tr>
                </table>
                
                <table class="items-table">
                    <thead>
                        <tr>
                            <th style="width: 40px; text-align: center;">#</th>
                            <th>${this.isArabic ? 'رمز الصنف (SKU)' : 'SKU'}</th>
                            <th>${this.isArabic ? 'اسم الصنف' : 'Material Name'}</th>
                            <th>${this.isArabic ? 'رمز الرف / الموقع' : 'Bin Code'}</th>
                            <th style="text-align: center;">${this.isArabic ? 'الكمية الدفترية' : 'System Qty'}</th>
                            <th style="text-align: center;">${this.isArabic ? 'الكمية الفعلية' : 'Counted Qty'}</th>
                            <th style="text-align: center;">${this.isArabic ? 'الفارق' : 'Difference'}</th>
                            <th style="text-align: center;">${this.isArabic ? 'سعر التكلفة' : 'Unit Cost'}</th>
                            <th style="text-align: center;">${this.isArabic ? 'القيمة الدفترية' : 'System Value'}</th>
                            <th style="text-align: center;">${this.isArabic ? 'قيمة الجرد' : 'Counted Value'}</th>
                            <th style="text-align: center;">${this.isArabic ? 'قيمة الفارق' : 'Diff Value'}</th>
                            <th style="text-align: center;">${this.isArabic ? 'الحالة' : 'Status'}</th>
                        </tr>
                    </thead>
                    <tbody>
                        ${tableRows}
                    </tbody>
                </table>
                
                <div style="margin-top: 80px; width: 100%;">
                    <table style="width: 100%; font-size: 11px;">
                        <tr>
                            <td style="text-align: center; width: 33%;">
                                <strong>${this.isArabic ? 'أمين المستودع' : 'Storekeeper'}</strong>
                                <div style="margin-top: 40px; border-bottom: 1px dashed #ccc; width: 120px; margin: 30px auto 0;"></div>
                            </td>
                            <td style="text-align: center; width: 33%;">
                                <strong>${this.isArabic ? 'المراجع الجردي' : 'Auditor'}</strong>
                                <div style="margin-top: 40px; border-bottom: 1px dashed #ccc; width: 120px; margin: 30px auto 0;"></div>
                            </td>
                            <td style="text-align: center; width: 33%;">
                                <strong>${this.isArabic ? 'اعتماد الإدارة' : 'Manager Approval'}</strong>
                                <div style="margin-top: 40px; border-bottom: 1px dashed #ccc; width: 120px; margin: 30px auto 0;"></div>
                            </td>
                        </tr>
                    </table>
                </div>
                
                <script>
                    window.onload = function() {
                        setTimeout(function() {
                            window.print();
                            window.close();
                        }, 500);
                    };
                </script>
            </body>
            </html>
        `;
        
        printWindow.document.open();
        printWindow.document.write(htmlContent);
        printWindow.document.close();
    }
};
