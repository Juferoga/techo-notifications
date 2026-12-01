import { createApplication } from './application.js';
import { loadConfig } from './config.js';

const application = createApplication(loadConfig(process.env));
application.start();

for (const signal of ['SIGTERM', 'SIGINT']) {
  process.once(signal, async () => {
    await application.stop();
    process.exit(0);
  });
}
