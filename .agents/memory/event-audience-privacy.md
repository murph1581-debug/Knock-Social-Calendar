---
name: Event audience privacy
description: Audience wording communicates the host's selected audience without exposing exclusions or identities.
---

Describe the host's intended audience, not the complete access-control result.
“All friends” must stay “all friends” even when the host has muted some friends.
For a selected audience, show a count, not the complete audience's names.
The user subsequently approved “See mutual friends”: disclose only accepted
friends common to the viewer and host who can actually access the event.
Never expose non-mutual identities or indicate that someone is muted.
Keep attendance and downstream guest sharing separate from that count.

**Why:** The user explicitly wanted guests to distinguish a small selected audience
from all friends without exposing the host's friend list or revealing muted exclusions.
Guests seeing an attendance list should not mistake it for the visibility audience.

**How to apply:** Preserve these privacy boundaries when adding audience details,
tooltips, links, or changing how access is calculated. Mention guest-sharing permission
separately so the selected count is not presented as the total possible reach.