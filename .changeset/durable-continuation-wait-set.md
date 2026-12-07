---
"eve": patch
---

Wait for every running tool continuation in a step to finish before the next model call.

For continuations that use timer wakes, the private `@eve/core` session runner records the earliest pending wake time. Workflow continuations resume through hook tokens.
