"""
Optical Character Recognition (OCR) Service (Python / Django)

Primary Engine: Free OCR.space REST API (https://ocr.space/ocrapi)
Fallbacks: Gemini multimodal Vision OCR (if configured) and local Tesseract OCR
via pytesseract + Pillow, without ever fabricating synthetic patient symptoms.
"""
import base64
import io
import logging
import os
import shutil
import ssl
import requests
from requests.adapters import HTTPAdapter
from django.conf import settings
from PIL import Image, ImageOps

logger = logging.getLogger(__name__)

DEFAULT_MOCK_OCR_TEXT = ''
OCR_SPACE_MAX_BYTES = 950_000  # Keep safely under OCR.space free tier 1024 KB cap


class _SystemSSLAdapter(HTTPAdapter):
    """HTTPAdapter using the OS system trust store (strict TLS verification)."""

    def init_poolmanager(self, *args, **kwargs):
        kwargs['ssl_context'] = ssl.create_default_context()
        return super().init_poolmanager(*args, **kwargs)

    def proxy_manager_for(self, *args, **kwargs):
        kwargs['ssl_context'] = ssl.create_default_context()
        return super().proxy_manager_for(*args, **kwargs)


def _post_with_system_ssl_fallback(url, **kwargs):
    """
    Execute requests.post; if certifi lacks an intermediate/root CA trusted by
    the OS store (SSLError on Windows), retry with strict OS root store trust.
    """
    try:
        return requests.post(url, **kwargs)
    except requests.exceptions.SSLError:
        with requests.Session() as session:
            session.mount('https://', _SystemSSLAdapter())
            return session.post(url, **kwargs)


def _find_tesseract_cmd():
    cmd = shutil.which('tesseract')
    if cmd:
        return cmd
    for candidate in (
        r'C:\Program Files\Tesseract-OCR\tesseract.exe',
        r'C:\Program Files (x86)\Tesseract-OCR\tesseract.exe',
    ):
        if os.path.exists(candidate):
            return candidate
    return None


def _normalize_mime_type(content_type):
    ct = (content_type or 'image/jpeg').strip().lower()
    if ct == 'image/jpg':
        return 'image/jpeg'
    return ct


def _prepare_payload_for_ocr_space(file_bytes, content_type, max_bytes=OCR_SPACE_MAX_BYTES):
    """
    Prepare (filename, bytes, mime_type, ocr_filetype) compliant with OCR.space's
    supported formats (PNG, JPG, GIF, TIF, BMP, PDF) and free-tier 1024 KB limit.
    """
    mime_type = _normalize_mime_type(content_type)

    if mime_type == 'application/pdf':
        if len(file_bytes) > 1_000_000:
            logger.warning(
                '[OCR.space] PDF size (%d bytes) exceeds free-tier 1 MB limit.',
                len(file_bytes),
            )
            return None
        return ('document.pdf', file_bytes, 'application/pdf', 'PDF')

    if not mime_type.startswith('image/') or mime_type == 'image/svg+xml':
        return None

    default_ext = 'png' if mime_type == 'image/png' else 'jpg'
    default_filetype = 'PNG' if mime_type == 'image/png' else 'JPG'

    try:
        img = Image.open(io.BytesIO(file_bytes))
        transposed = ImageOps.exif_transpose(img)
        was_rotated = transposed is not img
        img = transposed

        # Keep small, upright PNG/JPEG buffers untouched for speed & fidelity
        if (
            not was_rotated
            and mime_type in ('image/png', 'image/jpeg')
            and len(file_bytes) <= max_bytes
        ):
            return (f'document.{default_ext}', file_bytes, mime_type, default_filetype)

        # Convert RGBA / palette transparency onto a white background before JPEG/PNG encoding
        if img.mode in ('RGBA', 'LA') or (img.mode == 'P' and 'transparency' in img.info):
            bg = Image.new('RGB', img.size, (255, 255, 255))
            rgba = img.convert('RGBA')
            bg.paste(rgba, mask=rgba.split()[-1])
            img = bg
        elif img.mode != 'RGB':
            img = img.convert('RGB')

        # If WEBP or rotated PNG is already small, encode clean PNG first
        if len(file_bytes) <= max_bytes:
            buf = io.BytesIO()
            fmt = 'PNG' if mime_type in ('image/png', 'image/webp') else 'JPEG'
            save_kwargs = {'format': fmt}
            if fmt == 'JPEG':
                save_kwargs['quality'] = 90
            img.save(buf, **save_kwargs)
            out_bytes = buf.getvalue()
            if len(out_bytes) <= max_bytes:
                if fmt == 'PNG':
                    return ('document.png', out_bytes, 'image/png', 'PNG')
                return ('document.jpg', out_bytes, 'image/jpeg', 'JPG')

        # Progressively downscale and JPEG-compress oversized camera photos under max_bytes
        for max_dim in (2200, 1800, 1400, 1000):
            working = img.copy()
            working.thumbnail((max_dim, max_dim), Image.Resampling.LANCZOS)
            for quality in (85, 72, 58, 45):
                buf = io.BytesIO()
                working.save(buf, format='JPEG', quality=quality, optimize=True)
                out_bytes = buf.getvalue()
                if len(out_bytes) <= max_bytes:
                    return ('document.jpg', out_bytes, 'image/jpeg', 'JPG')

        logger.warning('[OCR.space] Could not compress image below %d bytes.', max_bytes)
        return None
    except Exception as exc:
        logger.debug('[OCR.space] Pillow preprocessing skipped (%s); using raw buffer.', exc)
        if len(file_bytes) > 1_000_000:
            return None
        return (f'document.{default_ext}', file_bytes, mime_type, default_filetype)


def _extract_with_ocr_space(file_bytes, content_type):
    """
    Extract text via the free OCR.space API (https://api.ocr.space/parse/image).
    Returns:
      - str (may be '' if API succeeded with no readable text)
      - None if the service failed/unavailable or file unsupported/too large
    """
    api_key = (
        getattr(settings, 'OCR_SPACE_API_KEY', '')
        or os.environ.get('OCR_SPACE_API_KEY', '')
        or 'helloworld'
    ).strip() or 'helloworld'

    if api_key.lower() in ('disabled', 'none', 'off'):
        return None

    prepared = _prepare_payload_for_ocr_space(file_bytes, content_type)
    if not prepared:
        return None

    filename, payload_bytes, upload_mime, ocr_filetype = prepared
    endpoint = (
        getattr(settings, 'OCR_SPACE_ENDPOINT', '')
        or os.environ.get('OCR_SPACE_ENDPOINT', '')
        or 'https://api.ocr.space/parse/image'
    ).strip()
    preferred_engine = (
        getattr(settings, 'OCR_SPACE_ENGINE', '')
        or os.environ.get('OCR_SPACE_ENGINE', '')
        or '2'
    ).strip() or '2'

    engines_to_try = [preferred_engine]
    if preferred_engine != '1':
        engines_to_try.append('1')

    for engine_num in engines_to_try:
        try:
            resp = _post_with_system_ssl_fallback(
                endpoint,
                headers={'apikey': api_key},
                files={'file': (filename, payload_bytes, upload_mime)},
                data={
                    'language': 'eng',
                    'isOverlayRequired': 'false',
                    'scale': 'true',
                    'OCREngine': engine_num,
                    'filetype': ocr_filetype,
                },
                timeout=30,
            )
            if resp.status_code != 200:
                logger.warning(
                    '[OCR.space] Engine %s returned HTTP %s: %s',
                    engine_num,
                    resp.status_code,
                    (resp.text or '')[:200],
                )
                continue

            data = resp.json()
            is_err = bool(data.get('IsErroredOnProcessing'))
            exit_code = int(data.get('OCRExitCode') or 0)
            parsed_results = data.get('ParsedResults') or []

            if not is_err and exit_code in (1, 2):
                chunks = [
                    (item.get('ParsedText') or '').strip()
                    for item in parsed_results
                    if isinstance(item, dict) and (item.get('ParsedText') or '').strip()
                ]
                return '\n\n'.join(chunks).strip()

            err_msg = data.get('ErrorMessage') or data.get('ErrorDetails') or f'OCRExitCode={exit_code}'
            logger.warning('[OCR.space] Engine %s processing error: %s', engine_num, err_msg)
        except Exception as exc:
            logger.warning('[OCR.space] Engine %s request error: %s', engine_num, exc)

    return None


def _extract_with_gemini_vision(file_bytes, content_type):
    api_key = (getattr(settings, 'GEMINI_API_KEY', os.environ.get('GEMINI_API_KEY', '')) or '').strip()
    if not api_key or api_key in ('', 'your_gemini_api_key_here'):
        return None
    mime_type = _normalize_mime_type(content_type)
    if not (mime_type.startswith('image/') or mime_type == 'application/pdf'):
        return None
    if mime_type == 'image/svg+xml':
        return None

    b64_data = base64.b64encode(file_bytes).decode('ascii')
    candidate_models = (
        'gemini-3.5-flash-lite',
        'gemini-3.8-flash',
        'gemini-3.5-flash',
        'gemini-flash-latest',
    )
    for model in candidate_models:
        try:
            url = f'https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}'
            resp = _post_with_system_ssl_fallback(
                url,
                json={
                    'contents': [
                        {
                            'parts': [
                                {
                                    'text': (
                                        'Transcribe ONLY the exact handwritten or printed medical text, '
                                        'vitals, prescriptions, and lab findings visibly present in this document. '
                                        'Do NOT guess, assume, or invent any symptoms or text not clearly visible. '
                                        'If the image contains no readable medical text, reply exactly with NO_TEXT_FOUND.'
                                    )
                                },
                                {
                                    'inline_data': {
                                        'mime_type': mime_type,
                                        'data': b64_data,
                                    }
                                },
                            ]
                        }
                    ],
                    'generationConfig': {
                        'temperature': 0.0,
                    },
                },
                timeout=20,
            )
            if resp.status_code == 200:
                candidates = resp.json().get('candidates') or []
                if candidates:
                    parts = candidates[0].get('content', {}).get('parts') or []
                    if parts and parts[0].get('text'):
                        extracted = parts[0]['text'].strip()
                        if extracted.upper() == 'NO_TEXT_FOUND':
                            return ''
                        if len(extracted) > 2:
                            return extracted
            else:
                logger.warning('[OCR Service] Gemini Vision (%s) returned status %s', model, resp.status_code)
        except Exception as exc:
            logger.warning('[OCR Service] Gemini Vision OCR error (%s): %s', model, exc)
    return None


def extract_text_from_image(image_bytes=None, content_type='image/jpeg', manual_override_text=''):
    """
    Extract text from an uploaded prescription/report buffer.
    Returns dict: {'text': str, 'engine': str}. Never fabricates fake symptoms.
    """
    if manual_override_text and manual_override_text.strip():
        return {
            'text': manual_override_text.strip(),
            'engine': 'manual_override',
        }

    if not image_bytes:
        return {
            'text': '',
            'engine': 'empty_buffer',
        }

    mime_type = _normalize_mime_type(content_type)

    # 1. Primary OCR: Free OCR.space REST API (https://ocr.space/ocrapi)
    ocr_space_text = _extract_with_ocr_space(image_bytes, mime_type)
    if ocr_space_text:
        return {
            'text': ocr_space_text,
            'engine': 'ocr_space',
        }

    # 2. Fallback to Gemini Vision OCR when configured (helpful for >1MB PDFs or cursive handwriting)
    vision_text = _extract_with_gemini_vision(image_bytes, mime_type)
    if vision_text:
        return {
            'text': vision_text,
            'engine': 'gemini_vision_ocr',
        }

    # 3. Local Tesseract OCR fallback via pytesseract
    tesseract_cmd = _find_tesseract_cmd()
    if tesseract_cmd and mime_type.startswith('image/') and mime_type != 'image/svg+xml':
        try:
            import pytesseract

            pytesseract.pytesseract.tesseract_cmd = tesseract_cmd
            img = Image.open(io.BytesIO(image_bytes))
            raw_text = pytesseract.image_to_string(img)
            if raw_text and len(raw_text.strip()) > 2:
                return {
                    'text': raw_text.strip(),
                    'engine': 'local_ocr',
                }
        except Exception as exc:
            logger.warning('[Local OCR Engine] Tesseract extraction error: %s', exc)

    # If OCR.space/Gemini succeeded cleanly with blank/no-text image
    if ocr_space_text == '' or vision_text == '':
        return {
            'text': '',
            'engine': 'no_text_detected',
        }

    # 4. Safe empty fallback (never inject synthetic medical symptoms)
    return {
        'text': '',
        'engine': 'ocr_unavailable',
    }
