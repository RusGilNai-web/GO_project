import os
from io import StringIO
from contextlib import redirect_stdout, redirect_stderr
import unittest
from unittest.mock import patch
import httpx
from app.auth import send_code

class MailTests(unittest.TestCase):
    def test_https_mail(self):
        with patch.dict(os.environ,{"BREVO_API_KEY":"test","BREVO_FROM":"sender@example.com"},clear=True), patch("app.auth.httpx.post") as post:
            send_code("recipient@example.com","123456")
            self.assertEqual(post.call_args.args[0],"https://api.brevo.com/v3/smtp/email")
            data=post.call_args.kwargs
            self.assertEqual(data["headers"]["api-key"],"test")
            self.assertEqual(data["json"]["to"],[{"email":"recipient@example.com"}])
            self.assertIn("123456",data["json"]["textContent"])
            post.return_value.raise_for_status.side_effect=httpx.ConnectError("failed")
            with self.assertRaises(RuntimeError):
                send_code("recipient@example.com","123456")

    def test_missing_sender(self):
        with patch.dict(os.environ,{"BREVO_API_KEY":"test"},clear=True):
            with self.assertRaises(RuntimeError):
                send_code("recipient@example.com","123456")

    def test_no_development_code_logging(self):
        out = StringIO()
        with patch.dict(os.environ,{"GO_DEV_MAIL":"1"},clear=True), redirect_stdout(out), redirect_stderr(out):
            with self.assertRaises(RuntimeError):
                send_code("recipient@example.com","123456")
        self.assertEqual(out.getvalue(), "")
