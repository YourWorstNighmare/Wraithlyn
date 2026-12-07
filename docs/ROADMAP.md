# Roadmap

This document tracks planned work. A checked item means a foundation exists in the repository; it does not claim every feature is production-ready.

## Wraithlyn evolution

- [x] Establish Wraithlyn as the user-facing product identity.
- [x] Add staff-only live service health diagnostics for the gateway, database, and process runtime.
- [ ] Build an authenticated, versioned Wraithlyn Sentinel API with guild-level authorization and audit records.
- [ ] Add richer per-guild feature configuration, moderation case audit views, and operational alerting.
- [ ] Add deployment and backup health monitoring with actionable recovery guidance.
- [ ] Add configurable spam and suspicious-link automod with dry-run, exceptions, and audit history.
- [ ] Add join-rate raid alerts and owner-configured safe response modes.
- [ ] Add staff access grants for Wraithlyn commands, separate from Discord permissions and bounded by each command's maximum authority.
- [ ] Add starboard and opt-in community event/reminder tools.
- [ ] Unify feature setup into private, staff-owned configuration panels with permission checks and test actions.

See [feature research](FEATURE_RESEARCH.md) for public product references, existing foundations, and an independent feature direction.

## Runtime foundation

- [x] ESM project targeting Node.js 24.
- [x] Environment validation and Discord client startup.
- [x] Dynamic loaders for commands, gateway events, and interactive components.
- [x] Central interaction error handling and structured logging.
- [x] CI, migration checks, and a PostgreSQL restore drill.
- [x] Docker image build and GitHub Container Registry publishing.

## Bot features

- [x] Moderation, logging, tickets, welcome, verification, and applications.
- [x] Giveaways, leveling, economy, birthdays, and server utilities.
- [x] Lavalink-backed music commands.
- [ ] Review feature permissions and complete end-to-end checks on a private Discord server.
- [ ] Improve per-guild feature configuration and audit history.

## Data and operations

- [x] PostgreSQL schema, migration tooling, and memory fallback for development.
- [x] Backup, restore, and automated restore-drill tooling.
- [ ] Define the production retention policy and off-host backup destination.
- [ ] Document and validate the chosen free hosting provider's runtime and resource limits.

## Sentinel integration

- [ ] Define the authenticated, versioned bot API contract with Wraithlyn Sentinel.
- [ ] Add read-only health and guild overview endpoints.
- [ ] Add dashboard-managed configuration only after authorization and audit requirements are in place.
