# Vendored libraries

| File | Upstream | Version | License |
| --- | --- | --- | --- |
| `readability.js` | [@mozilla/readability](https://github.com/mozilla/readability) | 0.6.0 | Apache-2.0 |
| `turndown.js` | [turndown](https://github.com/mixmark-io/turndown) | 7.2.0 | MIT |
| `turndown-plugin-gfm.js` | [turndown-plugin-gfm](https://github.com/mixmark-io/turndown-plugin-gfm) | 1.0.2 | MIT |

License texts are stored next to each file. Update a library by replacing the
file with the same build (a classic script that defines the global used by
`src/`), then run `npm test` and open `tests/browser/harness.html`.