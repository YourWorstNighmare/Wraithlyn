# Contributing to Wraithlyn

Thanks for helping improve Wraithlyn, a Horizon Forge Studios project.

## Development setup

1. Install Node.js 24.x.
2. Run `npm install`.
3. Copy `.env.example` to `.env` and configure a test Discord application.
4. Register commands with `npm run deploy`.
5. Run the bot with `npm run dev`.

## Guidelines

- Keep features modular and prefer small, focused changes.
- Put reusable business logic in `src/services/`, not directly in command handlers.
- Use clear names and include useful error handling.
- Do not add secrets, real tokens, personal data, or production server IDs.
- Use least-privilege intents and permissions.
- Add tests for configuration, utilities, and business logic where practical.
- Run `npm run check` before submitting changes.
- Document new environment variables and setup steps.

## Pull requests

Describe the problem, the approach, how you tested it, and any configuration or permission changes. Avoid bundling unrelated refactors into feature changes.
