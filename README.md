# Blueprints

**Try out grades before they happen.**

Blueprints is the what-if side of [Averages.io](https://averages.io). It draws each of
your classes as a plan you can pull on: every score is a column, the black line is your
grade, and moving a column shows right away what it does.

It lives at **[blueprints.averages.app](https://blueprints.averages.app)** and opens from
the Blueprint button on your Grades page in Averages.io.

> **Blueprints is in testing.** It's only turned on for one school so far.

## What you can do

- **Change any score.** Pull a column up or down, or click it and type `45`, `90%` or `?`.
  Shift+click makes a score a `?`.
- **Reach a grade.** Pick a letter and see what you'd need on everything that's still
  coming up. Letters you can't get anymore are lined out, with what would bring them back.
- **Save plans.** Keep a few versions and flip between them.
- **See where your points went.** What each score cost you, and how your grade moved since
  the term started.
- **Save a picture** of a class, or of all of them.

Nothing you do here changes a real grade or goes to Schoology.

## Your privacy

- **It asks first.** Averages.io asks once whether Blueprints may see your grades. You can
  turn it off anytime in Settings › Connected apps.
- **It only sees grades.** Your classes, your scores and how they're weighted. Not your
  messages, files, name or email, and it can't change anything.
- **What you try stays on your computer.** What-ifs and plans are saved in your browser and
  never sent anywhere. They're deleted the next time Blueprints opens if you turned it off and
  on again, if someone else opens it on the same computer, or if it's been four months.
- **Grades aren't stored.** They come from Schoology each time, through
  [the Averages.io API](https://github.com/averages-io/averages.api). All that's kept there
  is that you allowed Blueprints, and when.
- **No trackers, no ads and no cookies.**

How that works, step by step: [SECURITY.md](SECURITY.md).

## Good to know

- Schoology's own number for a class always wins. If your teacher has a rule Blueprints
  can't see, it starts from Schoology's grade and adds your what-ifs to that.
- Work that was due more than three weeks ago and still has no score isn't counted as
  "still coming up", and neither is work without a due date. Add a score with the plus
  button if more is coming.
- Letters use the usual scale (A from 93, A− from 90, and so on), the same as Averages.io.

## Help and feedback

- **Found a bug?** [Open an issue](https://github.com/averages-io/averages.blueprints/issues).
  Issues are public, so leave out your name, school and grades.
- **Found a security problem?** Please email [help@averages.io](mailto:help@averages.io)
  instead. See [SECURITY.md](SECURITY.md).
- **Anything else:** [help@averages.io](mailto:help@averages.io).

## The code

No framework and nothing to install to build it: plain HTML, CSS and JavaScript, put
together by one small script.

```bash
npm run dev     # http://localhost:8790/#pass=sample, with made-up grades
npm test        # the grade math
npm run build   # src/ -> dist/
```

[DEVELOPMENT.md](DEVELOPMENT.md) explains how it's put together and how it goes live, and
[CONTRIBUTING.md](CONTRIBUTING.md) how to help.

| Repo | What it is |
| --- | --- |
| [averages.io](https://github.com/averages-io/averages.io) | The app. It has the Blueprint button, the question and its half of the fold |
| [averages.api](https://github.com/averages-io/averages.api) | The API both use. It hands Blueprints your grades |
| **averages.blueprints** | This site |

## License

[GNU General Public License v3.0](LICENSE). You're free to use, study, change and share the
code, and if you give out a changed version, you must share its source under the same
license. The Averages.io and Blueprints names, logos and look aren't included, so please
give your own version its own name. What's from others is in
[THIRD-PARTY-NOTICES.md](THIRD-PARTY-NOTICES.md).

---

Blueprints is part of Averages.io, an independent app made by a student. It isn't made by,
endorsed by or affiliated with your school or any school platform. Schoology is a trademark
of PowerSchool Holdings, Inc.
