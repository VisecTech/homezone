# HomeZone branding of Mealie's emails (22 Dec 2026)

Mealie's invite / password-reset / test emails carry Mealie's banner, its GitHub/Discord/Docs links and
"Mealie" in the subject and text. These files replace them, mounted read-only over Mealie's own copies
in `/opt/homezone/docker-compose.yml` (service `mealie`, container `homezone`, `volumes:`):

    - /opt/homezone/branding/email/email-default.html:/opt/mealie/lib/python3.14/site-packages/mealie/services/email/templates/default.html:ro
    - /opt/homezone/branding/email/messages-en-US.json:/opt/mealie/lib/python3.14/site-packages/mealie/lang/messages/en-US.json:ro
    - /opt/homezone/branding/email/messages-en-GB.json:/opt/mealie/lib/python3.14/site-packages/mealie/lang/messages/en-GB.json:ro

The banner is served from `/opt/homezone/branding/icons/homezone-email-banner.png` (public `/icons/`).

They are edited copies of Mealie **v3.33.0**'s files (only "Mealie" -> "HomeZone" in message text, the
banner URL, and the footer links removed; every message key unchanged). A different Mealie version may
change these files: `homezone-pwa-check.sh` alerts when the running image is no longer the one these were
made from. To upgrade Mealie: remove the three mounts, upgrade, re-make the copies from the new version.
