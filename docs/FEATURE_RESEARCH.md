# Wraithlyn feature research

This is a product-planning summary of public materials reviewed on 2026-12-07. It records general capabilities and interaction patterns as inspiration for independent Wraithlyn implementations. It does not copy source code, branding, text, or proprietary assets.

## greed.best

The public documentation and product pages describe a broad server bot with moderation, configurable anti-nuke and anti-raid defenses, automod, ticket workflows, logging, leveling, temporary voice rooms, welcome and verification tools, reaction roles, counters, starboard, confession submissions, reminders, embed building, music, and community features. Its configuration experience uses feature-specific cards, setup helpers, test actions, and controls scoped to the staff member who opened the panel. The docs also describe command-level permission grants and a dashboard.

Wraithlyn already has foundations for moderation, logging, tickets, leveling, temporary voice rooms, welcome, verification, reaction roles, counters, music, giveaways, and utilities. Useful independent gaps to prioritize are:

1. **Safety automation:** configurable spam/link filters, join-rate alerts, raid response modes, and privileged-action safeguards. Keep actions scoped to the guild, auditable, and conservative by default.
2. **Configuration UX:** a consistent feature catalogue, private staff-owned setting panels, setup checks, preview/test buttons, and explicit per-feature permission requirements.
3. **Community engagement:** starboard, reminders, bump reminders, anonymous moderated submissions, and richer level/role rewards.
4. **Operational visibility:** searchable moderation/audit history, event logging coverage, data export and retention controls, and health alerts.

The public greed support server is linked from its documentation at [discord.gg/greed](https://discord.gg/greed). Public Discord server listings identify it as greed's official support server. Discord membership/channel contents were not independently accessible in this research session, so this plan relies on the public docs and listing rather than private or member-only discussions.

## Evade

Search results for “Evade” primarily identify the Roblox game and its official Discord server, not a Discord moderation bot with public feature documentation. The official server listing describes game updates, community discussion, user-hosted activities, and detailed update information. It does not establish which “Evade” bot the request refers to, so no bot feature claims are attributed to it here.

Potentially relevant community patterns, treated as general design ideas rather than Evade-specific features: opt-in event announcements, activity signups, update feeds, role self-selection, and clear onboarding. Wraithlyn can build these in its own visual and interaction language.

## Source and licensing note

Feature concepts and high-level workflows are useful product references, but changing names or removing logos does not automatically clear copyright or trademark concerns. Wraithlyn should use independently written code, copy, UI details, and artwork; avoid confusingly similar names or marks; and review any specific material before reproducing it. This note is product research, not a legal opinion.

## Sources

- [greed Getting Started](https://greed.best/docs/getting-started)
- [greed Configure](https://greed.best/docs/configuration/configure)
- [greed Permissions](https://greed.best/docs/resources/permissions)
- [greed product overview](https://greed.best/)
- [greed official support server invite](https://discord.gg/greed)
- [Discord listing for the Evade game server](https://discord.com/servers/evade-796246474589470761)
