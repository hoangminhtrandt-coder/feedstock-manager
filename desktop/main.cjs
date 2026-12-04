const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { app, BrowserWindow, dialog, ipcMain, Menu, screen, shell } = require('electron');

const { createDesktopAuthHandler } = require('./authHandler.cjs');
const { createDesktopSqliteAdapter } = require('./sqliteAdapter.cjs');

const MIME_TYPES = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.ttf': 'font/ttf',
  '.otf': 'font/otf',
  '.woff': 'font/woff',
  '.woff2': 'font/woff2',
  '.wasm': 'application/wasm',
};

const DIST_DIR = path.join(__dirname, '..', 'dist');
const DEV_SERVER_URL = process.env.FEEDSTOCK_DESKTOP_DEV_URL || '';

let mainWindow = null;
let httpServer = null;
let serverBaseUrl = null;
let sqliteAdapter = null;
const pendingPrintHtml = new Map();

function focusMainWindow() {
  if (!mainWindow || mainWindow.isDestroyed()) return;
  if (mainWindow.isMinimized()) mainWindow.restore();
  mainWindow.show();
  mainWindow.focus();
}

const authHandler = createDesktopAuthHandler({
  onFocusApp: focusMainWindow,
});

function resolveWindowIcon() {
  const candidates = [
    path.join(__dirname, '..', 'assets', 'images', 'icon.png'),
    path.join(__dirname, '..', 'assets', 'images', 'favicon.png'),
  ];
  return candidates.find((p) => fs.existsSync(p));
}

function getSafeDistPath(requestPathname) {
  const decoded = decodeURIComponent(requestPathname);
  const rel = decoded.replace(/^\/+/, '');
  const fullPath = path.resolve(DIST_DIR, rel);
  const rootWithSep = DIST_DIR.endsWith(path.sep) ? DIST_DIR : DIST_DIR + path.sep;
  if (fullPath !== DIST_DIR && !fullPath.startsWith(rootWithSep)) {
    return null;
  }
  return fullPath;
}

async function startLocalServer() {
  if (httpServer && serverBaseUrl) {
    return serverBaseUrl;
  }

  httpServer = http.createServer(async (req, res) => {
    try {
      const hostHeader = req.headers.host || '127.0.0.1';
      const urlObj = new URL(req.url || '/', `http://${hostHeader}`);

      const handledByAuth = await authHandler.handleHttpRequest(req, res, urlObj, {
        distDir: DIST_DIR,
      });
      if (handledByAuth) return;

      if (urlObj.pathname.startsWith('/__desktop-print/') && req.method === 'GET') {
        const token = urlObj.pathname.slice('/__desktop-print/'.length);
        const html = pendingPrintHtml.get(token);
        if (!html) {
          res.writeHead(404);
          res.end('Not found');
          return;
        }
        res.writeHead(200, {
          'Content-Type': 'text/html; charset=utf-8',
          'Cache-Control': 'no-store',
        });
        res.end(html);
        return;
      }

      if (DEV_SERVER_URL) {
        res.writeHead(404);
        res.end('Dev mode active');
        return;
      }

      if (req.method !== 'GET' && req.method !== 'HEAD') {
        res.writeHead(405);
        res.end('Method Not Allowed');
        return;
      }

      const candidatePath = getSafeDistPath(urlObj.pathname);
      if (!candidatePath) {
        res.writeHead(403);
        res.end('Forbidden');
        return;
      }

      let targetPath = candidatePath;
      let stats = fs.existsSync(targetPath) ? fs.statSync(targetPath) : null;

      if (stats && stats.isDirectory()) {
        const indexInDir = path.join(targetPath, 'index.html');
        if (fs.existsSync(indexInDir)) {
          targetPath = indexInDir;
          stats = fs.statSync(targetPath);
        } else {
          stats = null;
        }
      }

      if (!stats) {
        const ext = path.extname(urlObj.pathname);
        if (ext) {
          res.writeHead(404);
          res.end('Not Found');
          return;
        }
        const spaFallback = path.join(DIST_DIR, 'index.html');
        if (!fs.existsSync(spaFallback)) {
          res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
          res.end('Chưa build bản desktop web (thiếu thư mục dist). Hãy chạy npm run desktop:export.');
          return;
        }
        targetPath = spaFallback;
      }

      const ext = path.extname(targetPath).toLowerCase();
      const contentType = MIME_TYPES[ext] || 'application/octet-stream';
      const content = await fs.promises.readFile(targetPath);
      res.writeHead(200, {
        'Content-Type': contentType,
        'Cache-Control': ext === '.html' ? 'no-cache' : 'public, max-age=31536000',
      });
      if (req.method === 'HEAD') {
        res.end();
      } else {
        res.end(content);
      }
    } catch (err) {
      res.writeHead(500, { 'Content-Type': 'text/plain; charset=utf-8' });
      res.end(err && err.message ? err.message : 'Internal Server Error');
    }
  });

  await new Promise((resolve, reject) => {
    httpServer.once('error', reject);
    httpServer.listen(0, '127.0.0.1', () => {
      const addr = httpServer.address();
      serverBaseUrl = `http://localhost:${addr.port}`;
      resolve();
    });
  });

  return serverBaseUrl;
}

function getSqliteAdapter() {
  if (!sqliteAdapter) {
    const dbPath = path.join(app.getPath('userData'), 'feedstock_manager.db');
    sqliteAdapter = createDesktopSqliteAdapter(dbPath);
  }
  return sqliteAdapter;
}

function toBuffer(rawData) {
  if (Buffer.isBuffer(rawData)) return rawData;
  if (rawData instanceof Uint8Array) return Buffer.from(rawData.buffer, rawData.byteOffset, rawData.byteLength);
  if (rawData instanceof ArrayBuffer) return Buffer.from(rawData);
  if (Array.isArray(rawData)) return Buffer.from(rawData);
  if (typeof rawData === 'string') return Buffer.from(rawData, 'base64');
  throw new Error('Định dạng dữ liệu nhị phân không hợp lệ.');
}

async function openSavedFileOrReveal(filePath) {
  const err = await shell.openPath(filePath);
  if (err) {
    shell.showItemInFolder(filePath);
  }
}

function registerIpcHandlers() {
  ipcMain.handle('desktop:sqlite:exec', (_event, sql) => {
    return getSqliteAdapter().exec(sql);
  });

  ipcMain.handle('desktop:sqlite:run', (_event, sql, params) => {
    return getSqliteAdapter().run(sql, params);
  });

  ipcMain.handle('desktop:sqlite:getFirst', (_event, sql, params) => {
    return getSqliteAdapter().getFirst(sql, params);
  });

  ipcMain.handle('desktop:sqlite:getAll', (_event, sql, params) => {
    return getSqliteAdapter().getAll(sql, params);
  });

  ipcMain.handle('desktop:auth:google', async (_event, firebaseConfig) => {
    const baseUrl = await startLocalServer();
    return authHandler.startGoogleSignIn({
      baseUrl,
      firebaseConfig,
      shell,
    });
  });

  ipcMain.handle('desktop:export:excel', async (_event, payload) => {
    const filename =
      payload && typeof payload.suggestedFilename === 'string'
        ? payload.suggestedFilename
        : 'Bao_cao_FeedStock.xlsx';

    const saveResult = await dialog.showSaveDialog(mainWindow, {
      title: 'Lưu báo cáo Excel',
      defaultPath: path.join(app.getPath('downloads'), filename),
      filters: [{ name: 'Bảng tính Excel', extensions: ['xlsx'] }],
    });

    if (saveResult.canceled || !saveResult.filePath) {
      return { canceled: true, filePath: null };
    }

    const buffer = toBuffer(payload.data);
    await fs.promises.writeFile(saveResult.filePath, buffer);
    await openSavedFileOrReveal(saveResult.filePath);
    return { canceled: false, filePath: saveResult.filePath };
  });

  ipcMain.handle('desktop:export:pdf', async (_event, payload) => {
    const filename =
      payload && typeof payload.suggestedFilename === 'string'
        ? payload.suggestedFilename
        : 'Bao_cao_FeedStock.pdf';

    const saveResult = await dialog.showSaveDialog(mainWindow, {
      title: 'Lưu báo cáo PDF',
      defaultPath: path.join(app.getPath('downloads'), filename),
      filters: [{ name: 'Tài liệu PDF', extensions: ['pdf'] }],
    });

    if (saveResult.canceled || !saveResult.filePath) {
      return { canceled: true, filePath: null };
    }

    const baseUrl = await startLocalServer();
    const token = crypto.randomBytes(16).toString('hex');
    pendingPrintHtml.set(token, String(payload.html || ''));

    const printWindow = new BrowserWindow({
      show: false,
      width: 1200,
      height: 900,
      backgroundColor: '#ffffff',
      webPreferences: {
        sandbox: true,
        contextIsolation: true,
        nodeIntegration: false,
      },
    });

    try {
      await printWindow.loadURL(`${baseUrl}/__desktop-print/${token}`);
      const pdfBuffer = await printWindow.webContents.printToPDF({
        printBackground: true,
        landscape: Boolean(payload.landscape),
        pageSize: 'A4',
        margins: {
          top: 0.35,
          bottom: 0.35,
          left: 0.35,
          right: 0.35,
        },
      });
      await fs.promises.writeFile(saveResult.filePath, pdfBuffer);
      await openSavedFileOrReveal(saveResult.filePath);
      return { canceled: false, filePath: saveResult.filePath };
    } finally {
      pendingPrintHtml.delete(token);
      if (!printWindow.isDestroyed()) {
        printWindow.close();
      }
    }
  });
}

async function createMainWindow() {
  const baseUrl = await startLocalServer();
  const entryUrl = DEV_SERVER_URL || baseUrl;

  const { width: workWidth, height: workHeight } = screen.getPrimaryDisplay().workAreaSize;
  const initialWidth = Math.min(1280, Math.max(820, workWidth - 40));
  const initialHeight = Math.min(820, Math.max(580, workHeight - 36));

  mainWindow = new BrowserWindow({
    width: initialWidth,
    height: initialHeight,
    minWidth: Math.min(760, Math.max(640, workWidth - 20)),
    minHeight: Math.min(540, Math.max(480, workHeight - 20)),
    center: true,
    show: false,
    title: 'FeedStock Manager',
    backgroundColor: '#020617',
    icon: resolveWindowIcon(),
    autoHideMenuBar: true,
    webPreferences: {
      preload: path.join(__dirname, 'preload.cjs'),
      contextIsolation: true,
      nodeIntegration: false,
      sandbox: true,
    },
  });

  mainWindow.once('ready-to-show', () => {
    if (mainWindow && !mainWindow.isDestroyed()) {
      mainWindow.show();
    }
  });

  Menu.setApplicationMenu(null);

  mainWindow.webContents.setWindowOpenHandler(({ url }) => {
    if (url.startsWith('http://') || url.startsWith('https://')) {
      shell.openExternal(url).catch(() => {});
    }
    return { action: 'deny' };
  });

  mainWindow.webContents.on('will-navigate', (event, targetUrl) => {
    const allowedPrefix = DEV_SERVER_URL || baseUrl;
    if (!targetUrl.startsWith(allowedPrefix)) {
      event.preventDefault();
      if (targetUrl.startsWith('http://') || targetUrl.startsWith('https://')) {
        shell.openExternal(targetUrl).catch(() => {});
      }
    }
  });

  mainWindow.on('closed', () => {
    mainWindow = null;
  });

  await mainWindow.loadURL(entryUrl);
}

const gotSingleLock = app.requestSingleInstanceLock();
if (!gotSingleLock) {
  app.quit();
} else {
  app.on('second-instance', () => {
    focusMainWindow();
  });

  app.whenReady().then(async () => {
    registerIpcHandlers();
    await createMainWindow();

    app.on('activate', () => {
      if (BrowserWindow.getAllWindows().length === 0) {
        createMainWindow().catch((err) => {
          console.error('Failed to recreate window:', err);
        });
      }
    });
  });

  app.on('before-quit', () => {
    authHandler.dispose();
    if (sqliteAdapter) {
      sqliteAdapter.close();
      sqliteAdapter = null;
    }
    if (httpServer) {
      httpServer.close();
      httpServer = null;
    }
  });

  app.on('window-all-closed', () => {
    if (process.platform !== 'darwin') {
      app.quit();
    }
  });
}
