// Run with Node. All Google services are mocked; no real messages.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const crypto = require('node:crypto');
const values = new Map([['GO_MAIL_RELAY_SECRET','fake-unit-test-secret-not-for-deployments']]);
const sent = [];
let quota = 100;
const ctx = vm.createContext({
  ContentService: { MimeType: {JSON: 'JSON'}, createTextOutput: text => ({ text, setMimeType() {return this;} }) },
  PropertiesService: { getScriptProperties: () => ({ getProperty: k => values.get(k), setProperty: (k,v) => values.set(k,v) }) },
  Utilities: { Charset: {UTF_8:'UTF-8'}, computeHmacSha256Signature: (v,k) => [...crypto.createHmac('sha256',k).update(v).digest()].map(x=>x>127?x-256:x) },
  LockService: { getScriptLock: () => ({tryLock: () => true, releaseLock: () => {}}) },
  MailApp: {getRemainingDailyQuota: () => quota, sendEmail: data => sent.push(data)},
});
vm.runInContext(fs.readFileSync(require('node:path').join(__dirname,'../scripts/mail-relay/Code.gs'),'utf8'),ctx);
function signed(overrides={}) {
  const p={ts:Date.now(),nonce:crypto.randomBytes(16).toString('hex'),email:'player@example.com',code:'012345',...overrides};
  const data=`v1\n${p.ts}\n${p.nonce}\n${p.email}\n${p.code}`;
  p.sig=crypto.createHmac('sha256',values.get('GO_MAIL_RELAY_SECRET')).update(data).digest('hex');
  return p;
}
function call(p) {return JSON.parse(ctx.doPost({postData:{contents:JSON.stringify(p)}}).text).ok;}
let p=signed(); assert.equal(call(p),true); assert.equal(sent.length,1); assert.equal(sent[0].to,p.email); assert.match(sent[0].body,/012345/);
assert.equal(call(p),false); assert.equal(sent.length,1);
assert.equal(call({...signed(),sig:'0'.repeat(64)}),false);
assert.equal(call({...signed(),email:'other@example.com'}),false);
assert.equal(call(signed({ts:Date.now()-121000})),false);
assert.equal(call(signed({email:'a@example.com,b@example.com'})),false);
assert.equal(call(signed({code:'nope'})),false);
assert.equal(sent.length,1);
assert.ok(!values.get('GO_MAIL_NONCES').includes(p.code));
assert.ok(!values.get('GO_MAIL_NONCES').includes(p.email));
quota=0; assert.equal(call(signed()),false); assert.equal(sent.length,1);
console.log('Mail relay: signature, replay, expiry, malformed input, quota and no OTP storage passed');
