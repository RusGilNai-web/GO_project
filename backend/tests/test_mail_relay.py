import hashlib
import hmac
import os
import unittest
from unittest.mock import patch

import httpx
from app import auth, mail_relay

URL = 'https://script.google.com/macros/s/test/exec'
TARGET = 'https://script.googleusercontent.com/macros/echo?test=1'
KEY = 'fake-unit-test-secret-not-for-deployments'
ENV = {'GO_MAIL_RELAY_URL': URL, 'GO_MAIL_RELAY_SECRET': KEY}

class MailRelayTests(unittest.TestCase):
    def test_signed_request_and_content_service_redirect(self):
        with patch.dict(os.environ, ENV, clear=True), patch('app.mail_relay.httpx.post') as post, patch('app.mail_relay.httpx.get') as get:
            post.return_value = httpx.Response(302, headers={'location': TARGET})
            get.return_value = httpx.Response(200, json={'ok': True}, request=httpx.Request('GET', TARGET))
            auth.send_code('player@example.com', '012345')
            data = post.call_args.kwargs['json']
            msg = f"v1\n{data['ts']}\n{data['nonce']}\n{data['email']}\n{data['code']}"
            self.assertEqual(data['sig'], hmac.new(KEY.encode(), msg.encode(), hashlib.sha256).hexdigest())
            self.assertNotIn(KEY, str(data))
            self.assertFalse(post.call_args.kwargs['follow_redirects'])
            self.assertEqual(get.call_args.args, (TARGET,))
            self.assertNotIn('json', get.call_args.kwargs)

    def test_fails_closed_for_partial_config_or_bad_url(self):
        for env in ({'GO_MAIL_RELAY_URL': URL}, {'GO_MAIL_RELAY_SECRET': KEY}, dict(ENV, GO_MAIL_RELAY_URL='https://example.com/')):
            with patch.dict(os.environ, env, clear=True), patch('app.mail_relay.httpx.post') as post:
                with self.assertRaises(RuntimeError): auth.send_code('player@example.com', '012345')
                post.assert_not_called()

    def test_rejects_untrusted_redirect_and_non_success(self):
        with patch.dict(os.environ, ENV, clear=True), patch('app.mail_relay.httpx.post') as post, patch('app.mail_relay.httpx.get') as get:
            post.return_value = httpx.Response(302, headers={'location': 'https://bad.example/redirect'})
            with self.assertRaises(RuntimeError): auth.send_code('player@example.com', '012345')
            get.assert_not_called()
            for payload in ({'ok': False}, [], {'ok': 'true'}):
                post.return_value = httpx.Response(200, json=payload, request=httpx.Request('POST', URL))
                with self.assertRaises(RuntimeError): auth.send_code('player@example.com', '012345')
            post.side_effect = httpx.ConnectError('sensitive response 012345')
            with self.assertRaisesRegex(RuntimeError, '^Email relay unavailable$'):
                auth.send_code('player@example.com', '012345')

    def test_relay_daily_quota(self):
        with patch.dict(os.environ, ENV, clear=True), patch('app.auth.rate', return_value=True) as rate:
            self.assertTrue(auth.reserve_delivery(None, 'actor', 'player@example.com', 'ip'))
            self.assertEqual(rate.call_args_list[-1].args[2], 80)
