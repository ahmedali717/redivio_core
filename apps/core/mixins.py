"""Shared multi-tenant OpCo mixins and helpers for Redivio ERP ViewSets."""


def get_user_allowed_opco_ids(user):
    """Return allowed OpCo IDs for a user. Returns None for superusers (unrestricted across OpCos)."""
    if not user or not getattr(user, 'is_authenticated', False):
        return []
    if getattr(user, 'is_superuser', False):
        return None
    from apps.core.models import CompanyUser, OpCo
    assigned = set(CompanyUser.objects.filter(user=user).values_list('company_id', flat=True))
    owned = set(OpCo.objects.filter(owner=user).values_list('id', flat=True))
    return sorted(assigned | owned)


def get_request_opco_id(request):
    """Safely resolve the active OpCo ID from query params, headers, body, session, or user assignment.
    Enforces strict multi-tenant isolation (ERP-148):
    - Non-superusers can ONLY access OpCos they belong to; passing a foreign opco ID returns -1 (empty qs).
    - When ?opco= is omitted, falls back to session['active_opco_id'] or the user's primary OpCo.
    """
    if not request:
        return None
    user = getattr(request, 'user', None)
    allowed_ids = get_user_allowed_opco_ids(user)  # None for superuser, list[int] otherwise

    explicit_candidates = [
        request.query_params.get('opco') if hasattr(request, 'query_params') else None,
        request.query_params.get('opco_id') if hasattr(request, 'query_params') else None,
        request.headers.get('X-Opco-Id') if hasattr(request, 'headers') else None,
        request.data.get('opco') if hasattr(request, 'data') and isinstance(request.data, dict) else None,
        request.data.get('opco_id') if hasattr(request, 'data') and isinstance(request.data, dict) else None,
    ]
    explicit_id = None
    for val in explicit_candidates:
        if val not in (None, '', 'null', 'undefined', 'None', 'all'):
            try:
                explicit_id = int(val)
                break
            except (ValueError, TypeError):
                continue

    if allowed_ids is not None:
        # Non-superuser: enforce strict boundary
        if explicit_id is not None:
            if explicit_id in allowed_ids:
                return explicit_id
            return -1  # Cross-tenant request denied -> empty queryset
        # No explicit opco param -> check session / middleware, constrained to allowed_ids
        implicit_candidates = [
            getattr(getattr(request, 'tenant', None), 'id', None),
            request.session.get('active_opco_id') if hasattr(request, 'session') else None,
            getattr(getattr(request, 'opco', None), 'id', None),
        ]
        for val in implicit_candidates:
            if val not in (None, '', 'null', 'undefined', 'None', 'all'):
                try:
                    cid = int(val)
                    if cid in allowed_ids:
                        return cid
                except (ValueError, TypeError):
                    continue
        if allowed_ids:
            from apps.core.models import CompanyUser
            active_cu = CompanyUser.objects.filter(user=user, is_active_session=True).first()
            if active_cu and active_cu.company_id in allowed_ids:
                return active_cu.company_id
            return allowed_ids[0]
        return -1

    # Superuser
    if explicit_id is not None:
        return explicit_id
    implicit_candidates = [
        getattr(getattr(request, 'tenant', None), 'id', None),
        request.session.get('active_opco_id') if hasattr(request, 'session') else None,
        getattr(getattr(request, 'opco', None), 'id', None),
    ]
    for val in implicit_candidates:
        if val not in (None, '', 'null', 'undefined', 'None', 'all'):
            try:
                return int(val)
            except (ValueError, TypeError):
                continue
    if user and getattr(user, 'is_authenticated', False):
        from apps.core.models import CompanyUser, OpCo
        cu = CompanyUser.objects.filter(user=user).order_by('-is_active_session', 'id').first()
        if cu:
            return cu.company_id
        owned = OpCo.objects.filter(owner=user).order_by('id').first()
        if owned:
            return owned.id
    return None


class OpcoAwareMixin:
    """Automatically scopes queryset (fail-closed) and binds opco_id on create."""

    opco_field = 'opco_id'

    def get_opco_id(self):
        return get_request_opco_id(self.request)

    def _get_opco_id(self):
        return self.get_opco_id()

    def get_active_opco(self):
        opco_id = self.get_opco_id()
        if not opco_id or opco_id == -1:
            return None
        from apps.core.models import OpCo
        return OpCo.objects.filter(id=opco_id).first()

    def get_queryset(self):
        qs = super().get_queryset()
        if not self.opco_field:
            return qs
        opco_id = self.get_opco_id()
        if not opco_id or opco_id == -1:
            return qs.none()
        try:
            return qs.filter(**{self.opco_field: int(opco_id)})
        except Exception:
            return qs.none()

    def perform_create(self, serializer):
        opco_id = self.get_opco_id()
        if opco_id and opco_id != -1:
            serializer.save(opco_id=opco_id)
        else:
            serializer.save()
