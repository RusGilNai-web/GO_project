// Deploy as an owner-executed Apps Script web app. Never store OTPs or log payloads.
// Script Properties: GO_MAIL_RELAY_SECRET (same independent random 32+ char value as Render).
const WINDOW_MS = 120000;

function reply(ok) {
  return ContentService.createTextOutput(JSON.stringify({ok: ok}))
    .setMimeType(ContentService.MimeType.JSON);
}

function signatureEquals(a, b) {
  if (typeof a !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < b.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

function doPost(e) {
  let lock = null;
  try {
    const raw = e && e.postData && e.postData.contents;
    if (!raw || raw.length > 2048) return reply(false);
    const p = JSON.parse(raw);
    if (!p || typeof p.email !== 'string' || p.email.length > 254 ||
        !/^[^\s@,;<>\r\n]+@[^\s@,;<>\r\n]+\.[^\s@,;<>\r\n]+$/.test(p.email) ||
        typeof p.code !== 'string' || !/^\d{6}$/.test(p.code) ||
        typeof p.nonce !== 'string' || !/^[a-f0-9]{32}$/.test(p.nonce) ||
        typeof p.sig !== 'string' || !/^[a-f0-9]{64}$/.test(p.sig) ||
        !Number.isSafeInteger(p.ts) || Math.abs(Date.now() - p.ts) > WINDOW_MS) return reply(false);
    const props = PropertiesService.getScriptProperties();
    const key = props.getProperty('GO_MAIL_RELAY_SECRET');
    if (!key || key.length < 32) return reply(false);
    const message = 'v1\n' + p.ts + '\n' + p.nonce + '\n' + p.email + '\n' + p.code;
    const sig = Utilities.computeHmacSha256Signature(message, key, Utilities.Charset.UTF_8)
      .map(b => ((b + 256) % 256).toString(16).padStart(2, '0')).join('');
    if (!signatureEquals(p.sig, sig)) return reply(false);

    lock = LockService.getScriptLock();
    if (!lock.tryLock(5000)) { lock = null; return reply(false); }
    const now = Date.now();
    if (Math.abs(now - p.ts) > WINDOW_MS) return reply(false);
    const previous = JSON.parse(props.getProperty('GO_MAIL_NONCES') || '{}');
    const nonces = Object.create(null);
    for (const [nonce, expiration] of Object.entries(previous)) {
      if (expiration >= now) nonces[nonce] = expiration;
    }
    if (nonces[p.nonce] !== undefined || Object.keys(nonces).length >= 100) return reply(false);
    if (MailApp.getRemainingDailyQuota() <= 0) return reply(false);
    // Persist the nonce before sending: even an ambiguous provider failure cannot
    // make an intercepted signed request deliver twice. No email/code is stored.
    nonces[p.nonce] = p.ts + WINDOW_MS;
    props.setProperty('GO_MAIL_NONCES', JSON.stringify(nonces));
    MailApp.sendEmail({
      to: p.email,
      subject: 'Гошка — код регистрации',
      body: 'Ваш код регистрации: ' + p.code + '. Действует 10 минут.\n' +
            'Если вы не регистрировались в Гошке, проигнорируйте это письмо.',
      name: 'Гошка'
    });
    return reply(true);
  } catch (_) {
    return reply(false);
  } finally {
    if (lock) lock.releaseLock();
  }
}
