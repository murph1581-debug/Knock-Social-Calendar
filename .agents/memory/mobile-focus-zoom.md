---
name: iPhone text-field focus zoom
description: Preserve mobile input sizing to avoid persistent zoom in event dialogs.
---

Keep editable text at least 16px on phones, including per-field overrides; smaller desktop styling can use responsive classes.

**Why:** The user reported event and itinerary windows becoming enlarged and requiring pinch-to-resize after commenting. The affected fields overrode mobile-safe defaults with 14px text, a trigger for iPhone focus zoom. Desktop browser verification cannot conclusively reproduce native iPhone focus zoom.

**How to apply:** Check computed mobile font sizes when styling input and textarea fields. Do not disable user zoom or reset viewport scale to hide this issue; preserve pinch-to-zoom for accessibility.