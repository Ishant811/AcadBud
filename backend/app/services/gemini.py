"""Small provider adapter for Gemini's REST API. Keys never leave the server."""
import json
import urllib.error
import urllib.request

from app.core.config import GEMINI_API_KEY, GEMINI_MODEL

class AIProviderUnavailable(RuntimeError):
    pass

class AIProviderError(RuntimeError):
    pass

def generate_text(prompt: str, *, json_mode: bool = False) -> str:
    if not GEMINI_API_KEY:
        raise AIProviderUnavailable("AI is not configured. Set GEMINI_API_KEY on the backend.")
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{GEMINI_MODEL}:generateContent"
    generation_config = {"temperature": 0.2, "maxOutputTokens": 2048}
    if json_mode:
        generation_config["responseMimeType"] = "application/json"
    payload = {"contents": [{"role": "user", "parts": [{"text": prompt}]}], "generationConfig": generation_config}
    request = urllib.request.Request(url, data=json.dumps(payload).encode(), headers={"Content-Type": "application/json", "x-goog-api-key": GEMINI_API_KEY}, method="POST")
    try:
        with urllib.request.urlopen(request, timeout=35) as response:
            data = json.loads(response.read().decode("utf-8"))
    except urllib.error.HTTPError as exc:
        if exc.code == 429:
            raise AIProviderError("The AI provider is rate-limiting requests. Try again shortly.") from exc
        raise AIProviderError(f"The AI provider returned HTTP {exc.code}.") from exc
    except (urllib.error.URLError, TimeoutError, json.JSONDecodeError) as exc:
        raise AIProviderError("The AI provider could not be reached or returned invalid data.") from exc
    try:
        return "".join(part.get("text", "") for part in data["candidates"][0]["content"]["parts"]).strip()
    except (KeyError, IndexError, TypeError) as exc:
        raise AIProviderError("The AI provider returned an empty or unexpected response.") from exc
