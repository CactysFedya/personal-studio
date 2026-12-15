import unittest

from fastapi.testclient import TestClient

import backend


class MailTest(unittest.TestCase):
    def setUp(self):
        self.api = TestClient(backend.app, base_url="http://localhost")

    def decode(self, raw):
        return self.api.post("/api/mail/decode", content=raw, headers={"Content-Type": "message/rfc822"})

    def test_text_part_only(self):
        raw = (b'Subject: Test\r\nContent-Type: multipart/alternative; boundary=example\r\n\r\n'
               b'--example\r\nContent-Type: text/plain\r\n\r\nLocal\r\n'
               b'--example\r\nContent-Type: text/html\r\n\r\n<img src="https://invalid.example">\r\n--example--')
        response = self.decode(raw)
        self.assertEqual(response.status_code, 200)
        self.assertEqual(response.json()["body"], "Local")
        self.assertNotIn("invalid.example", response.text)

    def test_reject_unsupported(self):
        self.assertEqual(self.decode(b"Subject: HTML\r\nContent-Type: text/html\r\n\r\n<p>html</p>").status_code, 422)
        self.assertEqual(self.decode(b"x" * 262145).status_code, 413)
        self.assertEqual(self.decode(b"invalid").status_code, 422)
