import { Queue } from 'bullmq';
import { bullOpts } from './connection.js';

export const SEND_MESSAGE_QUEUE_NAME = 'send_email';

export const sendMessageQueue = new Queue<{ clientId: string; messageId: string }>(SEND_MESSAGE_QUEUE_NAME, {
  ...bullOpts,
});
