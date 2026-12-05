import cluster from 'node:cluster';
import { cpus } from 'node:os';
import process from 'node:process';
import { fileURLToPath } from 'node:url';

try {
  process.loadEnvFile('.env');
} catch {
  // no .env file: rely on real environment variables (Elastic Beanstalk sets them)
}

const { logger } = await import('./src/lib/logger.js');

const numWorkers = Number(process.env.CLUSTER_WORKERS) || 1;

// Parse install flags: --admin-email and --admin-password
const cliArgs = {};
const rawArgs = process.argv.slice(2);
for (let i = 0; i < rawArgs.length; i++) {
  if (rawArgs[i] === '--admin-email' && rawArgs[i + 1]) cliArgs.adminEmail = rawArgs[++i];
  else if (rawArgs[i] === '--admin-password' && rawArgs[i + 1]) cliArgs.adminPassword = rawArgs[++i];
}

if (cluster.isPrimary && numWorkers > 1) {
  // Master process: fork workers, replace dead ones.
  logger.info({ msg: 'clustering master', workers: numWorkers });

  for (let i = 0; i < numWorkers; i++) cluster.fork();

  cluster.on('exit', (worker, code, signal) => {
    logger.warn({ msg: 'worker died', worker: worker.id, code, signal });
    cluster.fork(); // replace immediately
  });

  // Graceful shutdown: tell all workers to stop, then exit.
  const workers = Object.values(cluster.workers);
  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ msg: 'master shutting down', signal });
    await Promise.all(workers.map((w) => new Promise((r) => w.process.once('exit', r).kill(signal))));
    process.exit(0);
  }
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
} else {
  // Worker process: run the app.
  const { config, assertProductionConfig } = await import('./src/config.js');
  assertProductionConfig();

  const { getDb } = await import('./src/db/index.js');
  const { seedAdmin } = await import('./src/services/seed.js');
  const { createApp } = await import('./src/app.js');
  const { getBus, closeBus } = await import('./src/bus/index.js');
  const { applyEvents } = await import('./src/services/ingest.js');
  const { startPendingLoop, stopPendingLoop } = await import('./src/services/conversions.js');
  const { markInterrupted } = await import('./src/services/qa.js');

  const db = getDb();
  const seedResult = await seedAdmin(cliArgs.adminEmail, cliArgs.adminPassword);
  const setupRequired = seedResult === 'needed';
  await markInterrupted();
  const app = await createApp({ setupRequired });

  // BUS_DRIVER=direct: this process buffers and writes events itself.
  // BUS_DRIVER=kafka: the web process only produces; worker.js consumes (unless CONSUME_IN_WEB=1).
  const bus = getBus();
  if (config.consumeInWeb) {
    await bus.startConsumer(applyEvents);
    startPendingLoop();
  }

  const server = app.listen(config.port, () => {
    const clusterId = cluster.isPrimary ? 'primary' : `worker-${cluster.worker.id}`;
    logger.info({ msg: 'listening', cluster: clusterId, port: config.port, baseUrl: config.baseUrl, dataDir: config.dataDir, driver: config.dbDriver, bus: config.busDriver, consume: config.consumeInWeb });
  });

  // A bug in background work (QA runs, trigger calls) must not take the tracker down.
  process.on('unhandledRejection', (err) => logger.error({ msg: 'unhandled rejection', err: String((err && err.stack) || err).slice(0, 2000) }));

  let shuttingDown = false;
  async function shutdown(signal) {
    if (shuttingDown) return;
    shuttingDown = true;
    logger.info({ msg: 'worker shutting down', signal });
    const timer = setTimeout(() => process.exit(1), 8000);
    await new Promise((r) => server.close(r));
    stopPendingLoop();
    await closeBus();
    app.locals.sessionStore?.close();
    await db.close();
    clearTimeout(timer);
    process.exit(0);
  }
  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}
