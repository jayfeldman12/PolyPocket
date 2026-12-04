# PolyPocket Privacy Policy

_Effective December 4, 2026_

PolyPocket is a free, open-source app for keeping track of the people in your life, made by Lex Fuller. This policy explains what happens to the information you put into it.

## Summary

- PolyPocket has no accounts and no servers, and the app makes no network requests.
- There are no ads, analytics, crash reporting or tracking of any kind.
- I (the developer) never receive any of the information you enter.
- Information leaves your phone only when you send it somewhere yourself: by exporting a backup, sharing profiles, or tapping a phone number, address or link.

## Information PolyPocket collects

None. Everything you enter, including people, names, pronouns, birthdays, addresses, food preferences, notes, photos, connections, labels and settings, is stored only on your device. It is never sent to me or anyone else, never sold, and never used for advertising.

## How your information is stored

- The database is encrypted with SQLCipher (256-bit AES). Its key is generated on your phone and kept in the iOS Keychain or Android Keystore, set so that it never leaves the device or syncs to other devices.
- Photos are saved as files in the app’s private storage, protected by your phone’s built-in encryption. When you add a photo, PolyPocket re-saves it without location or other metadata.
- PolyPocket’s data is left out of iCloud and Android device backups.
- Uninstalling PolyPocket, or using Settings → Delete all data, permanently deletes everything. I can’t recover it for you, because I never have a copy. Export a backup if you want to keep your data.

## Permissions

PolyPocket asks for a permission only when you first use the feature that needs it. Everything else works without it.

- Photos: to choose pictures of people. PolyPocket only receives the photos you pick.
- Camera: to take a picture of someone.
- Calendars: to show events from the calendars you connect to people. Events are read when you view them and are never copied into PolyPocket’s database or backups. On Android, if you choose “Turn on syncing” for a calendar, PolyPocket asks for calendar write access and uses it only to switch on syncing for that calendar. It never creates, changes or deletes events.
- Notifications: for birthday and date reminders, which are scheduled on your phone with no push server. You can hide names in reminders (Settings → Reminders) so nothing private shows on your lock screen.

## When information leaves your phone

Only when you do it yourself:

- Backups: an exported backup is encrypted (AES-256-GCM) with a passphrase you choose, and you decide where it goes, such as Files, a cloud drive or email. Once it’s there, that service’s privacy policy applies. Nobody, including me, can open a backup without its passphrase or recover a forgotten one.
- Sharing profiles: you choose which people and which details to share. Share files and QR codes are not encrypted, because they’re meant to be read by the person you send them to, so anyone who receives the file or scans the code can read it. Labels, notes, other photos, connections and calendars are never included.
- Actions: tapping a phone number, email address, street address or link hands it to another app (Phone, Mail, Maps or your browser), and that app’s privacy policy applies.

## Apple, Google and app stores

Apple and Google run the app stores and operating systems PolyPocket runs on, and they may collect information under their own privacy policies, such as download counts. If you’ve chosen to share diagnostics with app developers, they may also send me technical crash reports. These don’t contain the information you’ve entered into PolyPocket.

## Children

PolyPocket collects no information from anyone, including children.

## Open source

PolyPocket’s source code is public under the MIT License at https://github.com/jayfeldman12/PolyPocket, so anyone can check that it works as described here.

## Changes to this policy

If this policy changes, the new version will be posted here with a new effective date and will ship in the next app update. Every past version is visible in the repository’s history.

## Contact

For questions about this policy or PolyPocket, open an issue at https://github.com/jayfeldman12/PolyPocket/issues. Issues are public, so please don’t include personal information.
