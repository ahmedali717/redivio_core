import json
import os
from django.http import JsonResponse
from django.views.decorators.csrf import csrf_exempt
from django.conf import settings


def get_gemini_api_key():
    key = os.environ.get("GEMINI_API_KEY") or getattr(settings, "GEMINI_API_KEY", "")
    if key:
        return key.strip()
    # Fallback: read from .env in BASE_DIR if present
    env_path = os.path.join(str(getattr(settings, "BASE_DIR", "")), ".env")
    if os.path.isfile(env_path):
        try:
            with open(env_path, "r", encoding="utf-8") as f:
                for line in f:
                    line = line.strip()
                    if line.startswith("GEMINI_API_KEY="):
                        return line.split("=", 1)[1].strip().strip('"').strip("'")
        except Exception:
            pass
    return ""


def _is_arabic_request(request, data=None):
    if data and data.get("lang"):
        return str(data.get("lang")).lower().startswith("ar")
    lang_cookie = request.COOKIES.get("django_language", "")
    if lang_cookie:
        return lang_cookie.lower().startswith("ar")
    lang_code = getattr(request, "LANGUAGE_CODE", "en") or "en"
    return lang_code.lower().startswith("ar")


@csrf_exempt
def chat_api(request):
    if request.method != 'POST':
        return JsonResponse({'error': 'Invalid request method'}, status=400)

    try:
        data = json.loads(request.body.decode('utf-8') if isinstance(request.body, bytes) else request.body)
    except Exception:
        data = {}

    is_ar = _is_arabic_request(request, data)
    api_key = get_gemini_api_key()
    if not api_key:
        return JsonResponse({
            'reply': (
                'المساعد الذكي غير مفعّل حالياً لهذه المساحة. يرجى التواصل مع مسؤول النظام لتفعيله.'
                if is_ar else
                'The AI Assistant is currently unavailable for this workspace. Please contact your system administrator to enable it.'
            )
        })

    try:
        import google.generativeai as genai
        genai.configure(api_key=api_key)

        user_message = (data.get('message') or '').strip()
        if not user_message:
            return JsonResponse({
                'reply': (
                    'مرحباً بك! كيف يمكنني مساعدتك اليوم في نظام Redivio ERP؟'
                    if is_ar else
                    'Hello! How can I help you with Redivio ERP today?'
                )
            })

        model_name = 'gemini-1.5-flash'
        try:
            for m in genai.list_models():
                if 'generateContent' in m.supported_generation_methods:
                    if 'flash' in m.name or 'pro' in m.name:
                        model_name = m.name
                        break
        except Exception:
            pass

        model = genai.GenerativeModel(model_name)
        prompt = f"""
You are the built-in AI Assistant for Redivio ERP.
Answer concisely, clearly, and professionally in the same language as the user's message (Arabic if Arabic, English if English).

User message:
{user_message}
"""
        response = model.generate_content(prompt)
        return JsonResponse({'reply': response.text})
    except ImportError:
        return JsonResponse({
            'reply': (
                'مكتبة الذكاء الاصطناعي google-generativeai غير مثبتة على السيرفر.'
                if is_ar else
                'The google-generativeai Python package is not installed on the server.'
            )
        })
    except Exception as e:
        err_str = str(e)
        if "leaked" in err_str.lower() or "403" in err_str or "api_key_invalid" in err_str.lower():
            return JsonResponse({
                'reply': (
                    'مفتاح الـ API الحالي غير صالح أو تم إيقافه. يرجى تجديد GEMINI_API_KEY في متغيرات البيئة بالسيرفر.'
                    if is_ar else
                    'The configured GEMINI_API_KEY is invalid or disabled. Please update it in the server environment.'
                )
            })
        return JsonResponse({
            'error': (
                f"عذراً، حدث خطأ أثناء معالجة الطلب: {err_str[:150]}"
                if is_ar else
                f"Sorry, an error occurred while processing your request: {err_str[:150]}"
            )
        }, status=500)
