# structure-showcase

Builds `scenes/draft/structure-showcase.json`: the reference examples for structure diagrams
(`docs/structure-diagrams.md`). Every code file carries a `structure`, shown in **Code → Structure**:

- `sketches/`: algorithm sketches (Kadane, Two Sum, LRU cache, binary search, BFS, heap as tree and array).
- `showcase/`: every kind, connection style and emphasis.

```bash
./run.sh scripts/lesson_builders/structure-showcase/build.py
```

`layout.test.ts` lays out every diagram in every lesson, so a broken example fails `npm test`.
