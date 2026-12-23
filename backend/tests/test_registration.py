"""Registration security tests. No network emails are sent by this suite."""
import tempfile
import unittest
from unittest.mock import patch

from fastapi.testclient import TestClient
from app import auth
from app.main import make_app
from app.games import now


class RegistrationTests(unittest.TestCase):
    def setUp(self):
        self.temp = tempfile.TemporaryDirectory()
        self.addCleanup(self.temp.cleanup)
        self.env = patch.dict('os.environ', {'GO_OTP_SECRET': 'test-only-otp-secret-not-for-deployments'})
        self.env.start()
        self.addCleanup(self.env.stop)
        self.app = make_app('sqlite:///'+self.temp.name+'/test.sqlite3')
        self.client = TestClient(self.app)
        self.client.__enter__()
        self.addCleanup(self.client.__exit__, None, None, None)
        self.sender = patch('app.auth.send_code')
        self.send = self.sender.start()
        self.addCleanup(self.sender.stop)
        self.h = self.guest()
        self.email = 'registration@example.com'
        self.password = 'a-valid-password'

    def guest(self):
        return {'Authorization':'Bearer '+self.client.post('/api/session/guest').json()['token']}

    def post(self, endpoint, data, h=None):
        return self.client.post('/api/session/'+endpoint, headers=h or self.h, json=data)

    def request(self, email=None, h=None):
        return self.post('code', {'email':email or self.email,'password':self.password}, h)

    def resend(self, h=None):
        return self.post('resend', {'email':self.email}, h)

    def confirm(self, code, h=None):
        return self.post('confirm', {'email':self.email,'code':code}, h)

    def registration(self, h=None):
        with self.app.state.db.tx(write=False) as tx:
            actor = auth.actor_for(tx, (h or self.h)['Authorization'][7:])
            return tx.get('registrations', actor)

    def alter_registration(self, **values):
        with self.app.state.db.tx() as tx:
            actor = auth.actor_for(tx, self.h['Authorization'][7:])
            reg = tx.get('registrations', actor)
            reg.update(values)
            tx.put('registrations', actor, reg)

    def cooldown_elapsed(self):
        with self.app.state.db.tx() as tx:
            tx.execute("UPDATE login_limits SET expires=? WHERE key LIKE 'mail-cooldown-%'", (now()-1,))

    def issued_code(self):
        self.assertEqual(self.request().json(), {'ok':True})
        return self.send.call_args.args[1]

    def bad_code(self, code):
        return '000000' if code != '000000' else '000001'

    def test_consumed_once_password_hash_and_nickname_grant(self):
        self.assertEqual(self.post('nickname', {'name':'Tester'}).status_code,403)
        code = self.issued_code()
        reg = self.registration()
        self.assertEqual(reg['delivery'],'sent')
        self.assertFalse(reg['confirmed'])
        self.assertNotEqual(reg['codeHash'], code)
        self.assertNotEqual(reg['codeHash'], auth.token_hash(reg['salt']+code))
        self.assertNotEqual(reg['password'], self.password)
        self.assertEqual(reg['expires']-reg['sent'],auth.CODE_TTL)
        self.assertEqual(self.confirm(code, self.guest()).json(),{'ok':False,'error':'expired-code'})
        self.assertEqual(self.confirm(code).json(),{'ok':True})
        reg = self.registration()
        self.assertNotIn('codeHash',reg)
        self.assertNotIn('salt',reg)
        self.assertEqual(self.confirm(code).json(),{'ok':False,'error':'expired-code'})
        self.assertEqual(self.resend().status_code,404)
        self.assertTrue(self.post('nickname',{'name':'Tester'}).json()['ok'])
        logged = self.post('login',{'email':self.email,'password':self.password},self.guest())
        self.assertTrue(logged.json()['ok'])

    def test_cooldown_shared_initial_resend_and_guest(self):
        self.issued_code()
        for response in (self.request(), self.resend(), self.request(self.email.upper(),self.guest())):
            self.assertEqual(response.status_code,429)
        self.assertEqual(self.send.call_count,1)

    def test_resend_invalidates_old_code(self):
        code = self.issued_code()
        self.cooldown_elapsed()
        self.assertTrue(self.resend().json()['ok'])
        fresh = self.send.call_args.args[1]
        self.assertNotEqual(code,fresh)
        self.assertEqual(self.confirm(code).json()['error'],'wrong-code')
        self.assertTrue(self.confirm(fresh).json()['ok'])

    def test_initial_request_also_invalidates_previous_code(self):
        old = self.issued_code()
        self.cooldown_elapsed()
        self.assertTrue(self.request().json()['ok'])
        fresh = self.send.call_args.args[1]
        self.assertNotEqual(fresh,old)
        self.assertEqual(self.confirm(old).json()['error'],'wrong-code')
        self.assertTrue(self.confirm(fresh).json()['ok'])

    def test_email_and_actor_delivery_limits(self):
        self.issued_code()
        for _ in range(4):
            self.cooldown_elapsed()
            self.assertTrue(self.resend().json()['ok'])
        self.cooldown_elapsed()
        self.assertEqual(self.resend().status_code,429)
        self.assertEqual(self.request(self.email,self.guest()).status_code,429)
        self.assertEqual(self.request('alternate@example.com').status_code,429)
        self.assertEqual(self.send.call_count,5)

    def test_max_attempts_and_hourly_limit_across_resends(self):
        code = self.issued_code()
        for _ in range(5): self.assertEqual(self.confirm(self.bad_code(code)).json()['error'],'wrong-code')
        self.assertEqual(self.confirm(code).json()['error'],'expired-code')
        self.cooldown_elapsed()
        self.assertTrue(self.resend().json()['ok'])
        code = self.send.call_args.args[1]
        for _ in range(5): self.assertEqual(self.confirm(self.bad_code(code)).json()['error'],'wrong-code')
        self.cooldown_elapsed()
        self.assertTrue(self.resend().json()['ok'])
        self.assertEqual(self.confirm(self.send.call_args.args[1]).json()['error'],'expired-code')
        self.cooldown_elapsed()
        other = self.guest()
        self.assertTrue(self.request(self.email,other).json()['ok'])
        self.assertEqual(self.confirm(self.send.call_args.args[1],other).json()['error'],'expired-code')

    def test_expiry_and_grant_expiry(self):
        code = self.issued_code()
        self.alter_registration(expires=now())
        self.assertEqual(self.confirm(code).json()['error'],'expired-code')
        self.cooldown_elapsed()
        self.assertTrue(self.resend().json()['ok'])
        self.assertTrue(self.confirm(self.send.call_args.args[1]).json()['ok'])
        self.alter_registration(confirmedUntil=now()-1)
        self.assertEqual(self.post('nickname',{'name':'Tester'}).status_code,403)

    def test_pending_delivery_cannot_confirm(self):
        def while_pending(email, code):
            self.assertEqual(self.confirm(code).json()['error'],'expired-code')
        self.send.side_effect = while_pending
        self.assertTrue(self.request().json()['ok'])
        self.assertTrue(self.confirm(self.send.call_args.args[1]).json()['ok'])

    def test_delivery_failure_invalidates_and_logs_no_secret(self):
        self.send.side_effect = RuntimeError('sensitive provider payload 123456')
        with self.assertLogs('go',level='WARNING') as logs:
            response = self.request()
        self.assertEqual(response.status_code,503)
        self.assertNotIn('123456',' '.join(logs.output))
        self.assertNotIn(self.email,' '.join(logs.output))
        reg = self.registration()
        self.assertEqual(reg['delivery'],'failed')
        self.assertNotIn('codeHash',reg)
        self.assertEqual(self.confirm(self.send.call_args.args[1]).json()['error'],'expired-code')
        self.assertEqual(self.resend().status_code,429)
        self.cooldown_elapsed()
        self.send.side_effect = None
        self.assertTrue(self.resend().json()['ok'])
        self.assertTrue(self.confirm(self.send.call_args.args[1]).json()['ok'])

    def test_registration_unavailable_without_secret_and_no_input_echo(self):
        with patch.dict('os.environ',{'GO_OTP_SECRET':''}):
            self.assertEqual(self.request().status_code,503)
        self.assertEqual(self.send.call_count,0)
        response = self.confirm('1234567')
        self.assertEqual(response.status_code,422)
        self.assertNotIn('1234567',response.text)
        self.assertNotIn(self.email,response.text)

    def test_ip_and_global_quotas(self):
        with self.app.state.db.tx() as tx:
            t = now()
            tx.execute('INSERT INTO login_limits(key,attempts,expires) VALUES (?,?,?)', ('code-ip:testclient',30,t+auth.HOUR))
        self.assertEqual(self.request().status_code,429)
        with self.app.state.db.tx() as tx:
            tx.execute('DELETE FROM login_limits WHERE key=?',('code-ip:testclient',))
            t = now()
            tx.execute('INSERT INTO login_limits(key,attempts,expires) VALUES (?,?,?)',('mail-day:'+str(t//auth.DAY),250,t+auth.DAY))
        self.assertEqual(self.request().status_code,429)
        self.assertEqual(self.send.call_count,0)

    def test_legacy_registration_code_is_invalid(self):
        code = self.issued_code()
        self.alter_registration(delivery=None, codeHash=auth.token_hash(self.registration()['salt']+code))
        self.assertEqual(self.confirm(code).json()['error'],'expired-code')
