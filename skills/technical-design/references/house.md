# House specifics

The skill works without a house. Where the project belongs to one, its rules are in
`.designs/house.md` in the repository, or, where that is missing, in the author's own
`~/.claude/technical-design/house.md`. Nothing else names a house. This file says what
goes there. With no such file, offer to write it from what the repository already says.

## What to fill in, for each house

- **Look.** The design system to load before the page is built, and where `theme.css`
  comes from. Where pages are published.
- **Home.** The repository that holds a design that spans several.
- **Tracker.** Which one, and how a page reads live states from it.
- **Headings.** The team's own section names, if it has a set.
- **Platform to read first.** The parts of the platform a new design builds on, each
  confirmed from the code.
- **Bar for a decision record.**
- **Screens.** The component library that mock-ups are built from.
- **Guards.** The commands to run before a publish, in a `guards` block, each with what it protects. A guard serves
  every design in the repository, never one page. "Could not check" is a failure. A guard takes `{text}`, all a reader
  can see or hover, where the page's coordinates and code would get in its way. The engine reads this block only from a
  `house.md` beside the design or in a `.designs/` of the repository, never from your own file. The guards of all these
  files run: a nearer file adds guards and takes none away.
- **Decimals.** How many places a drawing's coordinates are printed with, in a `decimals` block, where a guard scans
  for numbers. The last one is never 0, so a coordinate cannot look like a figure quoted to fewer places. This block
  is read from the same `house.md` files, and the nearest that has it gives it.
- **Skill changes.** How a change to the skill is proposed, and who agrees to it.
- **Roles.** Who, or which model, plans, designs, builds and reviews.

## Any other project

Neutral theme tokens, the project's own tracker or none, and the default headings. A
personal project carries no house branding.
