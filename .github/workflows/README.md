# GitHub Actions

[Deploy Chrondle](deploy.yml) runs after a merge to master. It uses GitHub-hosted
Linux and the master-only Production environment. See the [release guide](../../docs/native-release.md)
for access, verification, rollback and the first release.

Other workflows run independently.

- [Isolated backend preview](backend-preview.yml) handles preview and recovery drill targets.
- [Daily illustration coverage](daily-art.yml) checks scheduled artwork every 15 minutes.
- [Webhook health](webhook-health-check.yml) checks the Stripe delivery URL every six hours.
- [Stripe audit](stripe-audit.yml) runs a read-only audit on request.
- [Dependency updates](dependency-updates.yml) checks dependency maintenance.
- [Claude Code](claude.yml) responds to explicit mentions.
