---
name: App-store demo/review account
description: Demo account details for Apple/Google Play app reviewers and where its password lives
---

# App-store demo/review account

- Email: `knockcalendardemo@gmail.com`
- In-app username: `knock-demo`
- Password: NEVER stored in files. It lives in Replit Secrets as `DEMO_ACCOUNT_PASSWORD`
  (and with the user / their Google account). Do not write it into code, memory, or chat.

**How reviewers log in:** the app has no OTP bypass — reviewers use "Sign in with Google"
with the Gmail credentials provided in review notes. Apple approved the app this way
(app is live on the App Store as of mid-2026); the same credentials are being reused for
Google Play review.

**Demo data:** admin endpoints seed/remove this account's demo world (fake friends like
alice-johnson, bob-chen, etc.). Seeding is restricted to the owner and the demo account.

**Risk to remember:** Google may throw "Verify it's you" challenges on unfamiliar-device
sign-ins, which can fail a review. Mitigations discussed: fixed-OTP bypass for this one
email, or relaxing the Gmail account's 2FA.
