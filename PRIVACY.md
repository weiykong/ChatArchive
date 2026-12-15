# Privacy Policy

**Last updated: December 3, 2026**

ChatArchive is a browser extension that exports conversations from AI chat platforms into local files. This policy describes what data the extension accesses and how it is handled.

## Data collection

ChatArchive does not collect personal data and does not send conversation content to a ChatArchive server or any other third party. Export files are created in your browser.

## What the extension accesses

- **Page content** — The extension reads the conversation on the active AI chat tab when you start an export. That text is turned into a file on your device or copied to your clipboard.
- **Site APIs** — On Claude and DeepSeek, the adapter may request the open conversation from that site using the session already stored in the page. The request goes to the site you are using, not to ChatArchive.
- **Active tab URL** — The URL of the active tab is read to choose an adapter. It is not recorded or transmitted. The extension does not request permission to read the URL of every open tab.
- **Local browser storage** — Export preferences (format, filename template, message limit, scroll speed) and a short-lived PDF print job are saved with the Chrome `storage` API. This data stays on your device.

## What the extension does not do

- No analytics, advertising, or accounts.
- No conversation content is sent to a ChatArchive server or any unrelated third party.
- The extension does not access tabs other than the one you are viewing when you export, copy, or use a shortcut.

## Remote code

ChatArchive does not load or execute any remote code. All extension logic is bundled locally.

## Contact

If you have questions about this policy, open an issue at [github.com/weiyuankong/ChatArchive](https://github.com/weiyuankong/ChatArchive/issues).
