# PA5 production walkthrough and trace

On 23 December 2026, 10:27–10:29 UTC+7, three isolated Edge sessions exercised the [deployed frontend](https://leetkob-hcmus.koreacentral.cloudapp.azure.com/app/) on build `3e4b1fc`. This rehearsal predates the final tag and recording.

## C2 observations

1. The Class A TA created `lab-907a0cfe-fa88-4056-8af4-0ca2e0568ccd` with two sorting tests, a ban on `std::sort` and a semantic requirement to store input in a vector. Each deduction was two points.
2. Both students passed both sandbox tests. Student 1 implemented bubble sort and Student 2 called the banned function on line 8. The UI showed queued, running and Accepted for Student 1. Student 2 was already running at the first observation and reached Accepted. Neither page reloaded. Student 2's early appeal returned 409 `lab-not-published`.
3. Publish was disabled. The TA confirmed the sampled pass and the violation with line 8 as evidence. Both decisions returned 200. Publish returned 201 with no pending reviews.
4. The student pages showed 10/10 and 8/10 respectively. Student 2 saw the two-point C1 deduction and code evidence. Both semantic checks passed.
5. Student 2 appealed C1 (201). The TA rejected appeal 2 with a reason (200). Both views showed the reason, decision time and TA identifier. The mark stayed at 8/10. Per FAQ-14 a repeat request returned 409 `appeal-exists`. The form was still visible. This run did not exercise an accepted appeal.
6. Student 1 opened Student 2's submission URL. The GET and the appeal POST both returned 404 `submission-not-found`. The page exposed no submission content.

## C3 lookup

| Account   | Submission                                 | UTC creation | Trace ID                           |
| --------- | ------------------------------------------ | ------------ | ---------------------------------- |
| Student 1 | `sub-a35ccc3d-6886-4171-bb81-4ccce57e72c6` | 03:27:15.114 | `1ef9e30f82780c6e08d8c928d9cda6a6` |
| Student 2 | `sub-dcddcc9d-fa93-45be-acea-66d1d411e99b` | 03:27:23.594 | `962b8005bd80bfac531e40f16d1b9707` |

The API and worker logs on the VM showed both submissions queued, claimed, checked and judged. The two recorded model costs totalled USD 0.008814 before credits. In [Grafana filtered to Student 2](https://epicstork454.grafana.net/d/leetkob-operations/leetkob-c2b7-judge-operations?from=1797996360000&to=1797996600000&var-submission=sub-dcddcc9d-fa93-45be-acea-66d1d411e99b&var-traceId=962b8005bd80bfac531e40f16d1b9707), the log panel showed model completion and job completion. The Tempo trace matched the trace ID stored in SQLite. The full trace took 5.28 seconds. The worker span includes the sandbox, hard rule, model and storage spans.

![Seven spans across the API and worker](trace.jpg)

We confirmed the Viewer role in an Edge InPrivate session. From the Student 2 row in **Submission traces**, we clicked the trace ID, chose **View trace on this dashboard** and inspected **model.call → Span attributes** without opening Explore.

The model span showed Gemini Helium, 1,027 input tokens, 502 output tokens and USD 0.0053055. The model passed the vector requirement. The hard rule caught the sorting violation.

![Gemini span attributes](model.jpg)
