# Contributing to Olive Grove

Thanks for helping. The project is small, so the rules are few.

## Getting ready

Use Node 20 or newer

```
pnpm install
```

## Branches

Branch off `main` and name your work after its kind and topic, for example
`fix/duplicate-batch` or `feature/plot-filter`. Keep one topic per piece of
work.

## Commits

- Write the subject in the imperative: "Reject batches without a plot".
- Keep the subject under 60 characters.
- Explain the reason in the body when the change is not obvious.

## Review

Every change needs one approval from another maintainer before it is
merged. Reviewers look at behaviour first, then naming, then style.
Answer each comment, even if only to say it is done.

## Style

Two spaces, single quotes, semicolons. Handlers stay thin: parsing and
validation live in `src/batches/`, storage in `src/store/`.
