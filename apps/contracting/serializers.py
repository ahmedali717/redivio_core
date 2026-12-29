# -*- coding: utf-8 -*-
from rest_framework import serializers
from .models import (
    Project, JobContract, ContractExtension, JobCostSheet, JobCostLine,
    QuantitySurvey, ContractAbstract, CheckTransaction, SiteCustody,
    SiteCustodyExpense, PaymentRequest, FabricationOrder, FabricationOrderLine,
    ManufacturingOrder, LoadingNote, LoadingNoteLine
)


class ProjectSerializer(serializers.ModelSerializer):
    customer_name = serializers.ReadOnlyField(source='customer.name')
    contracts_count = serializers.SerializerMethodField()
    cost_sheets_count = serializers.SerializerMethodField()

    class Meta:
        model = Project
        fields = '__all__'

    def get_contracts_count(self, obj):
        return obj.contracts.count()

    def get_cost_sheets_count(self, obj):
        return obj.cost_sheets.count()

    def validate(self, data):
        c_val = data.get('contract_value', 0)
        prog = data.get('progress_percent', 0)
        start = data.get('start_date')
        end = data.get('end_date')

        if c_val is not None and c_val < 0:
            raise serializers.ValidationError({"contract_value": "Contract value cannot be negative. / قيمة العقد لا يمكن أن تكون سالبة."})
        if prog is not None and (prog < 0 or prog > 100):
            raise serializers.ValidationError({"progress_percent": "Progress percentage must be between 0% and 100%. / نسبة الإنجاز يجب أن تكون بين 0% و 100%."})
        if start and end and end < start:
            raise serializers.ValidationError({"end_date": "End date cannot precede start date. / تاريخ الانتهاء لا يمكن أن يسبق تاريخ البدء."})
        return data


class ContractExtensionSerializer(serializers.ModelSerializer):
    class Meta:
        model = ContractExtension
        fields = '__all__'


class JobContractSerializer(serializers.ModelSerializer):
    project_name = serializers.ReadOnlyField(source='project.name')
    project_code = serializers.ReadOnlyField(source='project.code')
    customer_name = serializers.ReadOnlyField(source='customer.name')
    subcontractor_name = serializers.ReadOnlyField(source='subcontractor.name')
    extensions = ContractExtensionSerializer(many=True, read_only=True)

    class Meta:
        model = JobContract
        fields = '__all__'

    def validate(self, data):
        # ERP-107 & ERP-131: Validate contract value, percentages and dates
        total = data.get('total_amount', getattr(self.instance, 'total_amount', None))
        if total is None or float(total) <= 0:
            raise serializers.ValidationError({'total_amount': 'Contract total value must be greater than zero. / قيمة العقد يجب أن تكون أكبر من الصفر.'})
        ret = data.get('retention_pct', getattr(self.instance, 'retention_pct', 0))
        if ret is not None and (float(ret) < 0 or float(ret) > 100):
            raise serializers.ValidationError({'retention_pct': 'Retention percentage must be between 0% and 100%.'})
        adv = data.get('advance_payment_pct', getattr(self.instance, 'advance_payment_pct', 0))
        if adv is not None and (float(adv) < 0 or float(adv) > 100):
            raise serializers.ValidationError({'advance_payment_pct': 'Advance payment percentage must be between 0% and 100%.'})
        adv_ded = data.get('advance_deduction_pct', getattr(self.instance, 'advance_deduction_pct', 0))
        if adv_ded is not None and (float(adv_ded) < 0 or float(adv_ded) > 100):
            raise serializers.ValidationError({'advance_deduction_pct': 'Advance deduction percentage must be between 0% and 100%.'})
        start = data.get('start_date', getattr(self.instance, 'start_date', None))
        end = data.get('end_date', getattr(self.instance, 'end_date', None))
        if start and end and end < start:
            raise serializers.ValidationError({'end_date': 'End date cannot precede start date. / تاريخ الانتهاء لا يمكن أن يسبق تاريخ البدء.'})
        return data


class JobCostLineSerializer(serializers.ModelSerializer):
    material_name = serializers.ReadOnlyField(source='material.name')
    subcontractor_name = serializers.ReadOnlyField(source='subcontractor.name')

    class Meta:
        model = JobCostLine
        fields = '__all__'


class JobCostSheetSerializer(serializers.ModelSerializer):
    project_name = serializers.ReadOnlyField(source='project.name')
    project_code = serializers.ReadOnlyField(source='project.code')
    contract_title = serializers.ReadOnlyField(source='contract.title')
    lines = JobCostLineSerializer(many=True, read_only=True)

    class Meta:
        model = JobCostSheet
        fields = '__all__'


class QuantitySurveySerializer(serializers.ModelSerializer):
    project_name = serializers.ReadOnlyField(source='project.name')
    item_code = serializers.ReadOnlyField(source='cost_line.item_code')
    item_description = serializers.ReadOnlyField(source='cost_line.description')

    class Meta:
        model = QuantitySurvey
        fields = '__all__'


class ContractAbstractSerializer(serializers.ModelSerializer):
    project_name = serializers.ReadOnlyField(source='project.name')
    project_code = serializers.ReadOnlyField(source='project.code')
    contract_title = serializers.ReadOnlyField(source='contract.title')
    contract_number = serializers.ReadOnlyField(source='contract.contract_number')
    date = serializers.DateField(required=True)

    class Meta:
        model = ContractAbstract
        fields = '__all__'

    def validate(self, data):
        # ERP-131: Require valid date before saving (prevents timezone.now datetime 500 after DB insert)
        raw_date = self.initial_data.get('date') if hasattr(self, 'initial_data') and isinstance(self.initial_data, dict) else data.get('date')
        if self.instance is None and (not data.get('date') or raw_date in ('', None)):
            raise serializers.ValidationError({'date': 'Abstract date is required.'})
        # ERP-131: Validate abstract amounts against contract value and prevent missing date 500
        curr = data.get('current_work_amount', getattr(self.instance, 'current_work_amount', 0))
        if curr is not None and float(curr) <= 0:
            raise serializers.ValidationError({'current_work_amount': 'Abstract current work amount must be greater than zero.'})
        contract = data.get('contract') or getattr(self.instance, 'contract', None)
        if contract and contract.total_amount is not None:
            cumul = data.get('cumulative_work_amount', getattr(self.instance, 'cumulative_work_amount', 0)) or 0
            check_val = max(float(curr or 0), float(cumul or 0))
            if check_val > float(contract.total_amount):
                raise serializers.ValidationError({
                    'current_work_amount': f'Abstract amount ({check_val:.2f}) exceeds contract value ({float(contract.total_amount):.2f}).'
                })
        return data


class CheckTransactionSerializer(serializers.ModelSerializer):
    project_name = serializers.ReadOnlyField(source='project.name')
    customer_name = serializers.ReadOnlyField(source='customer.name')
    vendor_name = serializers.ReadOnlyField(source='vendor.name')

    class Meta:
        model = CheckTransaction
        fields = '__all__'

    def validate(self, data):
        # ERP-131: Validate check amount, dates, and duplicate check number
        amt = data.get('amount', getattr(self.instance, 'amount', None))
        if amt is None or float(amt) <= 0:
            raise serializers.ValidationError({'amount': 'Check amount must be greater than zero.'})
        issue = data.get('issue_date', getattr(self.instance, 'issue_date', None))
        due = data.get('due_date', getattr(self.instance, 'due_date', None))
        if not due:
            raise serializers.ValidationError({'due_date': 'Due date is required.'})
        if issue and due and due < issue:
            raise serializers.ValidationError({'due_date': 'Check due date cannot precede issue date.'})
        chk_no = (data.get('check_number') or getattr(self.instance, 'check_number', '') or '').strip()
        opco = data.get('opco') or getattr(self.instance, 'opco', None)
        if chk_no and opco:
            qs = CheckTransaction.objects.filter(opco=opco, check_number__iexact=chk_no)
            if self.instance:
                qs = qs.exclude(pk=self.instance.pk)
            if qs.exists():
                raise serializers.ValidationError({'check_number': f"Check number '{chk_no}' already exists."})
        return data


class SiteCustodyExpenseSerializer(serializers.ModelSerializer):
    class Meta:
        model = SiteCustodyExpense
        fields = '__all__'


class SiteCustodySerializer(serializers.ModelSerializer):
    project_name = serializers.ReadOnlyField(source='project.name')
    project_code = serializers.ReadOnlyField(source='project.code')
    expenses = SiteCustodyExpenseSerializer(many=True, read_only=True)

    class Meta:
        model = SiteCustody
        fields = '__all__'

    def validate(self, data):
        amt = data.get('assigned_amount', getattr(self.instance, 'assigned_amount', None))
        if amt is None or float(amt) <= 0:
            raise serializers.ValidationError({'assigned_amount': 'Custody amount must be greater than zero.'})
        return data


class PaymentRequestSerializer(serializers.ModelSerializer):
    project_name = serializers.ReadOnlyField(source='project.name')
    project_code = serializers.ReadOnlyField(source='project.code')
    vendor_name = serializers.ReadOnlyField(source='vendor.name')

    class Meta:
        model = PaymentRequest
        fields = '__all__'

    def validate(self, data):
        amt = data.get('amount', getattr(self.instance, 'amount', None))
        if amt is None or float(amt) <= 0:
            raise serializers.ValidationError({'amount': 'Payment request amount must be greater than zero.'})
        if self.instance is None and data.get('status') in ('DISBURSED', 'PAID'):
            raise serializers.ValidationError({'status': 'A new payment request cannot be created directly as Disbursed.'})
        return data


class FabricationOrderLineSerializer(serializers.ModelSerializer):
    material_name = serializers.ReadOnlyField(source='material.name')
    boq_item_code = serializers.ReadOnlyField(source='boq_line.item_code')

    class Meta:
        model = FabricationOrderLine
        fields = '__all__'

    def validate(self, data):
        ordered = data.get('ordered_qty', getattr(self.instance, 'ordered_qty', 1))
        finished = data.get('finished_qty', getattr(self.instance, 'finished_qty', 0))
        if ordered is None or float(ordered) <= 0:
            raise serializers.ValidationError({'ordered_qty': 'Ordered quantity must be greater than zero.'})
        if finished is not None and float(finished) < 0:
            raise serializers.ValidationError({'finished_qty': 'Finished quantity cannot be negative.'})
        if finished is not None and float(finished) > float(ordered):
            raise serializers.ValidationError({'finished_qty': f'Finished quantity ({finished}) cannot exceed ordered quantity ({ordered}).'})
        return data


class ManufacturingOrderSerializer(serializers.ModelSerializer):
    project_name = serializers.ReadOnlyField(source='project.name')
    project_code = serializers.ReadOnlyField(source='project.code')
    fabrication_order_number = serializers.ReadOnlyField(source='fabrication_order.order_number')

    class Meta:
        model = ManufacturingOrder
        fields = '__all__'

    def validate(self, data):
        # ERP-131: Reject negative quantities or produced > planned
        planned = data.get('planned_qty', getattr(self.instance, 'planned_qty', 1))
        produced = data.get('produced_qty', getattr(self.instance, 'produced_qty', 0))
        if planned is None or float(planned) <= 0:
            raise serializers.ValidationError({'planned_qty': 'Planned quantity must be greater than zero.'})
        if produced is not None and float(produced) < 0:
            raise serializers.ValidationError({'produced_qty': 'Produced quantity cannot be negative.'})
        if produced is not None and float(produced) > float(planned):
            raise serializers.ValidationError({'produced_qty': f'Produced quantity ({produced}) cannot exceed planned quantity ({planned}).'})
        return data


class FabricationOrderSerializer(serializers.ModelSerializer):
    project_name = serializers.ReadOnlyField(source='project.name')
    project_code = serializers.ReadOnlyField(source='project.code')
    contract_title = serializers.ReadOnlyField(source='contract.title')
    lines = FabricationOrderLineSerializer(many=True, read_only=True)
    mo_count = serializers.SerializerMethodField()
    loading_notes_count = serializers.SerializerMethodField()

    class Meta:
        model = FabricationOrder
        fields = '__all__'

    def validate(self, data):
        # ERP-131: Reject finished_qty > total_qty (e.g. 50 of 10) or negative quantities
        total = data.get('total_qty', getattr(self.instance, 'total_qty', 0))
        finished = data.get('finished_qty', getattr(self.instance, 'finished_qty', 0))
        if total is not None and float(total) < 0:
            raise serializers.ValidationError({'total_qty': 'Total quantity cannot be negative.'})
        if finished is not None and float(finished) < 0:
            raise serializers.ValidationError({'finished_qty': 'Finished quantity cannot be negative.'})
        if total is not None and finished is not None and float(total) > 0 and float(finished) > float(total):
            raise serializers.ValidationError({'finished_qty': f'Finished quantity ({finished}) cannot exceed total ordered quantity ({total}).'})
        if total is not None and finished is not None and float(total) == 0 and float(finished) > 0:
            raise serializers.ValidationError({'finished_qty': 'Finished quantity cannot exceed total ordered quantity (0).'})
        return data

    def get_mo_count(self, obj):
        return obj.manufacturing_orders.count()

    def get_loading_notes_count(self, obj):
        return obj.loading_notes.count()


class LoadingNoteLineSerializer(serializers.ModelSerializer):
    class Meta:
        model = LoadingNoteLine
        fields = '__all__'


class LoadingNoteSerializer(serializers.ModelSerializer):
    project_name = serializers.ReadOnlyField(source='project.name')
    project_code = serializers.ReadOnlyField(source='project.code')
    fabrication_order_number = serializers.ReadOnlyField(source='fabrication_order.order_number')
    lines = LoadingNoteLineSerializer(many=True, read_only=True)

    class Meta:
        model = LoadingNote
        fields = '__all__'

