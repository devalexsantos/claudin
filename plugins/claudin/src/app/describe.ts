// Command description in the saved language; before the first choice, in English (docs/14, section 3.1).
import type { Host } from '../host/types';
import { resolvePaths } from '../io/paths';
import { loadSettings } from '../io/settings-file';
import { messagesFor } from '../report/messages/index';

export async function commandDescription($: Host): Promise<string> {
  try {
    const s = await loadSettings($, await resolvePaths($));
    return messagesFor(s.language ?? 'en')['command.description'];
  } catch {
    return messagesFor('en')['command.description'];
  }
}
