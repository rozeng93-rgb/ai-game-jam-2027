# Our AI game jam game

The name is a placeholder until we pick the game.

- [Tasks](../../issues) · [The four weeks](../../milestones) · [Ideas list](../../issues?q=is%3Aopen+label%3Aidea)

## Making something

1. Start a new Claude session on this repo and say what you want to make.
2. Try it. Ask for changes until you like it.
3. Type `/ship`. Claude sends it in, a robot checks that the game still starts, and it goes live by itself. If you and somebody else changed the same thing, Claude stops and shows you both versions. Go talk to them, pick together, and tell Claude what you decided.
4. Start a new session for the next thing.

If something you shipped broke the game, type `/oops`. Nothing is ever lost.

## Handing it in

Every time the game changes, a robot packs it into `game.zip`, the one file itch.io needs. It stops the change if the ZIP breaks a [jam rule](https://joinaigamejam.com/#/rules) or an [itch.io limit](https://itch.io/docs/creators/html5). To get the file, open the newest green run in [Actions](../../actions) and download `game.zip` at the bottom.

The entry form also asks what we used, so we keep two lists: [AI tools](AI-TOOLS.md) and [borrowed assets](ASSETS.md).

## Every day

Add a comment to this week's [Daily check-ins](../../issues?q=is%3Aopen+label%3Acheck-in) issue:

```
Did:
Next:
Blocked:
```

## Once a week

Open this week's [Weekly session](../../issues?q=is%3Aopen+label%3A%22weekly+session%22) issue, play the game together, and pick next week's few things.

## Where things go

| You have | Do this |
| --- | --- |
| A new idea | [New issue](../../issues/new/choose), "New idea". It waits on the list until the weekly session. |
| A bug | New issue, "Something is broken". |
| A task you are starting | Tell Claude which one. It puts your name on it and changes its label to `status: doing`. |
| A task you are stuck on | `status: blocked`, and say why in a comment. |
| A task you finished | `status: ready to check`. The other person tries it, then closes it. |
