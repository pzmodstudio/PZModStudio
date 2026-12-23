# Privacy and external services

Studio stores settings, logs, local diagnostics, profiles and backups on your computer. Your Studio and game folders may be separate. A synced folder can also be copied by your sync provider. Keep backups until you decide to remove them. Closing Studio does not erase local files.

The optional web-only setting prevents new Steamworks sessions in Studio. It still allows network requests to Steam. Manage subscriptions in Steam. For in-game uploads, Studio prepares a local folder under Zomboid/Workshop. When files are excluded, it creates a separate filtered copy. Select the exact folder shown by Studio and check its contents, item ID and visibility in the game before uploading. Keep the folder that receives the published ID for future updates.

Steam receives Workshop searches, item IDs and requests for details, comments, news and server information. Public responses can be cached on this device in the country where you use it. Cache freshness limits do not guarantee deletion. Steam account operations use your Steam session. Subscriptions and uploaded content can remain on Steam after you remove Studio. Check the visibility and files before publishing. When you choose to remember a game account, the game saves it in Favorites. Never enter your Steam password in a Studio API key field.

Opening the media section of a news article requests its images from Steam's content servers. Selecting a YouTube video loads an embedded player from youtube-nocookie.com and contacts Google services. Leave the section closed to avoid those media requests. See [Google's privacy policy](https://policies.google.com/privacy).

On Windows, API keys use Credential Manager. On Linux they use a local file restricted to the current account, without the protection of a system keyring. Remove a saved Steam Web API key in Browse Mods. Revoke compromised keys with the provider. Review your game Favorites separately.

GitHub receives update checks unless you disable them in Settings. Downloads and optional integrations contact the selected services. Translation requests can send mod text to Google, MyMemory or DeepL depending on settings and service availability. MyMemory receives the text as part of a request URL. Avoid translating confidential text. Discord notifications can include server details. A connected local agent can read game information and act through the tools you grant it. Check the agent provider's policy before granting access. Review logs, file paths, account names and network addresses before sharing reports.

Each service receives connection information such as the IP address. External storage locations and retention depend on the provider. See [Steam](https://store.steampowered.com/privacy_agreement/), [GitHub](https://docs.github.com/en/site-policy/privacy-policies/github-general-privacy-statement), [Discord](https://discord.com/privacy) and [DeepL](https://www.deepl.com/privacy).

Steam data is supplied as available, without warranties of accuracy, availability, merchantability, fitness or non-infringement. To the extent permitted by law, Valve and its suppliers disclaim liability for losses resulting from use or inability to use that data. Studio is independent and is not endorsed by Valve or The Indie Stone. See the [Steam Web API terms](https://steamcommunity.com/dev/apiterms).

For privacy questions, use the project issue tracker without posting personal information. Include only the version and the feature concerned.
