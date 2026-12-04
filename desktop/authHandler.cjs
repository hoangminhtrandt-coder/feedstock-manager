const crypto = require('node:crypto');
const fs = require('node:fs');
const path = require('node:path');

const AUTH_TIMEOUT_MS = 180_000;
const MAX_BODY_BYTES = 1024 * 1024;

function escapeScriptJson(value) {
  return JSON.stringify(value).replace(/</g, '\\u003c');
}

function readJsonBody(req) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;

    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > MAX_BODY_BYTES) {
        reject(new Error('Payload quá lớn'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });

    req.on('end', () => {
      try {
        const raw = Buffer.concat(chunks).toString('utf8');
        resolve(raw ? JSON.parse(raw) : {});
      } catch (err) {
        reject(err);
      }
    });

    req.on('error', reject);
  });
}

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function sendHtml(res, statusCode, html) {
  res.writeHead(statusCode, {
    'Content-Type': 'text/html; charset=utf-8',
    'Cache-Control': 'no-store',
  });
  res.end(html);
}

function resolveSdkFile(distDir, filename) {
  const allowed = new Set(['firebase-app-compat.js', 'firebase-auth-compat.js']);
  if (!allowed.has(filename)) return null;

  const candidates = [
    path.join(distDir, '__desktop-sdk', filename),
    path.join(__dirname, '..', 'node_modules', 'firebase', filename),
  ];

  for (const candidate of candidates) {
    if (fs.existsSync(candidate)) {
      return candidate;
    }
  }
  return null;
}

function renderAuthHtml(nonce, firebaseConfig) {
  const safePayload = escapeScriptJson({
    nonce,
    firebaseConfig: {
      apiKey: firebaseConfig.apiKey,
      authDomain: firebaseConfig.authDomain,
      projectId: firebaseConfig.projectId,
      storageBucket: firebaseConfig.storageBucket || undefined,
      messagingSenderId: firebaseConfig.messagingSenderId || undefined,
      appId: firebaseConfig.appId || undefined,
    },
  });

  return `<!DOCTYPE html>
<html lang="vi">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>Đăng nhập FeedStock Manager</title>
  <style>
    :root {
      color-scheme: dark;
      font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, sans-serif;
    }
    body {
      margin: 0;
      min-height: 100vh;
      display: flex;
      align-items: center;
      justify-content: center;
      background: #0b1220;
      color: #f8fafc;
      padding: 24px;
    }
    .card {
      width: 100%;
      max-width: 440px;
      background: #111827;
      border: 1px solid #1f2937;
      border-radius: 18px;
      padding: 28px;
      box-shadow: 0 20px 50px rgba(0, 0, 0, 0.45);
      text-align: center;
    }
    .badge {
      display: inline-block;
      padding: 5px 12px;
      border-radius: 999px;
      background: rgba(16, 185, 129, 0.14);
      border: 1px solid rgba(16, 185, 129, 0.35);
      color: #34d399;
      font-size: 12px;
      font-weight: 700;
      margin-bottom: 14px;
    }
    h1 {
      margin: 0 0 8px;
      font-size: 22px;
    }
    p {
      margin: 0 0 20px;
      color: #94a3b8;
      font-size: 14px;
      line-height: 1.5;
    }
    .status {
      padding: 12px 14px;
      border-radius: 12px;
      background: #0f172a;
      border: 1px solid #1e293b;
      color: #e2e8f0;
      font-size: 13px;
      margin-bottom: 18px;
      word-break: break-word;
    }
    .status.ok {
      border-color: #10b981;
      color: #6ee7b7;
    }
    .status.err {
      border-color: #ef4444;
      color: #fca5a5;
    }
    .actions {
      display: flex;
      gap: 10px;
      justify-content: center;
      flex-wrap: wrap;
    }
    button {
      border: 0;
      border-radius: 10px;
      padding: 11px 18px;
      font-size: 14px;
      font-weight: 600;
      cursor: pointer;
    }
    .btn-primary {
      background: #10b981;
      color: #052e16;
    }
    .btn-primary:hover {
      background: #34d399;
    }
    .btn-secondary {
      background: #1e293b;
      color: #cbd5e1;
    }
    button:disabled {
      opacity: 0.6;
      cursor: default;
    }
  </style>
</head>
<body>
  <div class="card">
    <div class="badge">FeedStock Manager Desktop</div>
    <h1>Đăng nhập bằng Google</h1>
    <p>Xác thực tài khoản Google để đồng bộ dữ liệu hai chiều giữa Windows, Android và iOS.</p>
    <div id="status" class="status">Đang chuẩn bị cửa sổ đăng nhập Google...</div>
    <div class="actions">
      <button id="signInBtn" class="btn-primary">Chọn tài khoản Google</button>
      <button id="cancelBtn" class="btn-secondary">Hủy</button>
    </div>
  </div>

  <script src="/__desktop-sdk/firebase-app-compat.js"></script>
  <script src="/__desktop-sdk/firebase-auth-compat.js"></script>
  <script>
    (function () {
      const data = ${safePayload};
      const statusEl = document.getElementById('status');
      const signInBtn = document.getElementById('signInBtn');
      const cancelBtn = document.getElementById('cancelBtn');
      let finished = false;
      let inFlight = false;

      function setStatus(message, kind) {
        statusEl.textContent = message;
        statusEl.className = 'status' + (kind ? ' ' + kind : '');
      }

      if (!window.firebase || !firebase.auth) {
        setStatus('Không tải được Firebase SDK cục bộ.', 'err');
        return;
      }

      if (!firebase.apps.length) {
        firebase.initializeApp(data.firebaseConfig);
      }

      const auth = firebase.auth();

      async function runGoogleSignIn() {
        if (finished || inFlight) return;
        inFlight = true;
        signInBtn.disabled = true;
        setStatus('Đang mở cửa sổ chọn tài khoản Google...', '');

        try {
          await auth.setPersistence(firebase.auth.Auth.Persistence.NONE);
          const provider = new firebase.auth.GoogleAuthProvider();
          provider.setCustomParameters({ prompt: 'select_account' });
          const result = await auth.signInWithPopup(provider);
          const cred =
            result.credential ||
            firebase.auth.GoogleAuthProvider.credentialFromResult(result);

          if (!cred || (!cred.idToken && !cred.accessToken)) {
            throw new Error('Google không trả về token xác thực.');
          }

          const resp = await fetch('/__desktop-auth-callback', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              nonce: data.nonce,
              idToken: cred.idToken || null,
              accessToken: cred.accessToken || null,
            }),
          });

          if (!resp.ok) {
            throw new Error('Không thể gửi kết quả đăng nhập về ứng dụng desktop.');
          }

          finished = true;
          cancelBtn.disabled = true;
          setStatus(
            'Đăng nhập thành công! Bạn có thể đóng tab trình duyệt này và quay lại FeedStock Manager.',
            'ok'
          );
          setTimeout(() => {
            try { window.close(); } catch (_) {}
          }, 900);
        } catch (err) {
          const code = err && err.code ? err.code : '';
          if (code === 'auth/popup-blocked') {
            setStatus(
              'Trình duyệt đã chặn cửa sổ bật lên. Nhấn "Chọn tài khoản Google" bên dưới để tiếp tục.',
              'err'
            );
          } else if (code === 'auth/popup-closed-by-user') {
            setStatus(
              'Bạn đã đóng cửa sổ đăng nhập Google. Nhấn "Chọn tài khoản Google" nếu muốn thử lại.',
              'err'
            );
          } else {
            setStatus('Lỗi đăng nhập: ' + (err && err.message ? err.message : String(err)), 'err');
          }
          signInBtn.disabled = false;
        } finally {
          inFlight = false;
        }
      }

      signInBtn.addEventListener('click', runGoogleSignIn);

      cancelBtn.addEventListener('click', async () => {
        if (finished) return;
        finished = true;
        signInBtn.disabled = true;
        cancelBtn.disabled = true;
        await fetch('/__desktop-auth-cancel', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ nonce: data.nonce }),
        }).catch(() => {});
        setStatus('Đã hủy đăng nhập. Bạn có thể đóng tab này.', '');
      });

      setTimeout(runGoogleSignIn, 120);
    })();
  </script>
</body>
</html>`;
}

/**
 * Tạo bộ xử lý Google OAuth trên hệ thống trình duyệt mặc định (Chrome/Edge) qua loopback HTTP.
 */
function createDesktopAuthHandler({ onFocusApp }) {
  const pendingSessions = new Map();

  function clearSession(nonce) {
    const entry = pendingSessions.get(nonce);
    if (!entry) return null;
    clearTimeout(entry.timer);
    pendingSessions.delete(nonce);
    return entry;
  }

  function startGoogleSignIn({ baseUrl, firebaseConfig, shell }) {
    if (!firebaseConfig || !firebaseConfig.apiKey || !firebaseConfig.authDomain) {
      return Promise.reject(
        new Error('Thiếu cấu hình Firebase Web (apiKey/authDomain) để đăng nhập Google trên Windows.')
      );
    }

    const nonce = crypto.randomBytes(24).toString('hex');
    const authUrl = `${baseUrl}/__desktop-auth?nonce=${encodeURIComponent(nonce)}`;

    return new Promise((resolve, reject) => {
      const timer = setTimeout(() => {
        clearSession(nonce);
        reject(new Error('Quá thời gian đăng nhập Google trên trình duyệt. Vui lòng thử lại.'));
      }, AUTH_TIMEOUT_MS);

      pendingSessions.set(nonce, {
        firebaseConfig,
        resolve,
        reject,
        timer,
      });

      shell.openExternal(authUrl).catch((err) => {
        clearSession(nonce);
        reject(err);
      });
    });
  }

  async function handleHttpRequest(req, res, urlObj, { distDir }) {
    const pathname = urlObj.pathname;

    if (pathname.startsWith('/__desktop-sdk/') && req.method === 'GET') {
      const filename = pathname.slice('/__desktop-sdk/'.length);
      const resolvedPath = resolveSdkFile(distDir, filename);
      if (!resolvedPath) {
        res.writeHead(404);
        res.end('Not found');
        return true;
      }
      const js = await fs.promises.readFile(resolvedPath, 'utf8');
      res.writeHead(200, {
        'Content-Type': 'application/javascript; charset=utf-8',
        'Cache-Control': 'no-store',
      });
      res.end(js);
      return true;
    }

    if (pathname === '/__desktop-auth' && req.method === 'GET') {
      const nonce = urlObj.searchParams.get('nonce') || '';
      const entry = pendingSessions.get(nonce);
      if (!entry) {
        sendHtml(
          res,
          410,
          '<!DOCTYPE html><html lang="vi"><body style="font-family:sans-serif;background:#0b1220;color:#f8fafc;padding:32px"><h2>Phiên đăng nhập đã hết hạn hoặc đã hoàn tất</h2><p>Vui lòng quay lại ứng dụng FeedStock Manager và nhấn Đăng nhập lại nếu cần.</p></body></html>'
        );
        return true;
      }
      sendHtml(res, 200, renderAuthHtml(nonce, entry.firebaseConfig));
      return true;
    }

    if (pathname === '/__desktop-auth-callback' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const nonce = typeof body.nonce === 'string' ? body.nonce : '';
        const entry = clearSession(nonce);
        if (!entry) {
          sendJson(res, 410, { ok: false, error: 'Phiên đăng nhập không còn hợp lệ.' });
          return true;
        }
        entry.resolve({
          idToken: typeof body.idToken === 'string' ? body.idToken : null,
          accessToken: typeof body.accessToken === 'string' ? body.accessToken : null,
        });
        if (typeof onFocusApp === 'function') {
          onFocusApp();
        }
        sendJson(res, 200, { ok: true });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err && err.message ? err.message : 'Bad request' });
      }
      return true;
    }

    if (pathname === '/__desktop-auth-cancel' && req.method === 'POST') {
      try {
        const body = await readJsonBody(req);
        const nonce = typeof body.nonce === 'string' ? body.nonce : '';
        const entry = clearSession(nonce);
        if (entry) {
          entry.reject(new Error('Bạn đã hủy đăng nhập Google.'));
          if (typeof onFocusApp === 'function') {
            onFocusApp();
          }
        }
        sendJson(res, 200, { ok: true });
      } catch (err) {
        sendJson(res, 400, { ok: false, error: err && err.message ? err.message : 'Bad request' });
      }
      return true;
    }

    return false;
  }

  function dispose() {
    for (const [nonce, entry] of pendingSessions.entries()) {
      clearTimeout(entry.timer);
      entry.reject(new Error('Ứng dụng đã đóng trước khi hoàn tất đăng nhập.'));
      pendingSessions.delete(nonce);
    }
  }

  return {
    startGoogleSignIn,
    handleHttpRequest,
    dispose,
  };
}

module.exports = {
  createDesktopAuthHandler,
};
