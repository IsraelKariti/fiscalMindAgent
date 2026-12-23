import { randomBytes } from 'node:crypto';

/**
 * Builds the value of {{token}}: a random code, new for every request.
 * The request writes it on the opening and the closing line of every section
 * that holds text from the client. Text inside a section cannot write a line
 * that closes it, because it cannot know the code.
 */
export function makeFenceToken(): string {
  return randomBytes(4).toString('hex');
}
