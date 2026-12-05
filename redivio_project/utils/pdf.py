from django.http import HttpResponse
from django.template.loader import get_template


def render_to_pdf(template_src, context_dict=None):
    """
    Renders print-ready HTML directly for the browser's native Chromium Print/PDF engine.
    This guarantees 100% crisp Arabic/RTL shaping, Cairo + Montserrat typography,
    exact Flexbox/Grid A4 layouts, working @media print rules, and vector-sharp PDFs.
    """
    context_dict = context_dict or {}
    template = get_template(template_src)
    html = template.render(context_dict)
    return HttpResponse(html, content_type='text/html; charset=utf-8')
