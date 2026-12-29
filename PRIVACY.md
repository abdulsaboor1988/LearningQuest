# What stays on the device

Wondertrail is an offline game. Play as a guest without entering a name or exact age. Guest sessions use an age group to choose an appropriate layout. Guest progress ends on exit or reload. The game includes no sign-in, advertising, in-app purchases, analytics service or external web links.

## Saved profiles

If you want to save, choose a nickname. Avoid real names. The game uses age in years to choose a starting trail. A device can keep up to six players, with their preferences, completed games, scores, review queue, favourite activities, vocabulary and drawings. Personal bests count problems solved correctly on the first try.

- Local storage holds the current household and its profiles. Each profile keeps up to six pictures and the latest 1,000 round details.
- A local IndexedDB database maintains a copy of learning results, achievements and arcade bests for quick reporting. Names, artwork and voice recordings are excluded from this index.
- Anyone who can open the app can switch between local profiles. Profiles do not have a password. Use the device’s access controls on shared equipment.
- No developer-operated server receives player information. Device or browser features such as backups, file sharing, voice availability and storage eviction depend on your settings.

## Microphone and voices

The game looks for installed voices. You can listen and try a word without recording yourself. Only the optional voice comparison asks to use the microphone. Recording stops after ten seconds or when you leave the card or hide the game. The clip is discarded when leaving the card and excluded from backups. You can decline or revoke permission and keep playing.

## Export, restore or erase

Open **Profile → Family & data**. A backup is a readable JSON file. Save it privately. Restore creates a new player in an empty slot after validation. The file destination or sharing app you select controls where a backup goes.

To remove a player, choose **Delete this profile** and confirm the nickname. The database index is rebuilt from the remaining profiles on a successful write. To clear the whole household, remove the app’s data or clear storage for this site. Separately exported files must be deleted separately.

For help, use [Wondertrail issues](https://github.com/theihtishaam/Wondertrail/issues). Keep names, recordings, profile exports and personal identifiers out of public reports.
