import { LogContext } from './types';

export class Logger {
  private context: LogContext;

  constructor(context: LogContext) {
    this.context = context;
  }

  private formatMessage(level: string, message: string, meta?: any): string {
    const timestamp = new Date().toISOString();
    const contextStr = JSON.stringify({
      ...this.context,
      ...meta,
    });
    return `[${timestamp}] [${level}] [${this.context.service}] ${message} ${contextStr}`;
  }

  info(message: string, meta?: any): void {
    console.log(this.formatMessage('INFO', message, meta));
  }

  error(message: string, meta?: any): void {
    console.error(this.formatMessage('ERROR', message, meta));
  }

  warn(message: string, meta?: any): void {
    console.warn(this.formatMessage('WARN', message, meta));
  }

  debug(message: string, meta?: any): void {
    console.debug(this.formatMessage('DEBUG', message, meta));
  }

  child(additionalContext: Record<string, any>): Logger {
    return new Logger({
      ...this.context,
      ...additionalContext,
    });
  }
}

export function createLogger(service: string, correlationId: string): Logger {
  return new Logger({ service, correlationId });
}
