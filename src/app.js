import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import compression from 'compression';
import session from 'express-session';
import { config } from './config.js';
import { helpers } from './lib/view.js';
import { flashMiddleware } from './lib/http.js';
import { csrfProtect } from './lib/csrf.js';
import { attachUser, requireAuth, requireAdmin, requireWriteRole } from './middleware/auth.js';
import { notFound, errorHandler } from './middleware/errors.js';
import { securityHeaders } from './middleware/security.js';
import { requestIdMiddleware } from './middleware/requestId.js';
import { DbSessionStore } from './services/sessionStore.js';
import { publicRouter } from './routes/public.js';
import { authRouter } from './routes/auth.js';
import { usersRouter } from './routes/users.js';
import { reportsRouter } from './routes/reports.js';
import { campaignsRouter } from './routes/campaigns.js';
import { offersRouter } from './routes/offers.js';
import { sourcesRouter } from './routes/sources.js';
import { triggersRouter, postbackLogsRouter } from './routes/triggers.js';
import { clicklogRouter } from './routes/clicklog.js';
import { conversionsRouter } from './routes/conversions.js';
import { sitesRouter } from './routes/sites.js';
import { exportsRouter } from './routes/exports.js';
import { qaRouter } from './routes/qa.js';
import { integrationRouter } from './routes/integration.js';
import { settingsRouter } from './routes/settings.js';
import { setupRouter } from './routes/setup.js';
import { getAll as getAllSettings } from './services/settings.js';

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
const SESSION_TTL_MS = 7 * 24 * 60 * 60 * 1000;

export const NAV = [
  ['/reports', 'Reports'],
  ['/campaigns', 'Campaigns'],
  ['/offers', 'Offers'],
  ['/sources', 'Traffic sources'],
  ['/sites', 'Sites'],
  ['/conversions', 'Conversions'],
  ['/clicklog', 'Clicklog'],
  ['/triggers', 'Triggers'],
  ['/exports', 'Exports'],
  ['/integration', 'Integration'],
  ['/settings', 'Settings', 'admin'],
  ['/qa', 'QA', 'admin'],
  ['/users', 'Users', 'admin'],
];

export async function createApp({ setupRequired = false } = {}) {
  const app = express();
  app.disable('x-powered-by');
  if (config.trustProxy > 0) app.set('trust proxy', config.trustProxy);

  // Request ID + slow-request logging on every request.
  app.use(requestIdMiddleware);

  app.set('view engine', 'ejs');
  app.set('views', path.join(root, 'views'));
  app.set('query parser', 'simple');

  // Resolve brand settings: database > environment variable > default.
  const settings = await getAllSettings();
  Object.assign(app.locals, helpers, {
    nav: NAV,
    baseUrl: config.baseUrl,
    appName: settings.brandName,
    brandLogo: settings.brandLogoUrl,
    brandColor: settings.brandPrimaryColor,
    setupRequired,
  });

  // Baseline security headers on every response (incl. public tracking + error pages).
  app.use(securityHeaders);

  // Compress all responses (HTML, JSON, CSS, JS) to reduce bandwidth.
  app.use(compression({ threshold: 1024 }));

  app.use(express.static(path.join(root, 'public'), { maxAge: config.isProd ? '1h' : 0 }));
  app.use(express.urlencoded({ extended: false, limit: '256kb' }));

  // Public tracking endpoints: no session, no CSRF, must stay fast.
  app.use(publicRouter);

  // One-time setup redirect: when no admin exists, every non-public path goes to /setup.
  // Checks app.locals.setupRequired dynamically so it locks after setup completes.
  app.use((req, res, next) => {
    if (!req.app.locals.setupRequired) return next();
    const isPublic = req.path.startsWith('/se') || req.path.startsWith('/pc') || req.path.startsWith('/postback') || req.path.startsWith('/click/');
    const isStatic = req.path.startsWith('/css') || req.path.startsWith('/js') || req.path.startsWith('/favicon');
    if (req.path === '/setup' || req.path === '/health' || isPublic || isStatic) return next();
    return res.redirect('/setup');
  });

  const sessionStore = new DbSessionStore({ ttlMs: SESSION_TTL_MS });
  app.use(
    session({
      name: 'adtrakr.sid',
      secret: config.sessionSecret,
      store: sessionStore,
      resave: false,
      saveUninitialized: false,
      rolling: true,
      cookie: { httpOnly: true, sameSite: 'lax', secure: config.cookieSecure, maxAge: SESSION_TTL_MS },
    }),
  );
  app.use((req, res, next) => {
    res.locals.currentPath = req.path;
    next();
  });
  app.use(flashMiddleware);
  app.use(attachUser);
  app.use(csrfProtect);

  app.use(authRouter);
  app.use('/setup', setupRouter);

  app.use(requireAuth);
  app.use(requireWriteRole);
  app.get('/', (req, res) => res.redirect('/reports'));
  app.use('/reports', reportsRouter);
  app.use('/campaigns', campaignsRouter);
  app.use('/offers', offersRouter);
  app.use('/sources', sourcesRouter);
  app.use('/triggers', triggersRouter);
  app.use('/postback-logs', postbackLogsRouter);
  app.use('/clicklog', clicklogRouter);
  app.use('/conversions', conversionsRouter);
  app.use('/sites', sitesRouter);
  app.use('/exports', exportsRouter);
  app.use('/integration', integrationRouter);
  app.use('/qa', requireAdmin, qaRouter);
  app.use('/users', requireAdmin, usersRouter);
  app.use('/settings', requireAdmin, settingsRouter);

  app.use(notFound);
  app.use(errorHandler);
  app.locals.sessionStore = sessionStore;
  return app;
}
