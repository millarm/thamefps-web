// Anonymous counts of visits and rides, sent to PostHog. No cookies, and nothing about a visitor is kept in the browser.
// The README's "Measure visits and rides" section explains the events and the PostHog setting that this needs.
const settings = {
  key: 'phc_AN8FXiqsyNq9QhBB6YqKRkP2RNatt4xG7YxvFsipG5RS',  // The PostHog project key (phc_...). It is public by design. Empty switches everything here off.
  host: 'https://eu.i.posthog.com',     // The EU region. The US one is https://us.i.posthog.com.
  sites: ['millarm.github.io'],         // Copies of the site anywhere else, such as on localhost, are not counted.
};
const EVERY = 60, REFUSED = 'thame-uncounted';

/// Metres ridden on each road since the last report.
export class Roadbook {
  constructor() { this.roads = new Map(); this.last = null; }
  /// `travelled` is the bike's running total, which jumps across the map do not add to.
  add(travelled, road) {
    const d = travelled - (this.last ?? travelled); this.last = travelled;
    if (d > 0) this.roads.set(road, (this.roads.get(road) ?? 0) + d);
  }
  /// Whole metres by road. Roads with less than `least` wait for the next report.
  take(least) {
    const out = [];
    for (const [road, d] of this.roads) { const metres = Math.floor(d); if (metres < least) continue; out.push({ road, metres }); this.roads.set(road, d - metres); }
    return out;
  }
}

const refused = () => { try { return localStorage.getItem(REFUSED) === '1'; } catch { return false; } };
const none = { event() {}, ride() {} };

/// Start counting this visit, or return a stand-in that does nothing.
export function measure({ key, host, sites } = settings) {
  if (!key || !sites.includes(location.hostname) || location.hash === '#still') return none;
  const note = document.getElementById('counted'), button = document.getElementById('uncount'), book = new Roadbook();
  let posthog = null, waiting = [], off = refused(), at = 0;
  const label = () => { note.firstChild.textContent = off ? 'Your visits are not counted. ' : 'Visits and distance ridden are counted anonymously, without cookies. '; button.textContent = off ? 'Count my visits' : 'Do not count mine'; };
  button.addEventListener('click', () => {
    off = !off; try { off ? localStorage.setItem(REFUSED, '1') : localStorage.removeItem(REFUSED); } catch { /* Storage is blocked: the choice lasts until the page closes. */ }
    label(); if (!off) load();
  });
  label(); note.hidden = false;

  const send = (name, properties, leaving) => {
    if (off) return;
    if (posthog) posthog.capture(name, properties, leaving ? { send_instantly: true, transport: 'sendBeacon' } : undefined); else waiting?.push([name, properties]);
  };
  const report = leaving => { for (const r of book.take(leaving ? 1 : 10)) send('road ridden', r, leaving); };
  // A refusal, a blocker or a lost connection must never disturb the ride.
  let loading = false;
  async function load() {
    if (loading) return; loading = true;
    try {
      const { posthog: sdk } = await import('../lib/posthog.min.js');
      sdk.init(key, {
        api_host: host, cookieless_mode: 'always', person_profiles: 'never', respect_dnt: true,
        capture_pageview: true, capture_pageleave: true, before_send: e => off ? null : e,
        autocapture: false, rageclick: false, capture_dead_clicks: false, capture_heatmaps: false, capture_performance: false, capture_exceptions: false,
        disable_session_recording: true, disable_surveys: true, disable_external_dependency_loading: true, advanced_disable_flags: true,
      });
      posthog = sdk; for (const [name, properties] of waiting) send(name, properties);
    } catch (e) { console.warn('Visits are not being counted.', e); }
    waiting = null;
  }
  if (!off) load();
  addEventListener('visibilitychange', () => { if (document.hidden) report(true); });
  addEventListener('pagehide', () => report(true));
  return {
    event: (name, properties) => send(name, properties),
    /// Call a few times a second while riding.
    ride(travelled, road) { book.add(travelled, road ?? 'Away from named roads'); const now = performance.now() / 1000; at ||= now; if (now - at > EVERY) { at = now; report(false); } },
  };
}
