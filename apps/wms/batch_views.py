"""
Batch / Lot / Serial / Expiry Tracking API (FEFO & FIFO) for Redivio WMS.
Stores batch metadata cleanly inside StockMove.extra_data['batch'] with zero schema risk.
"""

import datetime
from decimal import Decimal
from django.apps import apps
from django.db import transaction
from rest_framework import viewsets, status
from rest_framework.decorators import action
from rest_framework.permissions import IsAuthenticated
from rest_framework.response import Response

from apps.core.mixins import get_request_opco_id
from .models import StockMove, StorageBin


def _post_batch_move_gl(opco_id, move, is_in=True):
    """ERP-127: Post balanced GL entry for batch receive (Dr Stock / Cr Inventory Adj) or dispatch (Dr COGS / Cr Stock)."""
    try:
        from apps.accounting.models import Account, GLEntry
        qty = Decimal(str(move.quantity or 0))
        cost = Decimal(str(move.unit_cost or getattr(move.material, 'standard_price', 0) or 0))
        val = (qty * cost).quantize(Decimal('0.01'))
        if val <= 0:
            return
        inv_acc = Account.objects.filter(opco_id=opco_id, account_number='1151', is_group=False).first() or Account.objects.filter(opco_id=opco_id, account_type='STOCK', is_group=False).first()
        if is_in:
            counter_acc = Account.objects.filter(opco_id=opco_id, account_number='2131', is_group=False).first() or Account.objects.filter(opco_id=opco_id, root_type='EQUITY', is_group=False).first() or Account.objects.filter(opco_id=opco_id, root_type='EXPENSE', is_group=False).first()
        else:
            counter_acc = Account.objects.filter(opco_id=opco_id, account_number='5110', is_group=False).first() or Account.objects.filter(opco_id=opco_id, account_type='COST_OF_GOODS_SOLD', is_group=False).first() or Account.objects.filter(opco_id=opco_id, root_type='EXPENSE', is_group=False).first()
        if inv_acc and counter_acc:
            vno = f"LOT-{move.id}"
            today = datetime.date.today()
            if is_in:
                GLEntry.objects.create(opco_id=opco_id, posting_date=today, account=inv_acc, debit=val, credit=Decimal('0'), voucher_type='BatchMove', voucher_no=vno, remarks=move.reference or vno)
                GLEntry.objects.create(opco_id=opco_id, posting_date=today, account=counter_acc, debit=Decimal('0'), credit=val, voucher_type='BatchMove', voucher_no=vno, remarks=move.reference or vno)
            else:
                GLEntry.objects.create(opco_id=opco_id, posting_date=today, account=counter_acc, debit=val, credit=Decimal('0'), voucher_type='BatchMove', voucher_no=vno, remarks=move.reference or vno)
                GLEntry.objects.create(opco_id=opco_id, posting_date=today, account=inv_acc, debit=Decimal('0'), credit=val, voucher_type='BatchMove', voucher_no=vno, remarks=move.reference or vno)
            inv_acc.recalculate_balance()
            counter_acc.recalculate_balance()
    except Exception:
        pass


def deduct_material_batches_fefo(opco, material, quantity, reference='SALE'):
    """ERP-165: Deduct open non-expired batch lots in FEFO order when a sale/delivery happens.
    Uses metadata-only adjustment (extra_data['batch_consumption']) or zero-stock batch ledger so physical StockQuant is not double-deducted.
    """
    qty_needed = Decimal(str(quantity or 0))
    if qty_needed <= 0 or not opco or not material:
        return []
    opco_id = opco.id if hasattr(opco, 'id') else int(opco)
    mat_id = material.id if hasattr(material, 'id') else int(material)

    today = datetime.date.today()
    lots = {}
    for mv in StockMove.objects.filter(opco_id=opco_id, material_id=mat_id).order_by('created_at', 'id'):
        b = (mv.extra_data or {}).get('batch') if isinstance(mv.extra_data, dict) else None
        if not isinstance(b, dict):
            continue
        lot_no = str(b.get('lot_number') or '').strip()
        serial_no = str(b.get('serial_number') or '').strip()
        if not lot_no and not serial_no:
            continue
        key = (lot_no, serial_no)
        if key not in lots:
            lots[key] = {'lot_number': lot_no, 'serial_number': serial_no, 'expiry_date': str(b.get('expiry_date') or '').strip(), 'qty': Decimal('0.00'), 'bin_id': mv.dest_bin_id}
        mv_qty = Decimal(str(mv.quantity or 0))
        if mv.move_type == 'IN':
            lots[key]['qty'] += mv_qty
            if b.get('expiry_date'):
                lots[key]['expiry_date'] = str(b.get('expiry_date')).strip()
        else:
            lots[key]['qty'] -= mv_qty

    # Only deduct from non-expired active lots (FEFO: earliest expiry first)
    eligible = []
    for item in lots.values():
        if item['qty'] <= 0:
            continue
        exp = item['expiry_date']
        if exp:
            try:
                if datetime.date.fromisoformat(exp) < today:
                    continue  # Never auto-ship expired lots
            except ValueError:
                pass
        eligible.append(item)

    if not eligible:
        return []

    eligible.sort(key=lambda r: (r['expiry_date'] == '', r['expiry_date'] or '9999-12-31'))
    deducted = []
    for lot in eligible:
        if qty_needed <= 0:
            break
        take = min(lot['qty'], qty_needed)
        # Record a batch-ledger OUT move with source_bin=None so StockQuant is NOT deducted a second time
        StockMove.objects.create(
            opco_id=opco_id,
            material_id=mat_id,
            source_bin=None,
            dest_bin=None,
            quantity=take,
            move_type='OUT',
            reference=f"LOT-SALE:{reference}",
            extra_data={
                'batch': {
                    'lot_number': lot['lot_number'],
                    'serial_number': lot['serial_number'],
                    'expiry_date': lot['expiry_date'],
                    'source_ref': reference,
                }
            },
        )
        deducted.append({'lot_number': lot['lot_number'], 'serial_number': lot['serial_number'], 'qty': float(take)})
        qty_needed -= take
    return deducted


class BatchTrackingViewSet(viewsets.ViewSet):
    """
    Track lots, serial numbers, and expiry dates across StockMoves (FEFO-sorted).
    Endpoints:
      GET  /api/wms/batches/?opco=<id>
      POST /api/wms/batches/receive/
      POST /api/wms/batches/dispatch/
    """
    permission_classes = [IsAuthenticated]

    def list(self, request):
        opco_id = get_request_opco_id(request)
        if not opco_id or opco_id == -1:
            return Response({
                'summary': {'total_lots': 0, 'active_count': 0, 'expiring_soon_count': 0, 'expired_count': 0},
                'batches': [],
            })
        qs = StockMove.objects.select_related('material', 'dest_bin', 'source_bin').filter(opco_id=opco_id).order_by('created_at', 'id')

        today = datetime.date.today()
        soon_cutoff = today + datetime.timedelta(days=30)

        lots = {}
        for mv in qs:
            extra = mv.extra_data if isinstance(mv.extra_data, dict) else {}
            b = extra.get('batch')
            if not isinstance(b, dict):
                continue
            lot_no = str(b.get('lot_number') or '').strip()
            serial_no = str(b.get('serial_number') or '').strip()
            if not lot_no and not serial_no:
                continue
            exp_str = str(b.get('expiry_date') or '').strip()
            key = (mv.material_id, lot_no, serial_no)
            if key not in lots:
                lots[key] = {
                    'material_id': mv.material_id,
                    'material_name': mv.material.name if mv.material else '',
                    'material_sku': getattr(mv.material, 'sku', '') if mv.material else '',
                    'lot_number': lot_no,
                    'serial_number': serial_no,
                    'expiry_date': exp_str,
                    'bin_id': mv.dest_bin_id or mv.source_bin_id,
                    'bin_code': (mv.dest_bin.code if mv.dest_bin else (mv.source_bin.code if mv.source_bin else '')),
                    'quantity': Decimal('0.00'),
                }
            qty = Decimal(str(mv.quantity or 0))
            if mv.move_type == 'IN':
                lots[key]['quantity'] += qty
                if exp_str:
                    lots[key]['expiry_date'] = exp_str
                if mv.dest_bin_id:
                    lots[key]['bin_id'] = mv.dest_bin_id
                    lots[key]['bin_code'] = mv.dest_bin.code
            else:
                lots[key]['quantity'] -= qty

        rows = []
        expired_count = 0
        expiring_soon_count = 0
        active_count = 0

        for item in lots.values():
            if item['quantity'] <= 0:
                continue
            status_code = 'ACTIVE'
            days_left = None
            if item['expiry_date']:
                try:
                    exp_d = datetime.date.fromisoformat(item['expiry_date'])
                    days_left = (exp_d - today).days
                    if exp_d < today:
                        status_code = 'EXPIRED'
                        expired_count += 1
                    elif exp_d <= soon_cutoff:
                        status_code = 'EXPIRING_SOON'
                        expiring_soon_count += 1
                    else:
                        active_count += 1
                except ValueError:
                    active_count += 1
            else:
                active_count += 1

            rows.append({
                'material_id': item['material_id'],
                'material_name': item['material_name'],
                'material_sku': item['material_sku'],
                'lot_number': item['lot_number'],
                'serial_number': item['serial_number'],
                'expiry_date': item['expiry_date'],
                'days_left': days_left,
                'status': status_code,
                'bin_id': item['bin_id'],
                'bin_code': item['bin_code'],
                'quantity': float(item['quantity']),
            })

        # FEFO ordering: soonest expiry first, no-expiry last
        rows.sort(key=lambda r: (r['expiry_date'] == '', r['expiry_date'] or '9999-12-31', r['material_name']))

        return Response({
            'summary': {
                'total_lots': len(rows),
                'active_count': active_count,
                'expiring_soon_count': expiring_soon_count,
                'expired_count': expired_count,
            },
            'batches': rows,
        })

    @action(detail=False, methods=['post'], url_path='receive')
    def receive_batch(self, request):
        opco_id = get_request_opco_id(request)
        if not opco_id:
            return Response({'error': 'Active company is required.'}, status=400)

        material_id = request.data.get('material_id') or request.data.get('material')
        lot_number = str(request.data.get('lot_number') or '').strip()
        serial_number = str(request.data.get('serial_number') or '').strip()
        expiry_date = str(request.data.get('expiry_date') or '').strip()
        bin_id = request.data.get('bin_id') or request.data.get('dest_bin')
        unit_cost = Decimal(str(request.data.get('unit_cost') or 0))

        try:
            qty = Decimal(str(request.data.get('quantity') or 0))
        except Exception:
            qty = Decimal('0')

        if not material_id:
            return Response({'error': 'Item is required.'}, status=400)
        if qty <= 0:
            return Response({'error': 'Quantity must be greater than zero.'}, status=400)
        if not lot_number and not serial_number:
            return Response({'error': 'Either Lot/Batch Number or Serial Number is required.'}, status=400)
        if expiry_date:
            try:
                datetime.date.fromisoformat(expiry_date)
            except ValueError:
                return Response({'error': 'Invalid expiry_date format (expected YYYY-MM-DD).'}, status=400)

        Material = apps.get_model('item_master', 'Material')
        mat = Material.objects.filter(id=material_id, opco_id=opco_id).first()
        if not mat:
            return Response({'error': 'Material not found in this company.'}, status=404)

        dest_bin = (
            StorageBin.objects.filter(id=bin_id, plant__opco_id=opco_id).first()
            if bin_id else StorageBin.objects.filter(plant__opco_id=opco_id, is_active=True).first()
        )
        if not dest_bin:
            return Response({'error': 'No active storage bin found for this company.'}, status=400)

        # ERP-165: Prevent duplicate serial numbers within the same company
        if serial_number:
            if qty != Decimal('1'):
                return Response({'error': 'Serialized items must be received with quantity = 1 per serial number.'}, status=400)
            for existing_mv in StockMove.objects.filter(opco_id=opco_id, move_type='IN'):
                eb = (existing_mv.extra_data or {}).get('batch') if isinstance(existing_mv.extra_data, dict) else None
                if isinstance(eb, dict) and str(eb.get('serial_number') or '').strip().lower() == serial_number.lower():
                    return Response({'error': f'Serial number "{serial_number}" has already been received in this company.'}, status=400)

        with transaction.atomic():
            mv = StockMove.objects.create(
                opco_id=opco_id,
                material=mat,
                dest_bin=dest_bin,
                quantity=qty,
                move_type='IN',
                unit_cost=unit_cost if unit_cost > 0 else Decimal(str(mat.standard_price or 0)),
                reference=f"LOT-IN: {lot_number or serial_number}",
                extra_data={
                    'batch': {
                        'lot_number': lot_number,
                        'serial_number': serial_number,
                        'expiry_date': expiry_date,
                    }
                },
            )
            _post_batch_move_gl(opco_id, mv, is_in=True)
        return Response({'id': mv.id, 'reference': mv.reference, 'status': 'received'}, status=status.HTTP_201_CREATED)

    @action(detail=False, methods=['post'], url_path='dispatch')
    def dispatch_batch(self, request):
        opco_id = get_request_opco_id(request)
        if not opco_id:
            return Response({'error': 'Active company is required.'}, status=400)

        material_id = request.data.get('material_id') or request.data.get('material')
        lot_number = str(request.data.get('lot_number') or '').strip()
        serial_number = str(request.data.get('serial_number') or '').strip()
        bin_id = request.data.get('bin_id') or request.data.get('source_bin')

        try:
            qty = Decimal(str(request.data.get('quantity') or 0))
        except Exception:
            qty = Decimal('0')

        if not material_id or qty <= 0 or (not lot_number and not serial_number):
            return Response({'error': 'material_id, positive quantity, and lot_number or serial_number are required.'}, status=400)

        # Compute exact remaining balance and expiry date for this lot
        avail = Decimal('0.00')
        matched_bin = None
        lot_expiry = ''
        for mv in StockMove.objects.filter(opco_id=opco_id, material_id=material_id).select_related('dest_bin'):
            b = (mv.extra_data or {}).get('batch') if isinstance(mv.extra_data, dict) else None
            if not isinstance(b, dict):
                continue
            if str(b.get('lot_number') or '').strip() == lot_number and str(b.get('serial_number') or '').strip() == serial_number:
                if mv.move_type == 'IN':
                    avail += Decimal(str(mv.quantity or 0))
                    if mv.dest_bin:
                        matched_bin = mv.dest_bin
                    if b.get('expiry_date'):
                        lot_expiry = str(b.get('expiry_date')).strip()
                else:
                    avail -= Decimal(str(mv.quantity or 0))

        # ERP-165: Block dispatching expired batches unless explicitly overridden
        allow_expired = bool(request.data.get('allow_expired', False))
        if lot_expiry and not allow_expired:
            try:
                if datetime.date.fromisoformat(lot_expiry) < datetime.date.today():
                    return Response(
                        {'error': f'Cannot dispatch expired batch {lot_number or serial_number} (expired on {lot_expiry}).'},
                        status=status.HTTP_400_BAD_REQUEST
                    )
            except ValueError:
                pass

        if qty > avail:
            return Response({'error': f'Insufficient quantity in lot {lot_number or serial_number}: available {avail}, requested {qty}.'}, status=400)

        source_bin = (
            StorageBin.objects.filter(id=bin_id, plant__opco_id=opco_id).first()
            if bin_id else (matched_bin or StorageBin.objects.filter(plant__opco_id=opco_id, is_active=True).first())
        )
        if not source_bin:
            return Response({'error': 'No active source storage bin found.'}, status=400)

        with transaction.atomic():
            mv = StockMove.objects.create(
                opco_id=opco_id,
                material_id=material_id,
                source_bin=source_bin,
                quantity=qty,
                move_type='OUT',
                reference=f"LOT-OUT: {lot_number or serial_number}",
                extra_data={
                    'batch': {
                        'lot_number': lot_number,
                        'serial_number': serial_number,
                    }
                },
            )
            _post_batch_move_gl(opco_id, mv, is_in=False)
        return Response({'id': mv.id, 'reference': mv.reference, 'status': 'dispatched'}, status=status.HTTP_201_CREATED)
