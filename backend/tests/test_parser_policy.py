"""Production environment normalization must preserve parser isolation."""
import os
import unittest
from unittest.mock import patch
from app.core.parser_sandbox import configured_parser_mode, parser_command, ParserSandboxUnavailable


class ParserPolicyTests(unittest.TestCase):
    def test_all_accepted_production_spellings_require_isolation_when_mode_omitted(self):
        for environment in ("production", "Production", "PRODUCTION", " production "):
            with self.subTest(environment=environment), patch.dict(os.environ, {"APP_ENV": environment}), patch("app.core.parser_sandbox.sys.platform", "win32"):
                with patch.dict(os.environ):
                    os.environ.pop("PARSER_SANDBOX_MODE", None)
                    self.assertEqual(configured_parser_mode(environment, None), "bubblewrap")
                    for parser in ("pdf_extraction", "image_validation"):
                        with self.assertRaises(ParserSandboxUnavailable): parser_command(parser)
                with patch.dict(os.environ, {"PARSER_SANDBOX_MODE": "process"}):
                    with self.assertRaises(ParserSandboxUnavailable): parser_command("pdf_extraction")
