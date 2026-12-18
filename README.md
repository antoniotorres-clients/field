# Field

Analysis of KoboToolbox surveys and counts: [antoniotorres.eu/field](https://antoniotorres.eu/field/).

## Run and test

```sh
python -m http.server 8000 --directory site
npm test
```

`node tests/mock-kobo.mjs` stands in for KoboToolbox at `http://localhost:8787`. Requires Node 22 for the tests.
Nothing to install.

## Licence

All rights reserved. See [LICENSE](LICENSE).
