# Backend test coverage

Generated from `docs/coverage/jacoco.xml` by `scripts/coverage-report.sh` (JaCoCo, `./mvnw verify`).

**PASS**: line coverage 92.7% meets the 70% rubric minimum.

| Counter | Covered / total | Coverage |
|---|---|---|
| Line | 1534 / 1654 | 92.7% |
| Branch | 486 / 624 | 77.9% |
| Instruction | 7893 / 8375 | 94.2% |
| Method | 495 / 534 | 92.7% |
| Class | 123 / 123 | 100.0% |

## By package

| Package | Lines | Line % | Branches | Branch % |
|---|---|---|---|---|
| com.Handoff.backend | 1 / 3 | 33.3% | 0 / 0 | n/a |
| com.Handoff.backend.config | 158 / 158 | 100.0% | 37 / 38 | 97.4% |
| com.Handoff.backend.controller | 207 / 216 | 95.8% | 14 / 18 | 77.8% |
| com.Handoff.backend.dto | 166 / 188 | 88.3% | 61 / 64 | 95.3% |
| com.Handoff.backend.model | 227 / 267 | 85.0% | 21 / 56 | 37.5% |
| com.Handoff.backend.repository | 25 / 25 | 100.0% | 8 / 8 | 100.0% |
| com.Handoff.backend.service | 549 / 566 | 97.0% | 259 / 316 | 82.0% |
| com.Handoff.backend.service.auth | 124 / 136 | 91.2% | 60 / 92 | 65.2% |
| com.Handoff.backend.service.email | 50 / 63 | 79.4% | 15 / 18 | 83.3% |
| com.Handoff.backend.service.storage | 27 / 32 | 84.4% | 11 / 14 | 78.6% |

The full HTML report is uploaded by CI as the `jacoco-report` artifact, or run `scripts/coverage-report.sh` and open `backend/target/site/jacoco/index.html`.
