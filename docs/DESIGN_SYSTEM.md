# BrennaAI interface system

Use frontend/design-tokens.css as the shared theme layer. Keep the institution-style palette and pair each status color with a written state. Use one restrained accent and readable tables. On mobile put product switching before content, allow tables to scroll within their regions, and keep actions reachable without horizontal page scroll.

| Surface | Default content | Required distinct states |
|---|---|---|
| App home | Authorized product summaries and links | no subscriptions, partially entitled, unavailable |
| Market | Replay Lab, Research, War Room, Paper Broker | data age, limited coverage, paused, empty |
| Treasury | Overview, Payments, Policy, Exposure, Evidence | frozen, approval required, unverified, reconciled |
| Business OS | Find My Problems, Solve My Problems, Improve My Business | suppressed, stale, permission denied, rollback |
| Proof drawer | Outcome, evidence method, timestamps, actor and recovery link | acknowledged, verified, failed, reconciliation required |

Use descriptive landmarks, a skip link, keyboard-visible focus and meaningful status text. Use title and data age near consequential figures. Keep loading, empty, denied and failed responses distinct. Test at 390, 768 and 1440 CSS pixels in both themes. Keep the sidebar and product switcher on one shared layout. Disabled product cards may explain how to subscribe. Build the command palette only against authorized routes and content.
