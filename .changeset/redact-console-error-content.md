---
"eve": patch
---

Redact error message and detail from console log output when the trace policy disables output recording (`recordOutputs: false`), keeping `errorId` (and `name`) so lines stay correlatable. Subscriber (`eve dev`) output is unchanged.
