---
name: code-review
description: Review a Java or TypeScript diff against the rule that sources explain themselves. Names read like small sentences, comments say why in their own words, the English is clear to a second-language reader on the first pass, and nothing is cited that a later change can make wrong. Use before you open a pull request, and when you review somebody else's branch.
---

# Reviewing a change

This skill reviews the writing of a change: names, comments, the English they are written
in, and what they point at. It does not cover module layout, build commands, formatting or
tests. For tests, use the `testing` skill. This skill asks one question: does the change
explain itself to the next person who lands in it, and does that person get it on the first
pass?

## What to review

The diff of the branch against `main`:

```bash
git fetch origin main
git diff origin/main...HEAD
```

Read the changed hunks and enough of the code around them to judge whether a name or a
comment does its job. Report a finding only where a reader would be left guessing. Think of
a reader who arrives at that line to fix a bug and does not know the rest of the repository.

## The checks

Each check says what it reads, so you can run it against a branch step by step.

### 1. Names read like small sentences

Read the identifiers the diff adds or renames: classes, functions, methods, local
variables, fields, parameters, test classes and test methods.

A method name says what the method does. The body of a method, together with its comments,
reads like a small story. `whatIsReportedAtStartup` is a name. `handleResult` is not.

A test class says which behaviour it tests. `ExpiredSessionIsRejectedIT` passes.
`Ticket57Test` and `MiscTest` do not. The same holds for a test method or a `describe` /
`it` block in TypeScript: `it('rejects an expired session')` passes, `it('works')` does
not.

### 2. Variables are named after what they stand for, not after their type

Read every declaration in the diff whose name contains its own type in camel case, or a
filler word such as `data`, `result`, `value`, `list`, `map`, `obj`, `tmp` or `item`.

An instance of `CustomerRepository` is `customers`, not `customerRepository`. A type name
inside the identifier is the sign to look for. There is one exception: two instances of the
same type stand for different things, and the type is all that tells them apart. Even
there, the better fix is usually to name the roles, such as `sender` and `receiver`.

### 3. Nothing short-lived is cited

Read every comment, Javadoc or JSDoc block, README section, changelog or upgrade guide
entry, build file comment and CI workflow comment the diff touches. This grep finds most
cases:

```bash
git diff origin/main...HEAD | grep -niE '^\+.*\b(issue|ticket|jira|pr|pull request)s? ?#?[0-9]+'
```

Code must not point at a ticket number, an issue or pull request number, a task file, a
chat transcript or a person. All of these record a conversation at one point in time. A
later change can make what they say wrong, and nothing will notice.

If the project keeps a numbered log of architecture decisions (ADRs) inside the
repository, an entry in the SAME repository's log is the one allowed target. Write it in a
plain form that grep finds, for example `see ADR 7 in docs/adr`.

Commit messages and pull request descriptions may cite whatever they like. They record a
point in time themselves.

### 4. Every citation resolves

Only where the repository keeps an ADR log. Read each ADR reference in the diff and check
it against the log of the repository the file belongs to:

```bash
git diff origin/main...HEAD | grep -oiE 'ADR[ -]?[0-9]+' | sort -u
ls docs/adr                     # or wherever the log lives
```

A reference to an entry in another repository's log is as fragile as a ticket number and
does not count as resolved. A choice that spans several repositories gets an entry in each
of them, written from that repository's side.

### 5. A reworded message is followed to every place that quotes it

Read every message the diff rewrites: an error message, a validation message, a log line or
startup message, any text a developer or a user reads.

The words of such a message often stand in places this branch does not touch: tests in
other modules or other repositories that assert what was logged or returned, and
documentation that shows an example. A rewording then turns those tests red days later, in
somebody else's pull request.

So search for every changed message TWICE, in every repository that uses this code:

```bash
git grep -n "could not connect to"     -- '*.java' '*.ts'   # the words of the old sentence
git grep -ni "host '"                  -- '*.java' '*.ts'   # the words around a placeholder
```

The first search looks for the old sentence. The second looks for the words to the left and
to the right of each PLACEHOLDER in it, and it ignores upper and lower case. Run the second
search once for each kind of value the message takes.

One search is not enough. A test asserts a SHORT piece of the message with the values
already filled in. A piece which starts with stable words, such as `could not connect to
host 'db'`, is found by a search for the sentence. A piece where the value stands right
after the first word, such as `host 'db'`, shares only one word with the old sentence, and
no search for the sentence finds it. A value which moves to the start of a message also
takes the first words with it, and it often changes their case: `Host 'db'` becomes
`host 'db'`.

Neither search gives the answer. The searches name the files to read, and nothing more. The
answer comes from running the test suites the searches named against the changed code.

A test which reads the phrase from a public constant, instead of typing it again, follows a
rewording by itself. Where the code publishes a message as a constant next to the code that
writes it, change the text in the constant and nothing else. A renamed constant is then a
compile error instead of a search. This check still applies to every other message.

Also search the Markdown files, because the searches above read code only:

```bash
git grep -n  "could not connect to" -- '*.md'   # README, changelog, docs, wiki
git grep -ni "host '"               -- '*.md'
```

Docs often quote a whole message as an example of what the program prints. Fix such a quote
by hand, because no test reads it and nothing turns red when it is out of date.

### 6. A logged decision is asked about first, then replaced, not edited

Only where the repository keeps an ADR log. Read the diff of the log next to the behaviour
change in the same commit.

An entry is changed or replaced ONLY after asking the maintainer. If you notice that your
change goes against an entry, stop and ask before you write the change. Rewriting an entry
so it fits the code you already wrote is exactly what this check is for. It is a finding
even when the code is an improvement.

Once the answer is yes, the same commit updates the log. The old entry stays, is marked as
replaced and names the entry which replaces it. The new entry takes the next free number.
Numbers are never reused and never renumbered, because a reference in an older release
still points at them.

A change which makes an entry untrue while the log stays the same is a finding, even when
the code itself is right. So is a new entry which nothing refers to, or one whose reasoning
fits into a comment at the one place that needs it.

### 7. A number the branch hands out is still free

Only where the repository keeps a numbered log. Read the log diff once more, this time only
for the numbers.

Other open branches may claim numbers too, so the log on `origin/main` is only half the
answer. The open pull requests are the other half:

```bash
git fetch origin
git show origin/main:docs/adr | head        # or list the folder on main
gh pr list --state open
gh pr diff <n> | grep -E '^\+.*ADR[ -]?[0-9]+'
```

A taken number is a finding while the pull request does not exist yet. Once it is merged,
the number is fixed. The fix is the next free number, with every reference to it corrected.

When you review such a renumbering, read each changed reference. A reference in the branch
can belong to somebody else's entry, and then the old number was right. A search and
replace over the whole branch is the mistake this check catches.

### 8. New comments say why, in words that stand alone

Read every comment the diff adds.

A comment which repeats what the line already says is noise. A comment which explains why
the obvious solution was not taken is the reason comments exist. It must be complete where
it stands, so "for the same reason as above" and "see the other module" are findings: both
of those can move away.

Where a name could carry the explanation, the name is the better fix. Look for that before
you accept a comment.

### 9. English a second-language reader gets on the first pass

Read every English sentence the diff adds or rewrites: comments, Javadoc and JSDoc,
README, changelog, docs, and the text of the pull request itself.

Many people who read code read English as a second language. A sentence they have to read
twice costs more than the words it saves. If the repository states a writing rule, for
example in a contributing guide, point the finding at it.

These are findings:

- a sentence with more than one subordinate clause, or one so long that its subject and its
  verb are far apart;
- passive voice where somebody or something does the action and could be named;
- a rare word where an everyday one says the same: `leverage` for `use`, `regarding` for
  `about`, `consequently` for `so`, `possesses` for `has`, `prior to` for `before`;
- three or more nouns stacked into one phrase, such as `connection pool size limit default`;
- an abbreviation used before it is written out once, or a technical term used without
  saying what it means;
- a paragraph which says the same thing twice in different words.

Two greps find the common cases. Read the rest:

```bash
git diff origin/main...HEAD | grep -E '^\+' | grep -oE '[^.!?]{160,}'
git diff origin/main...HEAD | grep -niE '^\+.*\b(leverage|utilize|regarding|consequently|possesses|facilitate|prior to|aforementioned|thereby|whilst|hereby|in order to)\b'
```

These are not findings: an identifier, a configuration key, a package or artifact name, the
title of a log entry, or a quoted error message. None of them are rewritten for the sake of
language, because code and other repositories point at them. Text the diff does not touch is
not a finding either. This check reads what the branch writes, not what it inherits.

The fix is the rewritten sentence, not a note that the sentence is long.

### 10. What the change costs the next reader

Read the changed methods and functions as a whole.

If a reader has to scroll through a method twice to find out what it decides, it is worth
splitting, even when nothing in it is wrong. There is no mechanical trigger for this check,
so report it only where it is obvious.

## Reporting

One line per finding: `path:line`, what is wrong, and the smallest fix. Order the findings
by check number, not by file. Where a check found nothing, say so in one line instead of
listing what is fine.
