// GERADO por dev/scripts/gen-prices.ts a partir de dev/data/prices.json. Não edite à mão.
import type { PriceTable } from './types';

export const PRICES: PriceTable = {
  verifiedAt: "2026-12-13",
  models: [
    {"name":"Claude Fable 5.2","match":"^claude-fable-5-2(?!\\d)","tier":"strongest","input":8,"output":40,"cacheWrite5m":10,"cacheWrite1h":16,"cacheRead":0.2,"fast":{"input":16,"output":80}},
    {"name":"Claude Mythos 5.2","match":"^claude-mythos-5-2(?!\\d)","tier":"strongest","input":8,"output":40,"cacheWrite5m":10,"cacheWrite1h":16,"cacheRead":0.2,"fast":{"input":16,"output":80}},
    {"name":"Claude Opus 5.5","match":"^claude-opus-5-5(?!\\d)","tier":"strongest","input":4,"output":20,"cacheWrite5m":5,"cacheWrite1h":8,"cacheRead":0.2,"fast":{"input":8,"output":40}},
    {"name":"Claude Sonnet 5.5","match":"^claude-sonnet-5-5(?!\\d)","tier":"balanced","input":2,"output":10,"cacheWrite5m":2.5,"cacheWrite1h":4,"cacheRead":0.1},
    {"name":"Claude Haiku 5.5","match":"^claude-haiku-5-5(?!\\d)","tier":"fastest","input":0.1,"output":0.5,"cacheWrite5m":0.125,"cacheWrite1h":0.2,"cacheRead":0.01,"longContext":{"aboveContextTokens":100000,"input":0.5,"output":2.5,"cacheWrite5m":0.625,"cacheWrite1h":1,"cacheRead":0.05}},
    {"name":"Claude Fable 5.1","match":"^claude-fable-5-1(?!\\d)","tier":"strongest","input":10,"output":50,"cacheWrite5m":12.5,"cacheWrite1h":20,"cacheRead":0.25},
    {"name":"Claude Mythos 5.1","match":"^claude-mythos-5-1(?!\\d)","tier":"strongest","input":10,"output":50,"cacheWrite5m":12.5,"cacheWrite1h":20,"cacheRead":0.25},
    {"name":"Claude Fable 5","match":"^claude-fable-5(-\\d{8})?$","tier":"strongest","input":10,"output":50,"cacheWrite5m":12.5,"cacheWrite1h":20,"cacheRead":1},
    {"name":"Claude Mythos 5","match":"^claude-mythos-5(-\\d{8})?$","tier":"strongest","input":10,"output":50,"cacheWrite5m":12.5,"cacheWrite1h":20,"cacheRead":1},
    {"name":"Claude Opus 5","match":"^claude-opus-5(-\\d{8})?$","tier":"strongest","input":5,"output":25,"cacheWrite5m":6.25,"cacheWrite1h":10,"cacheRead":0.5,"fast":{"input":10,"output":50}},
    {"name":"Claude Opus 4.8","match":"^claude-opus-4-8(?!\\d)","tier":"strongest","input":5,"output":25,"cacheWrite5m":6.25,"cacheWrite1h":10,"cacheRead":0.5},
    {"name":"Claude Opus 4.7","match":"^claude-opus-4-7(?!\\d)","tier":"strongest","input":5,"output":25,"cacheWrite5m":6.25,"cacheWrite1h":10,"cacheRead":0.5},
    {"name":"Claude Opus 4.6","match":"^claude-opus-4-6(?!\\d)","tier":"strongest","input":5,"output":25,"cacheWrite5m":6.25,"cacheWrite1h":10,"cacheRead":0.5},
    {"name":"Claude Opus 4.5","match":"^claude-opus-4-5(?!\\d)","tier":"strongest","input":5,"output":25,"cacheWrite5m":6.25,"cacheWrite1h":10,"cacheRead":0.5},
    {"name":"Claude Opus 4.1","match":"^claude-opus-4-1(?!\\d)","tier":"strongest","input":15,"output":75,"cacheWrite5m":18.75,"cacheWrite1h":30,"cacheRead":1.5},
    {"name":"Claude Opus 4","match":"^claude-opus-4(-\\d{8})?$","tier":"strongest","input":15,"output":75,"cacheWrite5m":18.75,"cacheWrite1h":30,"cacheRead":1.5},
    {"name":"Claude Sonnet 5","match":"^claude-sonnet-5(-\\d{8})?$","tier":"balanced","input":2,"output":10,"cacheWrite5m":2.5,"cacheWrite1h":4,"cacheRead":0.2},
    {"name":"Claude Sonnet 4.6","match":"^claude-sonnet-4-6(?!\\d)","tier":"balanced","input":3,"output":15,"cacheWrite5m":3.75,"cacheWrite1h":6,"cacheRead":0.3},
    {"name":"Claude Sonnet 4.5","match":"^claude-sonnet-4-5(?!\\d)","tier":"balanced","input":3,"output":15,"cacheWrite5m":3.75,"cacheWrite1h":6,"cacheRead":0.3},
    {"name":"Claude Sonnet 4","match":"^claude-sonnet-4(-\\d{8})?$","tier":"balanced","input":3,"output":15,"cacheWrite5m":3.75,"cacheWrite1h":6,"cacheRead":0.3},
    {"name":"Claude Haiku 4.5","match":"^claude-haiku-4-5(?!\\d)","tier":"fastest","input":1,"output":5,"cacheWrite5m":1.25,"cacheWrite1h":2,"cacheRead":0.1},
  ],
};
