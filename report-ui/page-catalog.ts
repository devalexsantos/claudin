// Texts the page never shows: they belong to the conversation, the terminal panel and the logs (docs/09, section 9.1).
// `vite.config.ts` leaves them out of the page's copy of the catalog, to keep the template within 250 KB;
// `dev/test/guards/generated.test.ts` checks that the page never names one of them. Matched against the key followed by `'`.
export const PAGE_DROPS = /^(summary|setup|help|done|hide|toast|log|question|command|status|anon)\.|^config\.(?!aiMonth')/;
