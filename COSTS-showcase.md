# Costs of the showcase application
Model: Claude Sonnet 5.5 (`claude-sonnet-5-5`). Prices from https://platform.claude.com/docs/en/about-claude/pricing, read 2026-11-26, USD per million tokens:
| Input | Cache write (5 min) | Cache read | Output |
|-------|---------------------|------------|--------|
| 2.00  | 2.50                | 0.10       | 10.00  |
Est. cost = (input × 2.00 + cache write × 2.50 + cache read × 0.10 + output × 10.00) / 1,000,000. Cache writes are priced as 5-minute writes. Numbers come from the transcript of each sub-agent, summed by `tools/cost_row.py` (one count per API message). `# Messages` is the number of API messages of the sub-agent. Cache write is 5-minute writes at 2.50 and 1-hour writes at 4.00. `n/a` means no transcript exists for it. Duration is the wall-clock time the harness reported for the sub-agent.

## Summary

| | Value |
|---|---|
| Total estimated cost | 130.21 USD (32 story rows 120.75 + main agent 9.46) |
| Sub-agent working time, all 32 rows added up | 1126 min (18 h 46 min) |
| API messages | 3,025 (sub-agents 2,807 + main 218) |
| Input / cache write / cache read / output tokens | 6,322 / 17,214,179 / 598,479,421 / 2,540,244 |
| Average per story | 3.77 USD, 35.2 min |

The rows are rebuilt from the transcripts of the session. One sub-agent built each story S01 to S32. The main agent row covers the whole session, including the fixes after the stories. It is counted from the main transcript file, which may miss messages from before the context compaction.

| Story | Duration | # Messages | Input tokens | Cache write | Cache read | Output tokens | Est. cost USD |
|-------|----------|------------|--------------|-------------|------------|---------------|---------------|
| Main agent: interview, plan, steering (whole session) | 2749 min 19 s | 218 | 436 | 1,278,981 | 34,749,346 | 87,273 | 9.46 |
| S01 | 33 min 44 s | 132 | 264 | 349,908 | 29,863,499 | 123,137 | 5.09 |
| S02 | 37 min 24 s | 147 | 294 | 420,658 | 42,352,056 | 138,759 | 6.68 |
| S03 | 42 min 54 s | 189 | 378 | 434,008 | 56,932,480 | 154,906 | 8.33 |
| S04 | 21 min 30 s | 101 | 206 | 305,511 | 21,835,632 | 108,507 | 4.03 |
| S05 | 41 min 47 s | 104 | 208 | 290,995 | 21,121,159 | 101,328 | 3.85 |
| S06 | 12 min 23 s | 51 | 102 | 157,621 | 6,735,509 | 39,904 | 1.47 |
| S07 | 21 min 56 s | 62 | 124 | 207,270 | 9,744,422 | 61,536 | 2.11 |
| S08 | 18 min 5 s | 71 | 142 | 263,555 | 13,838,660 | 86,001 | 2.90 |
| S09 | 15 min 58 s | 63 | 126 | 251,387 | 11,996,660 | 61,020 | 2.44 |
| S10 | 44 min 7 s | 107 | 272 | 488,218 | 21,487,649 | 73,823 | 4.11 |
| S11 | 14 min 56 s | 49 | 102 | 153,973 | 6,130,169 | 32,425 | 1.32 |
| S12 | 23 min 42 s | 99 | 198 | 260,127 | 18,307,245 | 73,824 | 3.22 |
| S13 | 69 min 49 s | 107 | 224 | 1,474,040 | 22,743,084 | 83,482 | 6.79 |
| S14 | 49 min 45 s | 92 | 188 | 901,637 | 19,472,914 | 90,848 | 5.11 |
| S15 | 19 min 41 s | 40 | 86 | 249,207 | 3,993,184 | 22,699 | 1.25 |
| S16 | 28 min 23 s | 77 | 156 | 509,552 | 12,947,400 | 70,253 | 3.27 |
| S17 | 26 min 36 s | 25 | 54 | 312,840 | 1,970,068 | 18,124 | 1.16 |
| S18 | 26 min 36 s | 64 | 130 | 492,739 | 10,064,819 | 73,134 | 2.97 |
| S19 | 32 min 27 s | 94 | 190 | 640,095 | 19,021,775 | 105,962 | 4.56 |
| S20 | 23 min 53 s | 50 | 106 | 333,826 | 6,097,302 | 40,628 | 1.85 |
| S21 | 22 min 27 s | 31 | 64 | 254,583 | 3,135,272 | 23,238 | 1.18 |
| S22 | 59 min 9 s | 91 | 190 | 1,199,165 | 15,401,391 | 63,539 | 5.17 |
| S23 | 31 min 3 s | 83 | 170 | 631,042 | 17,491,052 | 87,231 | 4.20 |
| S24 | 58 min 33 s | 114 | 296 | 967,366 | 27,650,966 | 99,683 | 6.18 |
| S25 | 42 min 59 s | 114 | 232 | 789,355 | 29,465,355 | 142,520 | 6.35 |
| S26 | 44 min 29 s | 100 | 200 | 293,976 | 20,933,043 | 81,210 | 3.64 |
| S27 | 31 min 41 s | 79 | 160 | 387,329 | 11,040,282 | 63,927 | 2.71 |
| S28 | 51 min 31 s | 94 | 192 | 869,003 | 18,293,872 | 84,747 | 4.85 |
| S29 | 24 min 54 s | 43 | 88 | 243,860 | 3,840,413 | 25,667 | 1.25 |
| S30 | 43 min 34 s | 136 | 340 | 603,682 | 30,259,245 | 77,103 | 5.31 |
| S31 | 34 min 24 s | 72 | 146 | 469,212 | 11,252,366 | 80,813 | 3.11 |
| S32 | 76 min 31 s | 126 | 258 | 729,458 | 18,311,132 | 62,993 | 4.29 |
