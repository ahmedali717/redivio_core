"""Shared multi-tenant OpCo mixins and helpers for Redivio ERP ViewSets."""


def get_request_opco_id(request):
    """Safely resolve the active OpCo ID from query params, request body, session, or middleware."""
    if not request:
        return None
    candidates = [
        request.query_params.get('opco') if hasattr(request, 'query_params') else None,
        request.data.get('opco') if hasattr(request, 'data') and isinstance(request.data, dict) else None,
        request.session.get('active_opco_id') if hasattr(request, 'session') else None,
        getattr(getattr(request, 'opco', None), 'id', None),
    ]
    for val in candidates:
        if val not in (None, '', 'null', 'undefined', 'None'):
            try:
                return int(val)
            except (ValueError, TypeError):
                continue
    return None


class OpcoAwareMixin:
    """Automatically scopes queryset and binds opco_id on create."""

    opco_field = 'opco_id'

    def get_opco_id(self):
        return get_request_opco_id(self.request)

    def _get_opco_id(self):
        return self.get_opco_id()

    def get_active_opco(self):
        opco_id = self.get_opco_id()
        if not opco_id:
            return None
        from apps.core.models import OpCo
        return OpCo.objects.filter(id=opco_id).first()

    def get_queryset(self):
        qs = super().get_queryset()
        opco_id = self.get_opco_id()
        if opco_id and self.opco_field:
            try:
                qs = qs.filter(**{self.opco_field: int(opco_id)})
            except Exception:
                pass
        return qs

    def perform_create(self, serializer):
        opco_id = self.get_opco_id()
        if opco_id:
            serializer.save(opco_id=opco_id)
        else:
            serializer.save()
