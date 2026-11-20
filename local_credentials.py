import os
import runpy
from pathlib import Path


_local_app_data = Path(os.environ.get("LOCALAPPDATA", Path.home() / "AppData" / "Local"))
CREDENTIALS_FILE = _local_app_data / "Dentsu" / "Zepto" / "login_details.py"

_credentials = runpy.run_path(str(CREDENTIALS_FILE)) if CREDENTIALS_FILE.is_file() else {}
LOGIN_EMAIL = (
    os.environ.get("LOGIN_EMAIL")
    or _credentials.get("LOGIN_EMAIL")
    or "gaurav.nawale@dentsu.com"
)
LOGIN_PASSWORD = (
    os.environ.get("ZEPTO_NIMYLE_SAVLON_PASSWORD")
    or os.environ.get("LOGIN_PASSWORD")
    or _credentials.get("LOGIN_PASSWORD")
    or "Dentsu@123"
)

if not isinstance(LOGIN_EMAIL, str) or not LOGIN_EMAIL.strip():
    raise ValueError("LOGIN_EMAIL is missing or invalid.")
if not isinstance(LOGIN_PASSWORD, str) or not LOGIN_PASSWORD:
    raise ValueError(
        "LOGIN_PASSWORD is missing. Set ZEPTO_NIMYLE_SAVLON_PASSWORD or "
        "LOGIN_PASSWORD, or add it to the local login_details.py file."
    )
