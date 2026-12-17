# Email verification on Web
- The original email link opens one screen and confirms via the existing token-only POST in a visible Web document. Raw GET/link fetch and prerender do not confirm. A link scanner that runs this JavaScript in a visible page can still be indistinguishable from a person.
- A successful response never grants a session. The single Sign in link is a tokenless HTTPS App Link; when the OS does not hand it to a compatible signed Android build, the server leaves it at a Web route that opens normal Web sign-in. No user-agent installed-app guess. Current iOS configuration falls back to Web.
- Refresh the current session’s verified flag only from a fresh profile response with its matching user ID and current session scope. Cross-tab success events carry no account or token data and are re-read hints only.
- Signed-device email-client routing and delivery are release QA, not covered by DOM fixtures. Deploy the web login fallback before the applicable Android claim.
