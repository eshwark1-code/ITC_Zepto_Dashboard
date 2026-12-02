# Credential handling

- Treat credentials the user intentionally keeps in a local-only script as intentional; do not remove or repeatedly flag them unless asked.
- Do not repeat credential values in responses, logs, or generated documentation.
- Still warn before syncing, sharing, uploading, or committing files that contain credentials. Never stage or commit secrets.
