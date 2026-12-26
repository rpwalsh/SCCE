# Writing and Repairing Code

> As of 2026-12-16, revision `5fb7b3e`. Calibration and measured-outcome statements in this document are only as current as the dated runs they cite; un-dated capability statements describe the code's design, not a measurement.

SCCE connects learned source patterns, project structure, compiler information and executable checks in one local programming workflow. It can inspect a workspace, compose candidate repairs, validate them with the project's toolchain and retain the source and verification receipts behind a change.

Verification follows the selected project policy: compilation checks syntax and types; executed unit and end-to-end tests check the behaviors they cover. Patch transactions restore the original files when their required validation fails. Each result records which checks actually ran.

## The division of labour

Three parties, none doing another's job:

**The type system bounds what is admissible.** At a defect, the language service is asked what may legally be written there. That is the symbol table, not a suggested fix — the language's own answer to "what may stand here at all". Where that set is a single identifier it decides the repair; where it is the whole global scope it decides almost nothing, and the size of the answer is what makes it self-regulating rather than a threshold anyone chose.

**A learned distribution chooses among the admissible.** Two models interpolated: a mixture over the corpus for the shape of the language, and a model of the file being edited for the names only that file knows. A corpus-only distribution is structurally incapable of writing `row.label` for a file whose `label` it has never met; a file-only distribution has no grammar. Both are load-bearing, and the split between them is measured rather than chosen (see *Calibration*).

**The build decides.** Every proposal is applied, verified, and rolled back if it fails. A wrong composition costs one iteration and leaves nothing behind, which is why generating freely is safe here in a way it is not for a writer with no gate.

Repair results carry a typed verification receipt through the CLI, HTTP response and applied-patch event.
`compiler_only` records a build check with no executed tests; `executed_tests` records the configured tests, not
universal behavioral correctness. Unrun or unknown test success is `null`. A failing verifier with no diagnostic
cannot resolve a repair or justify retaining it as progress. The [frozen write-loss acceptance case](../tools/repair-acceptance/README.md)
reproduces a compiling harmful edit and checks native rejection, rollback, exact source restoration and receipt scope.

Code-corpus loading begins when learned proposal work needs it. A compiler-owned repair can finish without loading corpus models. CLI and HTTP report `corpusAvailability` as a detached observation: `unqueried`, `loading` and `failed` have a null count; `loaded` counts only the admitted models for that run. Reporting does not trigger a read or change proposal ordering.

## What may be written

A compiler is a one-sided criterion. It bounds what is *wrong* with a program and says nothing about what the program still has to *be*, so a gate resting on it alone is satisfiable by deleting the code that failed. A search over a learned distribution finds that solution immediately, because it is cheap and always available.

Four structural rules close it. Each exists because the search found the hole in the previous set, and every example below type-checks:

| Rule | What it prevents |
|---|---|
| A filling may not say less than the hole said | `add(1)` → `(1)`, `"three"` → `;` |
| It may not drop the hole's structure | `add(1)` → `add`, which turns a number into a function reference |
| It opens the way the hole opened | `{ x: 0 }` → `; Point { x: number; }` |
| A keyword is not a hole, and neither is a position admitting no name | `origin { x: 0 };` |

## Where a repair happens

A line is what a compiler prints; a span is what it knows. Repairing by line forces a generator to rewrite a whole statement to change one token — a harder composition than the defect warrants, and a standing licence to touch what was never in question. Replacing an exact range leaves every other byte identical.

The diagnostic's own range is frequently not where the repair lives:

| Diagnostic | Reported on | Repairable in |
|---|---|---|
| Expected 2 arguments, but got 1 | the callee | the call expression |
| Property 'y' is missing | the `return` keyword | the object literal |
| Type 'string' is not assignable | the binding name | the initializer |

Three ranges are therefore offered per defect — the token, the expression containing it, and the expression its statement is about — smallest first, because the most local repair is the one that changes least. All three are facts about where things begin and end. None says what to write in them.

## Composition above the token

Predicting one symbol at a time cannot hold a shape. There is no way for a sequence model to represent *an object literal with one more member than this one has*, so `{ x: 0 }` could never reach `{ x: 0, y: 0 }` however much evidence there was.

What varies in code is what brackets contain. An argument list, an object literal, an index, a block: each is a balanced span whose contents differ between occurrences while its punctuation does not. Grouping spans by that punctuation and anti-unifying the members recovers exactly the positions that vary. Over 120 modules of this repository that yields 459 shapes:

```
[120 files, 3166x]  <0> ( <1> )
[ 88 files,  780x]  <0> ( <1> , <2> )
[ 28 files,   69x]  { <0> : <1> }
[ 17 files,   37x]  { <0> : <1> , <2> : <3> }
```

No grammar is written down and nothing is assumed beyond brackets pairing. Where every document agrees, the token is part of the shape: three files declaring `{ id: …, kind: … }` induce `{ id : <0> , kind : <1> }` — the keys are the construction and the values are its slots.

Shapes are induced from the project being repaired rather than a global corpus. A repair should read like the code around it, and the strongest evidence for how this code is written is this code.

Filling a shape and continuing a sequence are both offered for the same hole, and they compete on one objective — the models' own total log probability. Preferring either by provenance is not justified: they are scored identically.

## What a request has to do with code

Repair is driven by diagnostics, which is why the lane can fix a file and has nothing to say when asked to write
one: a request has no diagnostics. Reading the request with a code tokenizer is not an answer either — every word
in every language looks like an identifier to it, so "fix the misspelled property access" came back as five
symbols and none of them meant anything.

The connection is already in the corpus. Every source file is trained twice: its token stream into the code
corpus, and its comments and the words its identifiers are spelled out of into the documentation corpus. Both
carry the same file path. A request matched against documentation is therefore ordinary retrieval — the same
lane a question about any document uses — and it lands on files, which name the models, the shapes and the
vocabulary that are relevant.

Prose in, code out, with no vocabulary written down anywhere. A request word is admitted as a symbol only where
some code actually uses it as a name; the rest of the symbols come from the documentation that answered it. A
corpus never shown code about this request returns no references, which is a different thing from a guess.

## Convergence

A draft is dozens of edits from correct, so a loop that keeps only patches finishing the file can repair nothing that is not already one edit away.

Each iteration either strictly reduces the diagnostics or spends one of a finite number of hypotheses about a state it may not then repeat. A step that reduces what is wrong, and introduces no kind of failure that was not already there, is kept. Kept steps stay kept: a file taken from three defects to one is a better file than three defects untouched, and it is the file a person working through them would have.

The guarantee is therefore **monotone** — the file never gets worse — rather than all-or-nothing. Progress is reported as itself: how far it converged and what remains.

Nothing in the loop is metered. There are no tokens, no calls and no per-request cost; an iteration spends time and only time, which is what its wall clock bounds. Termination does not require a counter: the diagnostics are bounded below by zero and the hypotheses per state are finite.

## Calibration

Two settings govern the lane and neither is chosen by taste. `tools/code-generation-calibration/calibrate.mjs` removes a line from a held-out file, trains the local model on what is left, mixes corpus models from other files, and scores the prediction of the removed line — the same question the lane answers at repair time.

Over 3,948 held-out symbols of real source:

| n-gram order | log-perplexity |
|---|---|
| 2 | 3.4954 |
| 3 | 3.0413 |
| 4 | 2.9736 |
| **5** | **2.9599** |
| 6 | 2.9668 |

Bigrams cost 1.71× the perplexity of the minimum, so the code corpus trains at order 5 rather than the prose default of 4. The same sweep sets the corpus/file interpolation at 0.30, with corpus-only at 4.17 nats per token and file-only at 3.63 against 2.96 mixed — both distributions are load-bearing, and neither alone can write a repair.

## Measured behaviour

The tables in this section are historical compiler-only measurements. Current workspace repair can also execute an explicitly selected project validation policy with native unit and E2E tests. The [frozen map-write integrity case](../tools/repair-acceptance/README.md) reproduces the documented write-dropping mutation against the current transaction and verifier paths: compiler-only validation accepts it; unit and E2E policies reject it and preserve original bytes. This is a manually crafted verifier negative control, not a current generation score. The current compiler-owned proposer makes no proposal for the frozen dropped-argument case without a learned corpus proposer.

Two harnesses, both decided by the TypeScript compiler, both re-runnable.

**Seeded defects** (`tools/code-repair-benchmark.mjs`) — seven modules with one planted defect each, against a locally hosted model for comparison:

```
scce             repaired 2/7   destroyed 0   left broken 0   declined 5
llm:qwen2.5:3b   repaired 4/7   destroyed 1   left broken 2   declined 1
```

`destroyed` counts a file that compiles because its contents were removed. It is reported because the compiler cannot see the difference and a buyer should.

**This project's own source** (`tools/self-repair-benchmark.mjs`) — real modules of a hundred to three hundred lines, a defect introduced by a deterministic mutation, repaired inside a project of eight. Because a mutation's inverse is known, the criterion is sharper than "it compiles": `exact` means the original text came back byte for byte.

| mutation | defects | exact | fully repaired | partly repaired | made worse |
|---|---|---|---|---|---|
| misspelled reference | 8 | 3 | 4 | 0 | **0** |
| misspelled member | 8 | 6 | 6 | 0 | **0** |
| three misspellings | 8 | 0 | 0 | 5 | **0** |
| dropped argument | 4 | 0 | 1 | 0 | **0** |
| **total** | **28** | **9** | **11** | **5** | **0** |

Read `exact` as the result and `fully repaired` as an upper bound. The two that compile without being exact are not known to be right: one of them replaced `byFamily.set(id, bucket)` with `byFamily.get(id)`, which type-checks, drops a write, and is indistinguishable from a repair to any compiler. Argument restoration in particular has no genuine success here -- it is the class that needs a filler chosen by type rather than by likelihood, and that is not built.

## Language coverage

The composition, the structural rules and the convergence loop are language-neutral: identifiers, numbers, delimited literals and bracket nesting are categories every formal language shares, and no keyword list appears anywhere in the lane. Shapes are induced from a token stream and are equally indifferent — where a language service can describe a project its files are the corpus, and where none can, the target's own directory is.

What is language-specific is verification, and there are three strengths of it. They are not interchangeable and the lane reports which one answered.

| Verifier | Bounds | Available |
|---|---|---|
| A dedicated compiler port | meaning: types, scopes, arity | TypeScript (`tsc`), the C family (`clang -fsyntax-only`) |
| A checker discovered on the machine | the language's own acceptance | Python, Rust, Go, PHP, Ruby, Java |
| A grammar | form only: does it still parse | every WebAssembly grammar carried, with nothing installed |

Discovery searches beyond `PATH` deliberately. `rustup` installs to `~/.cargo/bin` and edits `PATH` for new shells only, so a machine with a working Rust toolchain reports none to a process started before the install; the same is true of a Go under `~/go` and of anything installed in the current session.

A language with none of the three gets no repair. Reporting an edit nothing could verify as applied would forfeit the only guarantee this lane has, so an unavailable grammar and an unreadable checker failure both count as *not verified* rather than as passing.

## Boundaries

Stated rather than implied.

- **The compiler is necessary, not sufficient.** `byFamily.set(id, bucket)` was once repaired to `byFamily.get(id)`: it type-checks, it is wrong, and no structural rule can see the difference. Only running the code can. Test execution is the next gate; current test-file/call-site counts are generated in [REPO_FACTS.md](REPO_FACTS.md), not hand-quoted here.
- **A verifier is not a corpus.** Python and Rust can be *checked* on a machine that has them; composing in either still requires a corpus of that language, and only TypeScript has one here. The corpus lane already routes the file extensions, so this is an ingestion knob rather than a redesign.
- **Composition is corpus-bound.** A shape must recur across documents to be admitted, so a two-file workspace induces none and the lane falls back to continuing sequences. Accuracy tracks corpus size; this is a knob, not a redesign.
- **Multi-defect files converge but do not always finish.** Files reach one or two remaining diagnostics and stop when the search has no further hypothesis for what is left.
- **The request reaches the lane; being told what to write is not finished.** Documentation retrieval names the files and vocabulary a request concerns, and both the repair lane and the chat lane read it. Composing a whole program from a plan is a further step and is not built.
