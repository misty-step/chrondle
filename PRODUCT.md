# Chrondle product guide

[The daily edition](intent/overview.md) is the starting point for the accepted player stories and behavior. Each numbered item in `intent/<domain>.md` has a stable ID like `classic/3`. Keep its number when editing. P and US labels preserve the original story references. A listed target can still need work, particularly the [editor rollout](intent/editor.md).

A Classic win or a finished Order timeline earns the local day once, even if you play both. Archive games and Table leave the streak alone. Guests keep their streak on this device and merge it into their account on sign-in.

| Where to start                | Contracts                                                                                                                                                                                                                  |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| A player’s first five minutes | [Invitation](intent/invite-is-turn-one-and-honest-v0.md), [Classic](intent/classic.md), [Order](intent/order.md), [Table](intent/table.md), [fairness](intent/fairness.md), [results](intent/results.md)                   |
| Returning tomorrow            | [Archive](intent/archive.md), [Atlas](intent/atlas.md), [Better Auth and D1 continuity](intent/passwordless-accounts-and-continuity.md), [account privacy](intent/account-privacy.md), [Stripe support](intent/support.md) |
| Making each edition           | [Publication](intent/publication.md), [operations](intent/operations.md), [interaction](intent/feel.md), [visual contract](intent/design/DESIGN.md)                                                                        |
| Keeping it available          | [Foundations](intent/overmind-native-foundations.md), [measurement](intent/measurement.md), [discovery](intent/discovery.md), [JSON clients](intent/headless.md), [releases](intent/releases.md)                           |

[Shared packs](automations/packs.toml) and [Chrondle’s orders](automations/) describe recurring work. [Visitor walks](automations/simulacra/) name the IDs they exercise. Run `python3 scripts/test_intent.py` for the offline coverage check. Run `hands inspect . "$SUPERCORTEX"` against committed snapshots to verify the complete plan with the studio catalog. A scheduled walk still needs a recorded result.

## Origins

Intent: chat:phaedrus/t3541u. Accepted: round one chat:phaedrus/t3543u, round
two chat:phaedrus/t3549u (relayed by Kaylee). Research:
[MIS-1274 options page](https://artifacts.mistystep.io/artifacts/2026-11/mis-1274-chrondle-reimagining.html).

The invitation review identified two problems in the old 1.25.0 release. An invited player could encounter a lobby before a first turn, and the version overstated maturity before product-market fit. See the [current identity](IDENTITY.md) and the [invitation contract](intent/invite-is-turn-one-and-honest-v0.md).
