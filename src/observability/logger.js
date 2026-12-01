export function createLogger(write = (line) => process.stdout.write(line)) {
  const log = (level, message, fields = {}) => {
    const entry = {
      timestamp: new Date().toISOString(),
      level,
      service: 'notifications',
      message,
      ...fields,
    };
    write(`${JSON.stringify(entry)}\n`);
  };
  return {
    info: (message, fields) => log('INFO', message, fields),
    warn: (message, fields) => log('WARN', message, fields),
    error: (message, fields) => log('ERROR', message, fields),
  };
}
