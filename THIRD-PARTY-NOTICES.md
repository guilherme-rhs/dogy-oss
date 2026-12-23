# Third-party notices

The notices of the libraries that Dogy uses are on the **Sobre e licenças** (about and licenses) screen of the
program. `scripts/legal.mjs` makes them on each build. Dogy is a modified work of
[Docmost](https://github.com/docmost/docmost), under the [AGPL-3.0](LICENSE).

## polyroom-plugins

https://github.com/superint-ai/polyroom-plugins

What came from it: the shape and the idea of the plugin in `integrations/claude-code`, which wakes Claude Code
when someone calls the agent (a background hook on the start of a session and on the end of an answer, one long
request at a time, one session waiting per agent). The code of the plugin was written for Dogy and no file was
copied. The Room, the decision requests and the connection of agents have nothing from it. Dogy has no
partnership with its authors, and they do not endorse it.

```
MIT License

Copyright (c) 2026 SUPERINT AI CONSULTORIA LTDA

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
```
