// Every text a person reads, in English. Same keys as pt-BR.ts (docs/14); the writing rules of
// docs/05, section 1, hold here too: no "token", "cache", "commit"... on screen.
// Commands are always in English, in both catalogs.
import type { MessageId } from './pt-BR';

export const EN: Record<MessageId, string> = {
  'command.description': 'Report on your work with Claude: spending, pace and safety',

  'summary.header': '{from} to {to} · all projects on this computer',
  'summary.headerProject': 'Project {name} · {from} to {to}',
  'summary.notProject': 'This folder is not a project. Open Claude inside the project folder and run /claudin again, or run /claudin global to see all projects together.',
  'summary.projectEmpty': 'I found no conversations with Claude in this project in the last 30 days. Run /claudin global to see all projects together.',
  'summary.period': 'Last {days} days: {calls} requests to the AI · equivalent cost {cost}',
  'summary.periodNoCost': 'Last {days} days: {calls} requests to the AI · cost not calculated',
  'summary.custom': '{from} to {to}: {calls} requests to the AI · equivalent cost {cost}',
  'summary.customNoCost': '{from} to {to}: {calls} requests to the AI · cost not calculated',
  'summary.provisional': 'Early report: scores and actions come in the next versions.',
  'summary.opened': 'The report opened in your browser.',
  'summary.ifNotOpened': 'If it did not open: {path}',
  'summary.path': 'Report: {path}',
  'summary.empty': 'I found no Claude Code conversations on this computer. Use Claude for a few days and run /claudin again.',
  'summary.firstRead': 'Reading your history for the first time. This takes one to three minutes. The report opens by itself when it is done.',
  'summary.reading': 'Still reading: {pct}%. The report opens by itself when it is done.',
  'summary.partial': 'I read {pct}% of the history. Run the command again to continue.',
  'summary.error': 'ClaudIn ran into an error and stopped. Nothing was changed on your computer. Code: CL-{n}.',
  'summary.notYet': 'This command comes in a future version of ClaudIn.',
  'summary.badPeriod': 'I did not understand the dates. Use: /claudin period YYYY-MM-DD YYYY-MM-DD',

  'help.text':
    'ClaudIn commands:\n' +
    '/claudin · report for this project, last 7 and 30 days\n' +
    '/claudin global · report for all projects together\n' +
    '/claudin project · only this project, even if the default is all projects\n' +
    '/claudin period YYYY-MM-DD YYYY-MM-DD · adds a period you choose (also works after global)\n' +
    '/claudin config · language and other settings\n' +
    '/claudin help · shows this list',

  'setup.reply': 'Choose the ClaudIn language in the panel (arrows and Enter). The report comes right after.',
  'setup.title': 'ClaudIn · language',
  'setup.question': 'Which language should ClaudIn use with you?',
  'setup.hint': 'Use the arrows and press Enter. Commands stay in English. You can change it later with /claudin config.',
  'setup.paneFailed': 'I could not open the language panel. I went on in {language}; to change it, run /claudin config.',

  'config.reply': 'ClaudIn settings opened in the panel.',
  'config.title': 'ClaudIn · settings',
  'config.intro': 'Pick a setting with the arrows and press Enter.',
  'config.language': 'Language: {value}',
  'config.openReport': 'Open the page by itself: {value}',
  'config.defaultScope': 'What /claudin shows: {value}',
  'config.defaultPeriod': 'Period the page opens on: {value}',
  'config.close': 'Close',
  'config.back': 'Back',
  'config.yes': 'yes',
  'config.no': 'no, just show where the file is',
  'config.scopeProject': 'this project',
  'config.scopeGlobal': 'all projects',
  'config.period7': 'last 7 days',
  'config.period30': 'last 30 days',
  'config.saved': 'ClaudIn: setting saved.',
  'config.current': 'ClaudIn settings: language {language} · open the page by itself: {open} · /claudin shows: {scope} · the page opens on: {period}.',
  'config.nonInteractive': 'To change them, run /claudin config in a regular Claude conversation.',
  'config.paneFailed': 'I could not open the settings panel.',

  'status.reading': 'ClaudIn: reading the history, {pct}%',
  'toast.done': 'ClaudIn: the report is ready.',
  'log.done': 'The ClaudIn report is ready: {path}',

  'debug.title': 'ClaudIn · early report',
  'debug.scopeProject': 'Project {name}',
  'debug.scopeGlobal': 'All projects',
  'debug.intro': 'Early page with the measured numbers. The real report comes in a future version.',
  'debug.period.7d': 'Last 7 days',
  'debug.period.30d': 'Last 30 days',
  'debug.period.custom': 'Chosen period',
  'debug.window': '{from} to {to} ({days} days, {active} with use)',
  'debug.calls': 'Requests to the AI',
  'debug.sessions': 'Conversations',
  'debug.cost': 'Equivalent cost (list price, not your bill)',
  'debug.costUnknown': 'not calculated',
  'debug.volume': 'Amount of text read and written by the AI',
  'debug.volume.read': 'Rereading what the AI had already stored',
  'debug.volume.write': 'What the AI stored to reread',
  'debug.volume.output': 'What the AI wrote',
  'debug.volume.input': 'New text sent',
  'debug.helpers': 'Share done by helper agents',
  'debug.long150': 'Amount in very long conversations (above 150 thousand)',
  'debug.long200': 'Amount in very long conversations (above 200 thousand)',
  'debug.byDay': 'By day',
  'debug.byModel': 'By model',
  'debug.day': 'Day',
  'debug.model': 'Model',
  'debug.diagnostics': 'Reading',
  'debug.filesRead': 'Files read now',
  'debug.filesFromCache': 'Files already read before',
  'debug.invalidLines': 'Lines that could not be read',
  'debug.unpriced': 'Model requests with no price in the table',
  'debug.millions': '{n} M',
  'debug.pricesAt': 'Prices checked on {date}.',
  'debug.incomplete': 'Reading is not finished yet: these numbers will change.',
};
