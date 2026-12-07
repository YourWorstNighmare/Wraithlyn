# Security Policy

Wraithlyn is maintained under Horizon Forge Studios.

## Reporting a vulnerability

Please do not publish exploitable details, credentials, or personal data in a public issue. Contact the project maintainer privately through the contact method listed on the GitHub profile, and include the affected component, impact, and reproduction steps where safe.

## Security expectations

- Never commit Discord tokens, OAuth secrets, database credentials, or production environment files.
- Rotate a token immediately if it may have been exposed.
- Request only the Discord intents and permissions required for enabled features.
- Validate and authorize every moderation action server-side.
- Treat interaction input, external API responses, and database records as untrusted.
- Avoid logging message contents, credentials, or unnecessary personal information.
- Keep dependencies updated and review security advisories.
